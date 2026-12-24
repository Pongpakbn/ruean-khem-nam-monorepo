import { expect, test } from 'vitest';
import { bookingHref, dragNights, readStay, tapNight } from './stay.ts';

const freeExcept =
  (...full: string[]) =>
  (night: string) =>
    !full.includes(night);

test('แตะคืนแรกแล้วแตะคืนสุดท้าย ได้ไม่เกิน 3 คืน', () => {
  const one = { from: '2027-01-10', to: '2027-01-10' };
  expect(tapNight(one, '2027-01-12', freeExcept())).toEqual({
    from: '2027-01-10',
    to: '2027-01-12',
  });
  expect(tapNight(one, '2027-01-13', freeExcept())).toBe('long');
  // แตะคืนเดิมอีกครั้งคือเลิกเลือก
  expect(tapNight(one, '2027-01-10', freeExcept())).toBeNull();
  // คืนเต็มเลือกคร่อมไม่ได้ เริ่มใหม่จากคืนที่แตะ
  expect(tapNight(one, '2027-01-12', freeExcept('2027-01-11'))).toEqual({
    from: '2027-01-12',
    to: '2027-01-12',
  });
});

test('ลากย้อนหลังและข้ามปีได้ มีคืนเต็มคั่นคงช่วงเดิม', () => {
  expect(dragNights('2028-01-01', '2027-12-31', freeExcept())).toEqual({
    from: '2027-12-31',
    to: '2028-01-01',
  });
  expect(dragNights('2027-01-10', '2027-01-10', freeExcept())).toEqual({
    from: '2027-01-10',
    to: '2027-01-10',
  });
  expect(dragNights('2027-01-10', '2027-01-12', freeExcept('2027-01-11'))).toBeNull();
  expect(dragNights('2027-01-12', '2027-01-10', freeExcept('2027-01-11'))).toBeNull();
  expect(dragNights('2027-01-10', '2027-01-15', freeExcept())).toBe('long');
});

const today = '2027-01-10';
const read = (checkIn?: string | string[], nights?: string | string[]) =>
  readStay({ checkIn, nights }, today);

test('ลิงก์หน้าจองอ่านกลับได้ค่าเดิม', () => {
  const url = new URL(bookingHref('2027-02-28', 3), 'http://localhost');
  expect(url.pathname).toBe('/booking');
  expect(readStay(Object.fromEntries(url.searchParams), today)).toEqual({
    checkIn: '2027-02-28',
    nights: 3,
  });
});

test('URL ที่ไม่ครบ ซ้ำ หรือผิดรูปแบบใช้ไม่ได้', () => {
  expect(read(undefined, '1')).toBeNull();
  expect(read('2027-01-12')).toBeNull();
  expect(read(['2027-01-12', '2027-01-13'], '1')).toBeNull();
  expect(read('2027-01-12', ['1', '2'])).toBeNull();
  for (const night of ['2027-02-30', '2027-13-01', '2027-1-12', 'พรุ่งนี้', ''])
    expect(read(night, '1')).toBeNull();
  for (const nights of ['0', '4', '1.5', '2.0', '-1', '1e0', ' 2', 'สอง', ''])
    expect(read('2027-01-12', nights)).toBeNull();
});

test('เข้าพักได้ตั้งแต่พรุ่งนี้ ล่วงหน้าไม่เกิน 6 เดือน', () => {
  expect(read('2027-01-09', '1')).toBeNull();
  expect(read('2027-01-10', '1')).toBeNull();
  expect(read('2027-01-11', '1')).not.toBeNull();
  // คืนสุดท้ายที่เข้าพักได้ พักต่อเลยกำหนดได้
  expect(read('2027-07-10', '3')).not.toBeNull();
  expect(read('2027-07-11', '1')).toBeNull();
});
