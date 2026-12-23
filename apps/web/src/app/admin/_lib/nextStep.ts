import { type BookingView, daysBetween, needsRefund, todayInThailand } from '@rkn/shared';
import { baht, shortDate, timeLeft } from './format';

/** สิ่งที่ต้องรู้หรือทำต่อกับรายการนี้ */
export function nextStep(b: BookingView, now: number): string {
  if (b.status === 'pending_deposit' && b.holdExpiresAt)
    return `มัดจำ ${baht(b.deposit)} เหลือเวลา ${timeLeft(b.holdExpiresAt, now)}`;
  if (b.status === 'confirmed') {
    const days = daysBetween(todayInThailand(now), b.checkIn);
    if (days === 0) return `เข้าพักวันนี้ เก็บอีก ${baht(b.balance)}`;
    if (days === 1) return `เข้าพักพรุ่งนี้ เก็บอีก ${baht(b.balance)}`;
    return days > 0 ? `อีก ${days} วัน เก็บอีก ${baht(b.balance)}` : 'เลยวันเข้าพักแล้ว';
  }
  if (b.status === 'checked_in')
    return `ออก ${shortDate(b.checkOut)}${b.balance > 0 ? ` ยอดที่ต้องเก็บ ${baht(b.balance)}` : ''}`;
  if (b.status === 'pending_review') return `เช็กยอดเข้าบัญชี ${baht(b.deposit)}`;
  if (needsRefund(b)) return `ต้องคืนเงิน ${baht(b.refundDue ?? 0)}`;
  if (b.refundedOn) return `คืนเงินแล้ว ${baht(b.refundDue ?? 0)}`;
  if (b.status === 'checked_out' && b.balance > 0) return `ยังเก็บไม่ครบ ขาด ${baht(b.balance)}`;
  return `ยอดรวม ${baht(b.total)}`;
}
