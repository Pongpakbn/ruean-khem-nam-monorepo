import { addMonths, daysBetween, hourInThailand } from './dates.ts';
import type { Settings } from './settings.ts';

const HOUR = 3_600_000;

export const BOOKING_STATUSES = [
  'pending_deposit',
  'pending_review',
  'confirmed',
  'checked_in',
  'checked_out',
  'expired',
  'cancelled',
  'no_show',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const STATUS_LABEL: Record<BookingStatus, string> = {
  pending_deposit: 'รอมัดจำ',
  pending_review: 'รอตรวจสลิป',
  confirmed: 'จองแล้ว',
  checked_in: 'เข้าพัก',
  checked_out: 'ออกแล้ว',
  expired: 'หมดเวลา',
  cancelled: 'ยกเลิก',
  no_show: 'ไม่มา',
};

/** จองมาทางไหน */
export const SOURCE_LABEL = {
  phone: 'โทรหรือแชต',
  walk_in: 'มาที่หน้างาน',
  other: 'อื่น ๆ',
  web: 'จากเว็บ',
} as const;
export type BookingSource = keyof typeof SOURCE_LABEL;

export const BOOKING_ACTIONS = [
  'receive_deposit',
  'confirm_money',
  'receive_late',
  'reject_slip',
  'waive_deposit',
  'extend_hold',
  'check_in',
  'check_out',
  'cancel',
  'no_show',
  'restore',
  'receive_payment',
  'pay_refund',
  'void_payment',
  'dismiss_slip',
  'no_transfer',
  'write_off',
  'undo_write_off',
] as const;
export type BookingAction = (typeof BOOKING_ACTIONS)[number];

/** สถานะที่กดแต่ละอย่างได้ */
const ALLOWED_FROM: Record<BookingAction, readonly BookingStatus[]> = {
  receive_deposit: ['pending_deposit', 'pending_review'],
  // ระบบยืนยันเองแล้ว ที่บ้านเช็กว่าเงินเข้าจริง ดู isAutoBooked
  // ยกเลิกไปก่อนเช็กก็ยังต้องเช็ก ไม่อย่างนั้นจะคืนเงินที่ไม่เคยได้รับ ดู isMoneyUnchecked
  confirm_money: ['confirmed', 'cancelled'],
  // โอนมาหลังวันหลุดไปแล้ว เก็บยอดไว้ก่อน แล้วค่อยนำกลับมา ย้ายวัน หรือคืนเงิน
  receive_late: ['expired', 'cancelled'],
  // สลิปไม่ถูก กลับไปรอมัดจำพร้อมเวลาใหม่ ที่ confirmed กับ cancelled ได้เฉพาะเงินที่ยังไม่เช็ก ดู isMoneyUnchecked
  reject_slip: ['pending_review', 'confirmed', 'cancelled'],
  waive_deposit: ['pending_deposit', 'pending_review'],
  extend_hold: ['pending_deposit'],
  check_in: ['confirmed'],
  check_out: ['checked_in'],
  cancel: ['pending_deposit', 'pending_review', 'confirmed'],
  no_show: ['confirmed'],
  // แก้การกดพลาด หรือลูกค้าที่หมดเวลาแล้วกลับมาโอน
  restore: ['expired', 'cancelled', 'no_show', 'checked_in', 'checked_out'],
  receive_payment: ['confirmed', 'checked_in', 'checked_out'],
  // ยังไม่ยกเลิกก็คืนได้ เมื่อลดคืนหรือลดคนแล้วเงินที่รับไว้เกินยอดใหม่
  pay_refund: ['confirmed', 'checked_in', 'checked_out', 'expired', 'cancelled', 'no_show'],
  void_payment: ['confirmed', 'checked_in', 'checked_out', 'expired', 'cancelled', 'no_show'],
  // แนบสลิปมาหลังวันหลุดไปแล้ว ตรวจแล้วไม่พบเงิน
  dismiss_slip: ['expired'],
  // เลยเวลาโอน ที่บ้านเช็กแล้วว่าลูกค้าไม่ได้โอนจริง
  no_transfer: ['expired'],
  // ลูกค้าออกแล้วและจะไม่จ่ายส่วนที่เหลือ ปิดยอดโดยไม่ต้องลงว่ารับเงิน
  write_off: ['checked_out'],
  undo_write_off: ['checked_out'],
};

export const canDo = (action: BookingAction, status: BookingStatus): boolean =>
  ALLOWED_FROM[action].includes(status);

/**
 * ยกเลิกแล้วรับเงินที่โอนช้าได้เฉพาะรายการที่ไม่มีเงินอยู่กับเรา
 * ถ้ามีเงินอยู่ ยอดที่ต้องคืนคิดตามกติกายกเลิกไปแล้ว รับเพิ่มทางนี้ยอดนั้นจะผิด
 */
export const canReceiveLate = (b: { status: BookingStatus; paid: number }): boolean =>
  canDo('receive_late', b.status) && (b.status !== 'cancelled' || b.paid === 0);

/** สลิปที่ลูกค้าแนบมาหลังวันหลุดไปแล้ว และยังไม่มีใครตรวจ */
export const hasLateSlip = (b: { status: BookingStatus; slipAt: number | null }): boolean =>
  b.status === 'expired' && b.slipAt !== null;

/**
 * จองทางโทรหรือแชตแล้ววันหลุดเพราะเลยเวลา โดยยังไม่มีใครเช็กว่าลูกค้าโอนมาหรือยัง
 * สลิปอยู่ในแชต ระบบมองไม่เห็น ถ้าไม่เตือน เงินของคนที่โอนแล้วจะเงียบหาย
 * ลูกค้าเว็บแนบสลิปเองได้หลังหมดเวลา จึงไม่นับ ส่วน expiredAt ถูกล้างเมื่อที่บ้านเช็กเสร็จ
 */
export const isUncheckedLapse = (b: {
  status: BookingStatus;
  source: BookingSource;
  expiredAt: number | null;
  slipAt: number | null;
}): boolean =>
  b.status === 'expired' && b.source !== 'web' && b.expiredAt !== null && b.slipAt === null;

/**
 * ระบบยืนยันจาก QR สลิปให้เอง และที่บ้านยังไม่ได้เช็กว่าเงินเข้า (เช็กแล้ว slipAt จะถูกล้าง)
 * ระบบเช็กไม่ได้ว่าเงินเข้าจริง ที่บ้านจึงต้องกดเงินเข้าแล้ว หรือแจ้งปัญหาสลิป
 */
export const isAutoBooked = (b: { status: BookingStatus; slipAt: number | null }): boolean =>
  b.status === 'confirmed' && b.slipAt !== null;

/** มีมัดจำที่ระบบลงไว้เองและยังไม่มีใครเช็กว่าเงินเข้าจริง รวมรายการที่ยกเลิกไปก่อนเช็ก ห้ามนับเป็นรายรับและห้ามคืน */
export const isMoneyUnchecked = (b: { status: BookingStatus; slipAt: number | null }): boolean =>
  (b.status === 'confirmed' || b.status === 'cancelled') && b.slipAt !== null;

/** ปุ่มที่ถือว่าเงินเข้าแล้ว */
const AFTER_MONEY_CHECK: readonly BookingAction[] = [
  'check_in',
  'no_show',
  'receive_payment',
  'pay_refund',
];
export const lockedUntilMoneyChecked = (
  action: BookingAction,
  b: { status: BookingStatus; slipAt: number | null },
): boolean => isMoneyUnchecked(b) && AFTER_MONEY_CHECK.includes(action);

export const actionsFor = (b: {
  status: BookingStatus;
  source: BookingSource;
  expiredAt: number | null;
  paid: number;
  balance: number;
  writtenOff: number;
  slipAt: number | null;
}): BookingAction[] =>
  BOOKING_ACTIONS.filter((a) => {
    if (lockedUntilMoneyChecked(a, b)) return false;
    if (a === 'confirm_money') return isMoneyUnchecked(b);
    if (a === 'receive_late') return canReceiveLate(b);
    if (a === 'dismiss_slip') return hasLateSlip(b);
    if (a === 'no_transfer') return isUncheckedLapse(b);
    if (a === 'reject_slip' && b.status !== 'pending_review') return isMoneyUnchecked(b);
    if (a === 'write_off' && b.balance <= 0) return false;
    if (a === 'undo_write_off' && b.writtenOff === 0) return false;
    return canDo(a, b.status);
  });

/** แก้วัน จำนวนคน หรือข้อมูลติดต่อได้เฉพาะรายการที่ยังไม่จบ */
export const canEdit = (status: BookingStatus): boolean =>
  ['pending_deposit', 'pending_review', 'confirmed', 'checked_in'].includes(status);

/** วันหลุดไปแล้วแต่มีเงินลูกค้าอยู่กับเรา ย้ายไปวันอื่นได้โดยไม่ต้องโอนใหม่ */
export const hasLateMoney = (b: { status: BookingStatus; paid: number }): boolean =>
  b.status === 'expired' && b.paid > 0;

export interface CancellationPolicy {
  rule: 'full_refund' | 'move_once' | 'no_refund';
  /** ยอดคืนเมื่อลูกค้าเป็นฝ่ายยกเลิก */
  refund: number;
  canMove: boolean;
  /** เลื่อนไปเข้าพักได้ไม่เกินวันนี้ */
  moveUntil: string | null;
}

/**
 * ก่อน 7 วันคืนเต็ม / 1–6 วันไม่คืนแต่เลื่อนได้ 1 ครั้ง / วันเข้าพักหรือไม่มาไม่คืน
 * ใช้สิทธิ์เลื่อนไปแล้วไม่คืน ต่อให้วันใหม่อยู่ไกลแค่ไหน
 * น้ำหลากหรือเราปิดเองคืนเต็มเสมอ ดูที่ refundOnCancel
 */
export function cancellationPolicy(
  booking: { checkIn: string; originalCheckIn: string; lateMoves: number; depositPaid: number },
  today: string,
  settings: Pick<Settings, 'fullRefundDays' | 'moveWithinMonths'>,
): CancellationPolicy {
  const days = daysBetween(today, booking.checkIn);
  const moveUntil = addMonths(booking.originalCheckIn, settings.moveWithinMonths);
  if (days >= settings.fullRefundDays && booking.lateMoves === 0)
    return { rule: 'full_refund', refund: booking.depositPaid, canMove: true, moveUntil: null };
  if (days >= 1) {
    const canMove = booking.lateMoves === 0;
    return { rule: 'move_once', refund: 0, canMove, moveUntil: canMove ? moveUntil : null };
  }
  return { rule: 'no_refund', refund: 0, canMove: false, moveUntil: null };
}

/**
 * ยอดที่ต้องคืนเมื่อยกเลิก ค่าที่พักที่จ่ายล่วงหน้าเกินมัดจำคืนเสมอ
 * โอนเต็มมาก้อนเดียว depositPaid จะมากกว่ามัดจำ จึงริบได้ไม่เกินยอดมัดจำของการจอง
 * เคยคืนเงินที่รับเกินไปแล้ว ยอดที่รับอาจเหลือน้อยกว่ามัดจำ จึงต้องไม่ให้ติดลบ
 */
export const refundOnCancel = (
  by: 'guest' | 'us',
  b: { paid: number; deposit: number; depositPaid: number },
  policy: Pick<CancellationPolicy, 'refund'>,
): number =>
  by === 'us' || policy.refund > 0
    ? b.paid
    : Math.max(0, b.paid - Math.min(b.depositPaid, b.deposit));

/** ช่วงที่ลูกค้าและแอดมินน่าจะหลับ (ชั่วโมงตามเวลาไทย) */
const NIGHT_FROM = 22;
const NIGHT_UNTIL = 9;

/**
 * เวลาที่ต้องโอนมัดจำให้ทัน (มิลลิวินาที)
 * ถ้าไปหมดเวลากลางดึก เลื่อนเป็น 9 โมงเช้า ยกเว้นเข้าพักวันนี้ที่รอถึงเช้าไม่ได้
 */
export function holdUntil(
  checkIn: string,
  today: string,
  now: number,
  settings: Pick<Settings, 'holdHours' | 'holdHoursSoon'>,
): number {
  const days = daysBetween(today, checkIn);
  const until = now + (days <= 1 ? settings.holdHoursSoon : settings.holdHours) * HOUR;
  const hour = hourInThailand(until);
  if (days < 1 || (hour >= NIGHT_UNTIL && hour < NIGHT_FROM)) return until;
  const startOfHour = until - (until % HOUR);
  return startOfHour + ((NIGHT_UNTIL - hour + 24) % 24) * HOUR;
}
