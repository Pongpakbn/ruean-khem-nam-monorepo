import { expect, test } from 'vitest';
import { actionsFor, cancellationPolicy, holdUntil, refundOnCancel } from './booking.ts';
import { newBookingSchema, phoneSchema } from './schemas.ts';
import { DEFAULT_SETTINGS } from './settings.ts';

const booking = {
  checkIn: '2027-01-20',
  originalCheckIn: '2027-01-20',
  lateMoves: 0,
  depositPaid: 500,
};
const policy = (today: string, o = {}) =>
  cancellationPolicy({ ...booking, ...o }, today, DEFAULT_SETTINGS);

test('กติกายกเลิกตามจำนวนวันก่อนเข้าพัก', () => {
  expect(policy('2027-01-13')).toMatchObject({ rule: 'full_refund', refund: 500, canMove: true });
  const move = { rule: 'move_once', refund: 0, canMove: true, moveUntil: '2027-04-20' };
  expect(policy('2027-01-14')).toEqual(move);
  expect(policy('2027-01-19')).toEqual(move);
  expect(policy('2027-01-14', { lateMoves: 1 })).toMatchObject({ canMove: false, refund: 0 });
  // เลื่อนไปแล้ว วันใหม่ยังอยู่ไกลก็ไม่คืน
  expect(policy('2026-12-01', { lateMoves: 1 })).toMatchObject({ canMove: false, refund: 0 });
  expect(policy('2027-01-20')).toMatchObject({ rule: 'no_refund', refund: 0, canMove: false });
});

test('เวลาโอนสั้นลงเมื่อเข้าพักวันนี้หรือพรุ่งนี้', () => {
  const now = Date.parse('2027-01-10T12:00:00+07:00');
  const hours = (checkIn: string) =>
    (holdUntil(checkIn, '2027-01-10', now, DEFAULT_SETTINGS) - now) / 3_600_000;
  expect([hours('2027-01-10'), hours('2027-01-11'), hours('2027-01-12')]).toEqual([1, 1, 3]);
});

test('เวลาโอนไม่หมดกลางดึก เลื่อนเป็น 9 โมงเช้า ยกเว้นเข้าพักวันนี้', () => {
  const until = (time: string, checkIn = '2027-01-20') =>
    holdUntil(checkIn, '2027-01-10', Date.parse(`2027-01-10T${time}+07:00`), DEFAULT_SETTINGS);
  const at = (iso: string) => Date.parse(`${iso}+07:00`);
  expect(until('18:59:00')).toBe(at('2027-01-10T21:59:00'));
  expect(until('19:00:00')).toBe(at('2027-01-11T09:00:00'));
  expect(until('22:15:00')).toBe(at('2027-01-11T09:00:00'));
  expect(until('01:30:00')).toBe(at('2027-01-10T09:00:00'));
  expect(until('06:00:00')).toBe(at('2027-01-10T09:00:00'));
  expect(until('21:30:00', '2027-01-11')).toBe(at('2027-01-11T09:00:00'));
  expect(until('21:30:00', '2027-01-10')).toBe(at('2027-01-10T22:30:00'));
});

test('ยอดคืนเมื่อยกเลิกช้าไม่ติดลบ แม้เงินที่เหลือน้อยกว่ามัดจำ', () => {
  const b = { paid: 200, deposit: 500, depositPaid: 500 };
  expect(refundOnCancel('guest', b, { refund: 0 })).toBe(0);
});

test('ปุ่มที่กดได้ขึ้นกับสถานะ', () => {
  const none = { balance: 0, writtenOff: 0, source: 'phone', expiredAt: null } as const;
  expect(actionsFor({ ...none, status: 'confirmed', paid: 500, slipAt: null })).toEqual([
    'check_in',
    'cancel',
    'no_show',
    'receive_payment',
    'pay_refund',
    'void_payment',
  ]);
  // ระบบยืนยันจากสลิปเอง ยังไม่เช็กเงิน ปุ่มที่ถือว่าเงินเข้าแล้วหายไป
  expect(actionsFor({ ...none, status: 'confirmed', paid: 500, slipAt: 1 })).toEqual([
    'confirm_money',
    'reject_slip',
    'cancel',
    'void_payment',
  ]);
  const late = ['receive_late', 'restore', 'pay_refund', 'void_payment'];
  expect(actionsFor({ ...none, status: 'expired', paid: 0, slipAt: null })).toEqual(late);
  expect(actionsFor({ ...none, status: 'cancelled', paid: 0, slipAt: null })).toEqual(late);
  expect(actionsFor({ ...none, status: 'cancelled', paid: 500, slipAt: null })).toEqual(
    late.slice(1),
  );
  expect(actionsFor({ ...none, status: 'expired', paid: 0, slipAt: 1 })).toEqual([
    ...late,
    'dismiss_slip',
  ]);
  const lapsed = { ...none, status: 'expired', paid: 0, slipAt: null, expiredAt: 1 } as const;
  expect(actionsFor(lapsed)).toEqual([...late, 'no_transfer']);
  expect(actionsFor({ ...lapsed, source: 'web' })).toEqual(late);
  const out = { status: 'checked_out', paid: 500, slipAt: null } as const;
  const money = ['restore', 'receive_payment', 'pay_refund', 'void_payment'];
  expect(actionsFor({ ...none, ...out })).toEqual(money);
  expect(actionsFor({ ...none, ...out, balance: 500 })).toEqual([...money, 'write_off']);
  expect(actionsFor({ ...none, ...out, writtenOff: 500 })).toEqual([...money, 'undo_write_off']);
});

test('เบอร์โทรเขียนต่างกันได้ค่าเดียวกัน', () => {
  for (const v of ['0812345678', '081-234-5678', '+66 81 234 5678', '66812345678'])
    expect(phoneSchema.parse(v)).toBe('0812345678');
  expect(phoneSchema.safeParse('08123').success).toBe(false);
});

test('ข้อมูลจองที่ผิดถูกปฏิเสธ', () => {
  const ok = {
    checkIn: '2027-01-04',
    checkOut: '2027-01-05',
    cabin: true,
    campGuests: 0,
    guestName: 'ทดสอบ',
    phone: '0812345678',
  };
  const valid = (o: object) => newBookingSchema.safeParse({ ...ok, ...o }).success;
  expect(valid({})).toBe(true);
  expect(valid({ checkOut: '2027-01-04' })).toBe(false);
  expect(valid({ checkOut: '2027-02-04' })).toBe(false);
  expect(valid({ cabin: false })).toBe(false);
  expect(valid({ cabin: false, campGuests: 2, extraBeds: 1 })).toBe(false);
  expect(valid({ campGuests: 1.5 })).toBe(false);
  expect(valid({ guestName: '  ' })).toBe(false);
  expect(valid({ total: 1 })).toBe(false);
});
