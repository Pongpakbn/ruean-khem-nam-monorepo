import { expect, test } from 'vitest';
import { quote, type Stay } from './pricing.ts';
import { DEFAULT_SETTINGS } from './settings.ts';

// 2027-01-04 เป็นวันจันทร์ 2027-01-08 เป็นวันศุกร์
const stay = (o: Partial<Stay>): Stay => ({
  checkIn: '2027-01-04',
  checkOut: '2027-01-05',
  cabin: false,
  campGuests: 0,
  extraBeds: 0,
  ...o,
});
const none = new Set<string>();

test.each([
  ['บ้าน 1 คืน', { cabin: true }, 1000, 500],
  ['บ้านและเต็นท์ 4 คน', { cabin: true, campGuests: 4 }, 1600, 800],
  ['เต็นท์ 1 คน มัดจำไม่เกินยอดรวม', { campGuests: 1 }, 150, 150],
  ['เต็นท์ 2 คน', { campGuests: 2 }, 300, 300],
  ['เต็นท์ 4 คน', { campGuests: 4 }, 600, 300],
  ['เต็นท์ 5 คน มัดจำครึ่งหนึ่ง', { campGuests: 5 }, 750, 375],
  ['บ้าน 2 คืน', { cabin: true, checkOut: '2027-01-06' }, 2000, 1000],
  ['เต็นท์ 4 คน 2 คืน', { campGuests: 4, checkOut: '2027-01-06' }, 1200, 600],
])('%s', (_, o, total, deposit) => {
  expect(quote(stay(o), DEFAULT_SETTINGS, none)).toMatchObject({ total, deposit });
});

test('ขั้นต่ำของลานใช้เฉพาะคืนศุกร์ เสาร์ และวันหยุด เมื่อไม่ได้จองบ้าน', () => {
  const rates = { ...DEFAULT_SETTINGS, campPeakMinimum: 1000 };
  const amounts = (o: Partial<Stay>, holidays = none) =>
    quote(stay(o), rates, holidays).nights.map((n) => n.amount);
  // พฤหัส ศุกร์ เสาร์ อาทิตย์
  const weekend = { checkIn: '2027-01-07', checkOut: '2027-01-11' };
  expect(amounts({ ...weekend, campGuests: 2 })).toEqual([300, 1000, 1000, 300]);
  expect(amounts({ campGuests: 2 }, new Set(['2027-01-04']))).toEqual([1000]);
  expect(amounts({ ...weekend, campGuests: 8 })).toEqual([1200, 1200, 1200, 1200]);
  expect(amounts({ ...weekend, cabin: true })).toEqual([1000, 1000, 1000, 1000]);
});

test('เตียงเสริมที่ยังไม่มีราคาต้องบอกว่ารอข้อมูล ไม่ใช่คิดเป็นฟรีเงียบ ๆ', () => {
  const s = stay({ cabin: true, extraBeds: 1 });
  expect(quote(s, DEFAULT_SETTINGS, none)).toMatchObject({
    total: 1000,
    extraBedPricePending: true,
  });
  expect(quote(s, { ...DEFAULT_SETTINGS, extraBedPrice: 200 }, none)).toMatchObject({
    total: 1200,
    deposit: 600,
    extraBedPricePending: false,
  });
});
