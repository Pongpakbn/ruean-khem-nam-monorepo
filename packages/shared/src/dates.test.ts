import { expect, test } from 'vitest';
import {
  addDays,
  addMonths,
  daysBetween,
  isDate,
  isWeekendNight,
  nightsOf,
  todayInThailand,
} from './dates.ts';

test('หลังเที่ยงคืนเวลาไทยเป็นวันใหม่ แม้ UTC ยังเป็นวันเดิม', () => {
  expect(todayInThailand(new Date('2026-12-31T16:59:59Z'))).toBe('2026-12-31');
  expect(todayInThailand(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01');
});

test('คืนที่พักไม่รวมวันออก ข้ามเดือนและข้ามปีได้', () => {
  expect(nightsOf('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  expect(nightsOf('2028-02-28', '2028-03-01')).toEqual(['2028-02-28', '2028-02-29']);
  expect(nightsOf('2027-01-02', '2027-01-02')).toEqual([]);
});

test('บวกวันและเดือน', () => {
  expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  expect(daysBetween('2026-12-25', '2027-01-01')).toBe(7);
  expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
  expect(addMonths('2026-10-15', 3)).toBe('2027-01-15');
});

test('ปฏิเสธวันที่ที่ไม่มีจริง', () => {
  expect(isDate('2027-02-28')).toBe(true);
  for (const bad of ['2027-02-29', '2027-13-01', '2027-1-1', 'พรุ่งนี้', ''])
    expect(isDate(bad)).toBe(false);
});

test('คืนวันหยุดคือคืนศุกร์และเสาร์', () => {
  // 2027-01-01 เป็นวันศุกร์
  expect(nightsOf('2026-12-31', '2027-01-04').map(isWeekendNight)).toEqual([
    false,
    true,
    true,
    false,
  ]);
});
