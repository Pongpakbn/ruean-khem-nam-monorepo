import { expect, test } from 'vitest';
import { actionsFor, cancellationPolicy, holdUntil } from './booking.ts';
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
  const hours = (checkIn: string) =>
    holdUntil(checkIn, '2027-01-10', 0, DEFAULT_SETTINGS) / 3_600_000;
  expect([hours('2027-01-10'), hours('2027-01-11'), hours('2027-01-12')]).toEqual([1, 1, 3]);
});

test('ปุ่มที่กดได้ขึ้นกับสถานะ', () => {
  expect(actionsFor('confirmed')).toEqual([
    'check_in',
    'cancel',
    'no_show',
    'receive_payment',
    'pay_refund',
    'void_payment',
  ]);
  expect(actionsFor('expired')).toEqual(['receive_late', 'restore', 'pay_refund', 'void_payment']);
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
