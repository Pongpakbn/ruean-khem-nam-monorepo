import { z } from 'zod';
import type { BookingView } from './api.ts';
import type { Repair } from './assets.ts';
import { hasLateMoney, hasLateSlip } from './booking.ts';
import { addDays } from './dates.ts';
import type { MonthReport } from './money.ts';

export const WATER_LABEL = {
  clear: 'น้ำใส เล่นได้',
  low: 'น้ำน้อย',
  murky: 'น้ำขุ่น',
  strong: 'น้ำแรง อย่าลงเล่น',
  flood: 'น้ำหลาก',
} as const;
export type WaterLevel = keyof typeof WATER_LABEL;
export const WATER_LEVELS = Object.keys(WATER_LABEL) as [WaterLevel, ...WaterLevel[]];
export const waterSchema = z.strictObject({
  level: z.enum(WATER_LEVELS),
  note: z.string().trim().max(200).default(''),
});
export type WaterInput = z.infer<typeof waterSchema>;
export interface WaterReport extends WaterInput {
  at: number;
  actor: string;
}

/** งานเบื้องหลังที่ทำไม่สำเร็จครั้งล่าสุด ส่วน phone คือการจองที่แยกออกมาตอนลบซ้ำและยังไม่รู้เบอร์ */
export interface SystemProblem {
  key: 'line' | 'backup' | 'erase' | 'phone';
  at: number;
  message: string;
}

export interface TodayView {
  date: string;
  water: WaterReport | null;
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
    refunds: bookings.filter((b) => needsRefund(b) && !b.erased),
    lateSlips: bookings.filter(hasLateSlip),
    unpaid: of('checked_out', (b) => b.balance > 0 && !b.erased),
    unchecked: o.hasChecklist
      ? of(
          'checked_out',
          (b) => b.checkOut >= addDays(today, -14) && !b.erased && !o.checked.has(b.id),
        )
      : [],
  };
}
