import { expect, test } from 'vitest';
import { bookingHref, nightsFrom, readStay } from './stay.ts';

const freeExcept =
  (...full: string[]) =>
  (night: string) =>
    !full.includes(night);

test('นับคืนว่างต่อกัน ไม่เกิน 3 คืน', () => {
  expect(nightsFrom('2027-01-10', freeExcept())).toBe(3);
  expect(nightsFrom('2027-01-10', freeExcept('2027-01-12'))).toBe(2);
  // คืนถัดไปเต็ม คืนต่อจากนั้นว่างก็พักข้ามไม่ได้
  expect(nightsFrom('2027-01-10', freeExcept('2027-01-11'))).toBe(1);
  expect(nightsFrom('2027-01-10', freeExcept('2027-01-10'))).toBe(0);
});

test('นับข้ามเดือนและข้ามปี', () => {
  expect(nightsFrom('2027-01-31', freeExcept('2027-02-02'))).toBe(2);
  expect(nightsFrom('2027-12-31', freeExcept())).toBe(3);
  expect(nightsFrom('2027-12-31', freeExcept('2028-01-01'))).toBe(1);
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
