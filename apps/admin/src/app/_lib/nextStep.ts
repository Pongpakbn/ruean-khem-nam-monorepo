import {
  type BookingAction,
  type BookingView,
  daysBetween,
  hasLateMoney,
  hasLateSlip,
  isAutoBooked,
  isMoneyUnchecked,
  isUncheckedLapse,
  refundOwed,
  todayInThailand,
} from '@rkn/shared';
import { baht, shortDate, timeLeft } from './format';

/** ปุ่มที่ต้องถามต่อในหน้าต่างก่อนบันทึก */
export type Asking = Exclude<
  BookingAction,
  | 'reject_slip'
  | 'dismiss_slip'
  | 'no_transfer'
  | 'extend_hold'
  | 'restore'
  | 'void_payment'
  | 'undo_write_off'
>;

export const cancelledByText = (b: BookingView) =>
  b.cancelledBy === 'us' ? 'เราเป็นฝ่ายปิด' : 'ลูกค้ายกเลิก';

/** ทำไมรายการนี้ถึงไม่ได้มา ส่วนเหตุผลที่พิมพ์ไว้ตอนยกเลิกอยู่ใน cancelReason */
export function endedCause(b: BookingView): string {
  if (b.status === 'cancelled') return cancelledByText(b);
  return b.status === 'no_show' ? 'ไม่มาตามนัด' : 'มัดจำไม่ทันเวลา';
}

/** รายการที่ไม่ได้มาแล้วแต่ยังมีเงินหรือสลิปต้องจัดการ */
export const needsFollowUp = (b: BookingView) =>
  refundOwed(b) > 0 || isMoneyUnchecked(b) || hasLateSlip(b) || (isUncheckedLapse(b) && !b.erased);

/** สิ่งที่ต้องรู้หรือทำต่อกับรายการนี้ */
export function nextStep(b: BookingView, now: number): string {
  const owed = refundOwed(b);
  const settle = owed > 0 ? `ต้องคืนเงิน ${baht(owed)}` : `เก็บอีก ${baht(b.balance)}`;
  if (b.status === 'pending_deposit' && b.holdExpiresAt)
    return `มัดจำ ${baht(b.deposit)} เหลือเวลา ${timeLeft(b.holdExpiresAt, now)}`;
  if (isAutoBooked(b)) return `เช็กยอดเข้าบัญชี ${baht(b.deposit)}`;
  if (isMoneyUnchecked(b)) return `ยกเลิกแล้ว เช็กยอดเข้าบัญชี ${baht(b.paid)} ก่อนคืนเงิน`;
  if (b.status === 'confirmed') {
    const days = daysBetween(todayInThailand(now), b.checkIn);
    if (days === 0) return `เข้าพักวันนี้ ${settle}`;
    if (days === 1) return `เข้าพักพรุ่งนี้ ${settle}`;
    return days > 0 ? `อีก ${days} วัน ${settle}` : 'เลยวันเข้าพักแล้ว';
  }
  if (b.status === 'checked_in')
    return `ออก ${shortDate(b.checkOut)}${b.balance === 0 ? '' : ` ${settle}`}`;
  if (b.status === 'pending_review') return `เช็กยอดเข้าบัญชี ${baht(b.deposit)}`;
  if (hasLateSlip(b)) return `แนบสลิปช้า เช็กยอดเข้าบัญชี ${baht(b.deposit)}`;
  if (isUncheckedLapse(b) && !b.erased) return `เช็กว่าโอนมัดจำ ${baht(b.deposit)} มาหรือยัง`;
  if (hasLateMoney(b)) return `โอนช้า ${baht(owed)} ย้ายวันหรือคืนเงิน`;
  if (owed > 0) return settle;
  if (b.refundedOn) return `คืนเงินแล้ว ${baht(b.refundDue ?? 0)}`;
  if (b.status === 'checked_out' && b.balance > 0) return `ยังเก็บไม่ครบ ขาด ${baht(b.balance)}`;
  if (b.writtenOff > 0) return `ยกยอดค้างแล้ว ${baht(b.writtenOff)}`;
  return `ยอดรวม ${baht(b.total)}`;
}
