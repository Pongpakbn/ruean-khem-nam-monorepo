import { expect, test } from 'vitest';
import { monthInYear, monthsFrom } from './nights';

test('เปลี่ยนปีคงเดือนเดิม ถ้าไม่มีใช้เดือนที่ใกล้สุดของปีนั้น', () => {
  const months = monthsFrom('2025-11', '2027-02');
  expect(monthInYear(months, '2026', '2027-02')).toBe('2026-02');
  expect(monthInYear(months, '2025', '2026-03')).toBe('2025-11');
  expect(monthInYear(months, '2027', '2026-12')).toBe('2027-02');
});
