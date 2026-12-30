import { expect, test } from 'vitest';
import {
  isFirstWebHold,
  reviewUrgent,
  WEB_HOLD,
  type WebStay,
  webStayProblem,
} from './web-booking.ts';

const TODAY = '2027-01-10';
const limits = { campMaxGuests: 20, extraBedCount: 1, extraBedPrice: 200 };
const stay = (o: Partial<WebStay> = {}): WebStay => ({
  checkIn: '2027-01-20',
  checkOut: '2027-01-21',
  cabin: true,
  campGuests: 0,
  extraBeds: 0,
  adults: 2,
  children: 0,
  ...o,
});
const field = (o: Partial<WebStay>, l: Partial<typeof limits> | { extraBedPrice: null } = {}) =>
  webStayProblem(stay(o), TODAY, { ...limits, ...l })?.field;

test('จองบนเว็บได้ตั้งแต่พรุ่งนี้ ไม่เกิน 6 เดือน ครั้งละไม่เกิน 3 คืน', () => {
  expect(field({})).toBeUndefined();
  expect(field({ checkIn: TODAY, checkOut: '2027-01-11' })).toBe('checkIn');
  expect(field({ checkIn: '2027-01-11', checkOut: '2027-01-14' })).toBeUndefined();
  expect(field({ checkIn: '2027-01-11', checkOut: '2027-01-15' })).toBe('checkOut');
  expect(field({ checkOut: '2027-01-20' })).toBe('checkOut');
  expect(field({ checkIn: '2027-07-10', checkOut: '2027-07-11' })).toBeUndefined();
  expect(field({ checkIn: '2027-07-11', checkOut: '2027-07-12' })).toBe('checkIn');
});

test('บ้านพักนอนได้ 2 คนรวมเด็ก เกินนั้นใช้เตียงเสริม กางเต็นท์ หรือโทรตกลง', () => {
  expect(field({ adults: 1, children: 1 })).toBeUndefined();
  expect(field({ children: 1 })).toBe('children');
  expect(field({ children: 1, extraBeds: 1 })).toBeUndefined();
  expect(field({ children: 2, extraBeds: 1 })).toBe('children');
  expect(field({ children: 1, campGuests: 1 })).toBeUndefined();
  const message = (l: object) =>
    webStayProblem(stay({ children: 1 }), TODAY, { ...limits, ...l })?.message;
  expect(message({})).toContain('เพิ่มเตียงเสริม');
  // ยังไม่ตั้งราคาเตียงเสริม เว็บไม่มีช่องให้เลือก จึงให้โทรอย่างเดียว
  expect(message({ extraBedPrice: null })).toContain('โทรคุยเรื่องเตียงเสริม');
  // ลานคิดเงินตามคน เด็กต้องนับด้วย
  expect(field({ cabin: false, campGuests: 5, children: 3 })).toBeUndefined();
  expect(field({ cabin: false, campGuests: 2, children: 3 })).toBe('campGuests');
});

test('ที่นอนต้องพอ และเตียงเสริมเลือกได้เมื่อตั้งราคาแล้ว', () => {
  expect(field({ adults: 3 })).toBe('adults');
  expect(field({ adults: 3, extraBeds: 1 })).toBeUndefined();
  expect(field({ adults: 3, extraBeds: 1 }, { extraBedPrice: null })).toBe('extraBeds');
  expect(field({ adults: 4, extraBeds: 2 })).toBe('extraBeds');
  expect(field({ cabin: false })).toBe('cabin');
  expect(field({ cabin: false, campGuests: 2 })).toBeUndefined();
  expect(field({ cabin: false, campGuests: 2, extraBeds: 1 })).toBe('extraBeds');
  expect(field({ cabin: false, campGuests: 3 })).toBe('campGuests');
  expect(field({ cabin: false, adults: 21, campGuests: 21 })).toBe('campGuests');
});

test('แยกช่วงที่ลูกค้ากำลังโอนออกจากรายการที่ต้องตาม', () => {
  const b = { source: 'web', status: 'pending_deposit', createdAt: 1000 } as const;
  expect(isFirstWebHold({ ...b, holdExpiresAt: 1000 + WEB_HOLD })).toBe(true);
  // ที่บ้านกดสลิปไม่ถูก ได้เวลาใหม่ยาวกว่าเดิม
  expect(isFirstWebHold({ ...b, holdExpiresAt: 1000 + 3 * 3_600_000 })).toBe(false);
  expect(isFirstWebHold({ ...b, source: 'phone', holdExpiresAt: 1001 })).toBe(false);
});

test('สลิปค้างเกิน 24 ชม. หรืออีก 2 วันเข้าพัก ต้องรีบตรวจ', () => {
  const now = Date.parse('2027-01-10T12:00:00+07:00');
  const b = { status: 'pending_review', slipAt: now - 1000, checkIn: '2027-01-13' } as const;
  expect(reviewUrgent(b, now)).toBe(false);
  expect(reviewUrgent({ ...b, checkIn: '2027-01-12' }, now)).toBe(true);
  expect(reviewUrgent({ ...b, slipAt: now - 24 * 3_600_000 }, now)).toBe(true);
  expect(reviewUrgent({ ...b, status: 'confirmed', slipAt: null }, now)).toBe(false);
});
