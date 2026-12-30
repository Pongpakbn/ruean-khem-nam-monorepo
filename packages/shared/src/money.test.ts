import { expect, test } from 'vitest';
import { type LedgerPayment, monthReport, monthsUntil, signed, splitIncome } from './money.ts';
import { ratesOf } from './pricing.ts';
import { DEFAULT_SETTINGS } from './settings.ts';

const rates = ratesOf({ ...DEFAULT_SETTINGS, extraBedPrice: 200 });
const stay = {
  checkIn: '2027-01-20',
  checkOut: '2027-01-22',
  cabin: true,
  campGuests: 4,
  extraBeds: 1,
  rates,
  adjustment: 0,
  total: 3600,
};

test('แบ่งเงินเป็นบ้าน ลาน เตียงเสริม ผลรวมไม่ขาดไม่เกินแม้หารไม่ลงตัว', () => {
  expect(splitIncome(3600, stay)).toEqual({ cabin: 2000, camp: 1200, extraBeds: 400, common: 0 });
  for (const amount of [1, 2, 7, 333, 1799, -1001]) {
    const s = splitIncome(amount, stay);
    expect(s.cabin + s.camp + s.extraBeds).toBe(amount);
  }
  // ขั้นต่ำวันหยุดของลานนับเป็นเงินค่าลาน
  const camp = { ...stay, cabin: false, extraBeds: 0, campGuests: 1, total: 2000 };
  expect(splitIncome(1000, camp)).toEqual({ cabin: 0, camp: 1000, extraBeds: 0, common: 0 });
  // ส่วนลดเฉลี่ยทุกส่วน ไม่ได้หักจากค่าลานอย่างเดียว
  const less = splitIncome(1800, { ...stay, adjustment: -1800, total: 1800 });
  expect(less).toEqual({ cabin: 1000, camp: 600, extraBeds: 200, common: 0 });
  expect(splitIncome(500, { ...stay, total: 0, cabin: false, extraBeds: 0 }).cabin).toBe(500);
  // ค่าส่วนกลางแยกจากค่าลาน
  const shared = { ...stay, rates: { ...rates, commonFee: 100 }, total: 3800 };
  expect(splitIncome(3800, shared)).toEqual({
    cabin: 2000,
    camp: 1200,
    extraBeds: 400,
    common: 200,
  });
  const part = splitIncome(333, shared);
  expect(part.cabin + part.camp + part.extraBeds + part.common).toBe(333);
});

test('สรุปเดือน: รับหักคืน แยกวิธีจ่าย และเฉลี่ยค่าไฟเฉพาะคืนที่พักแล้ว', () => {
  const pay = (kind: LedgerPayment['kind'], method: LedgerPayment['method'], amount: number) => ({
    ...{ id: 1, bookingId: 'x', guestName: 'ก', paidOn: '2027-01-20', kind, method, amount },
    split: splitIncome(signed({ kind, amount }), {
      ...stay,
      campGuests: 0,
      extraBeds: 0,
      total: 2000,
    }),
  });
  const r = monthReport('2027-01', {
    payments: [
      pay('deposit', 'transfer', 1000),
      pay('balance', 'cash', 1000),
      pay('refund', 'transfer', 400),
      pay('damage', 'cash', 50),
    ],
    expenses: [
      { category: 'electricity', amount: 900 },
      { category: 'laundry', amount: 100 },
    ],
    nights: [
      { night: '2027-01-19', status: 'checked_out' },
      { night: '2027-01-20', status: 'checked_in' },
      { night: '2027-01-21', status: 'checked_in' },
      { night: '2027-01-25', status: 'confirmed' },
      { night: '2027-01-26', status: 'pending_deposit' },
      { night: '2027-01-27', status: null },
    ],
    statuses: ['cancelled', 'no_show', 'cancelled', 'confirmed'],
    today: '2027-01-20',
  });
  expect(r).toMatchObject({
    income: 1650,
    expense: 1000,
    profit: 650,
    byStay: { cabin: 1600, camp: 0, extraBeds: 0, damage: 50 },
    byMethod: { transfer: 600, cash: 1050 },
    nightsInMonth: 31,
    nightsStayed: 2,
    nightsBooked: 4,
    cancelled: 2,
    noShow: 1,
    electricityPerNight: 450,
  });
  expect(r.byCategory[0]).toEqual({ category: 'electricity', amount: 900 });
});

test('ย้อนหลัง 12 เดือนข้ามปี', () => {
  const m = monthsUntil('2027-02', 12);
  expect([m[0], m[10], m[11], m.length]).toEqual(['2026-03', '2027-01', '2027-02', 12]);
});
