import type { BookingView } from './api.ts';
import type { Repair } from './assets.ts';
import { hasLateMoney, hasLateSlip, isMoneyUnchecked, isUncheckedLapse } from './booking.ts';
import { addDays } from './dates.ts';
import type { MonthReport } from './money.ts';

/** งานเบื้องหลังที่ทำไม่สำเร็จครั้งล่าสุด ส่วน phone คือการจองที่แยกออกมาตอนลบซ้ำและยังไม่รู้เบอร์ */
export interface SystemProblem {
  key: 'line' | 'backup' | 'erase' | 'phone';
  at: number;
  message: string;
}

export interface TodayView {
  date: string;
  /** รอตรวจสลิปและรอมัดจำ */
  waiting: BookingView[];
  arriving: BookingView[];
  tomorrow: BookingView[];
  staying: BookingView[];
  leaving: BookingView[];
  /** เลยวันแล้วแต่ยังไม่ได้กดเข้าพักหรือไม่มา */
  overdue: BookingView[];
  refunds: BookingView[];
  /** แนบสลิปมาหลังวันหลุด และได้วันเดิมคืนไม่ได้ */
  lateSlips: BookingView[];
  /** ระบบยืนยันจากสลิปให้แล้ว ที่บ้านยังไม่ได้เช็กเงินเข้า รวมรายการที่ยกเลิกไปก่อนเช็ก */
  slipBooked: BookingView[];
  /** จองทางโทรหรือแชต เลยเวลาโอนแล้ว ยังไม่ได้เช็กว่าโอนมาหรือยัง */
  lapsed: BookingView[];
  /** ออกแล้วแต่ยังเก็บเงินไม่ครบ ลบข้อมูลลูกค้าแล้วไม่รู้จะตามใครจึงไม่นับ */
  unpaid: BookingView[];
  /** ออกแล้วแต่ยังไม่ได้เช็กของ ลบข้อมูลลูกค้าแล้วเช็กไม่ได้จึงไม่นับ */
  unchecked: BookingView[];
  repairs: Repair[];
  /** มีคนพักแต่ไม่ได้ลงค่าไฟเกิน 1 เดือน */
  missingBill: boolean;
  /** รายการจากเว็บที่ยังไม่จบเต็มเพดาน เว็บจึงหยุดรับจอง */
  webFull: boolean;
  problems: SystemProblem[];
  month: MonthReport;
}

/** ยอดที่ยังต้องคืนลูกค้า จากการยกเลิก จากเงินที่รับเกินยอด หรือจากการโอนหลังหมดเวลา */
export function refundOwed(
  b: Pick<BookingView, 'status' | 'paid' | 'balance' | 'refundDue' | 'refundedOn'>,
): number {
  if (['confirmed', 'checked_in', 'checked_out'].includes(b.status)) return Math.max(0, -b.balance);
  if (hasLateMoney(b)) return b.paid;
  return b.refundedOn === null ? (b.refundDue ?? 0) : 0;
}
export const needsRefund = (b: Parameters<typeof refundOwed>[0]): boolean => refundOwed(b) > 0;

/** แยกการจองเป็นกลุ่มตามเรื่องที่ต้องทำวันนี้ */
export function sortToday(
  bookings: BookingView[],
  today: string,
  o: { checked: ReadonlySet<string>; hasChecklist: boolean },
) {
  const of = (status: BookingView['status'], test: (b: BookingView) => boolean = () => true) =>
    bookings.filter((b) => b.status === status && test(b));
  return {
    waiting: [...of('pending_review'), ...of('pending_deposit')],
    arriving: of('confirmed', (b) => b.checkIn === today),
    tomorrow: of('confirmed', (b) => b.checkIn === addDays(today, 1)),
    staying: of('checked_in', (b) => b.checkOut > today),
    leaving: of('checked_in', (b) => b.checkOut <= today),
    overdue: of('confirmed', (b) => b.checkIn < today),
    // ลบซ้ำหลังกู้แล้วยอดคืนเดิมอาจกลับมา แต่ไม่รู้แล้วว่าต้องคืนใคร
    // ยังไม่ได้เช็กเงินเข้า คืนเงินไม่ได้ จึงรอให้เช็กก่อน
    refunds: bookings.filter((b) => needsRefund(b) && !b.erased && !isMoneyUnchecked(b)),
    lateSlips: bookings.filter(hasLateSlip),
    slipBooked: bookings.filter((b) => isMoneyUnchecked(b) && !b.erased),
    lapsed: bookings.filter((b) => isUncheckedLapse(b) && !b.erased),
    unpaid: of('checked_out', (b) => b.balance > 0 && !b.erased),
    unchecked: o.hasChecklist
      ? of(
          'checked_out',
          (b) => b.checkOut >= addDays(today, -14) && !b.erased && !o.checked.has(b.id),
        )
      : [],
  };
}
