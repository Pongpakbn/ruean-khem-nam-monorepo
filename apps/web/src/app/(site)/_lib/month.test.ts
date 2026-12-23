import { expect, test } from 'vitest';
import { monthDaysOf, nightState } from './month.ts';

test('เดือนเริ่มวันไหน เว้นช่องว่างหน้าวันที่ 1 ให้ตรงวัน', () => {
  // 1 มกราคม 2027 เป็นวันศุกร์
  const { blanks, nights } = monthDaysOf('2027-01-01');
  expect(blanks).toBe(5);
  expect([nights[0], nights.at(-1), nights.length]).toEqual(['2027-01-01', '2027-01-31', 31]);
});

test('ยังไม่มีข้อมูลต้องไม่บอกว่าว่าง', () => {
  const full = new Set(['2027-01-11']);
  const state = (night: string, taken: Set<string> | null) =>
    nightState(night, '2027-01-10', taken);
  expect(state('2027-01-12', null)).toBe('unknown');
  expect(state('2027-01-12', full)).toBe('free');
  expect(state('2027-01-11', full)).toBe('full');
  expect(state('2027-01-10', full)).toBe('free');
  expect(state('2027-01-09', full)).toBe('past');
});
