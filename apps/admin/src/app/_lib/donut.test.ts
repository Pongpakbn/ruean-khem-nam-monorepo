import { expect, test } from 'vitest';
import { donutOf } from './donut';

const part = (label: string, amount: number) => ({ label, amount });

test('เรียงจากมากไปน้อย ร้อยละรวมได้ 100 และยอดรวมเท่าผลบวก', () => {
  const d = donutOf([part('ก', 100), part('ข', 100), part('ค', 100), part('ว่าง', 0)]);
  expect(d.total).toBe(300);
  expect(d.slices.map((s) => s.percent)).toEqual([34, 33, 33]);
  expect(d.slices.at(-1)?.start).toBeCloseTo(66.67, 1);
});

test('เกิน 6 หมวดรวมหมวดเล็กเป็นชิ้นเดียว ยอดไม่หาย', () => {
  const d = donutOf([8, 7, 6, 5, 4, 3, 2, 1].map((n) => part(`ห${n}`, n)));
  expect(d.slices).toHaveLength(6);
  expect(d.slices.at(-1)).toMatchObject({ label: 'ที่เหลือ 3 หมวด', amount: 6 });
  expect(d.slices.reduce((sum, s) => sum + s.amount, 0)).toBe(d.total);
});

test('ยอดติดลบไม่วาดเป็นชิ้น แต่ยังนับในยอดรวม', () => {
  const d = donutOf([part('บ้าน', -500), part('ลาน', 300)]);
  expect(d.total).toBe(-200);
  expect(d.slices).toMatchObject([{ label: 'ลาน', percent: 100 }]);
  expect(d.negative).toEqual([part('บ้าน', -500)]);
});

test('ไม่มีรายการเลย', () => {
  expect(donutOf([])).toEqual({ total: 0, slices: [], negative: [] });
});
