import { expect, test } from 'vitest';
import { todayInThailand } from './index';

test('หลังเที่ยงคืนเวลาไทยเป็นวันใหม่ แม้ UTC ยังเป็นวันเดิม', () => {
  expect(todayInThailand(new Date('2026-12-31T16:59:59Z'))).toBe('2026-12-31');
  expect(todayInThailand(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01');
});
