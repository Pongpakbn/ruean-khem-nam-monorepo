import {
  type BookingAction,
  type BookingView,
  daysBetween,
  hasLateMoney,
  hasLateSlip,
  refundOwed,
  todayInThailand,
} from '@rkn/shared';
import { baht, shortDate, timeLeft } from './format';

/** ปุ่มที่ต้องถามต่อในหน้าต่างก่อนบันทึก */
export type Asking = Exclude<
  BookingAction,
  'reject_slip' | 'dismiss_slip' | 'extend_hold' | 'restore' | 'void_payment' | 'undo_write_off'
>;

/** สิ่งที่ต้องรู้หรือทำต่อกับรายการนี้ */
export function nextStep(b: BookingView, now: number): string {
  const owed = refundOwed(b);
  const settle = owed > 0 ? `ต้องคืนเงิน ${baht(owed)}` : `เก็บอีก ${baht(b.balance)}`;
  if (b.status === 'pending_deposit' && b.holdExpiresAt)
    return `มัดจำ ${baht(b.deposit)} เหลือเวลา ${timeLeft(b.holdExpiresAt, now)}`;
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
  if (hasLateMoney(b)) return `โอนช้า ${baht(owed)} ย้ายวันหรือคืนเงิน`;
  if (owed > 0) return settle;
  if (b.refundedOn) return `คืนเงินแล้ว ${baht(b.refundDue ?? 0)}`;
  if (b.status === 'checked_out' && b.balance > 0) return `ยังเก็บไม่ครบ ขาด ${baht(b.balance)}`;
  if (b.writtenOff > 0) return `ยกยอดค้างแล้ว ${baht(b.writtenOff)}`;
  return `ยอดรวม ${baht(b.total)}`;
}

/** ชนิดของขั้นต่อไป ใช้กรอง เพราะข้อความเต็มมียอดและเวลาที่เปลี่ยนทุกนาที */
export function nextKind(b: BookingView, now: number): string {
  if (b.status === 'pending_deposit') return 'รอลูกค้าโอน';
  if (b.status === 'confirmed') {
    const days = daysBetween(todayInThailand(now), b.checkIn);
    if (days < 0) return 'เลยวันเข้าพักแล้ว';
    return days <= 1 ? 'เข้าพักวันนี้หรือพรุ่งนี้' : 'รอวันเข้าพัก';
  }
  if (b.status === 'checked_in') return 'รอออก';
  if (b.status === 'pending_review' || hasLateSlip(b)) return 'เช็กยอดเข้าบัญชี';
  if (hasLateMoney(b) || refundOwed(b) > 0) return 'ต้องคืนเงินหรือย้ายวัน';
  if (b.status === 'checked_out' && b.balance > 0) return 'ยังเก็บไม่ครบ';
  return 'ไม่มีอะไรต้องทำ';
}
