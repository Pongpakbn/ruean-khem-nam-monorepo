import { describe, expect, test } from 'vitest';
import { sortRows, textsIn, type ValueColumn, withPicked } from './listFilter';

interface Row {
  name: string;
  total: number;
  day: string;
}
const NAME: ValueColumn<Row> = { id: 'name', value: (r) => r.name };
const TOTAL: ValueColumn<Row> = {
  id: 'total',
  value: (r) => r.total,
  text: (r) => `${r.total} บาท`,
};
const DAY: ValueColumn<Row> = {
  id: 'day',
  value: (r) => r.day,
  text: (r) => (r.day ? r.day.slice(0, 7) : ''),
};
const COLUMNS = [NAME, TOTAL, DAY];
const ROWS: Row[] = [
  { name: 'เอก', total: 1200, day: '2027-01-05' },
  { name: 'กานต์', total: 500, day: '2026-12-30' },
  { name: 'ขวัญ', total: 500, day: '' },
];
const names = (rows: Row[]) => rows.map((r) => r.name);

describe('กรองและเรียงในตาราง', () => {
  test('ตัวเลือกไม่ซ้ำ เรียงตามค่าจริง และช่องว่างมีให้เลือก', () => {
    expect(textsIn(ROWS, TOTAL)).toEqual(['500 บาท', '1200 บาท']);
    expect(textsIn(ROWS, DAY)).toEqual(['ไม่ได้ใส่', '2026-12', '2027-01']);
  });
  test('ตัวที่เลือกไว้ไม่หายจากตัวเลือกเมื่อไม่มีแถวนั้นแล้ว', () => {
    expect(textsIn([], NAME, ['เอก'])).toEqual(['เอก']);
  });
  test('ในคอลัมน์เดียวตรงค่าใดก็ได้ ข้ามคอลัมน์ต้องตรงทั้งหมด', () => {
    expect(names(withPicked(ROWS, COLUMNS, { name: ['เอก', 'ขวัญ'] }))).toEqual(['เอก', 'ขวัญ']);
    expect(names(withPicked(ROWS, COLUMNS, { name: ['เอก', 'ขวัญ'], total: ['500 บาท'] }))).toEqual([
      'ขวัญ',
    ]);
  });
  test('ไม่ได้เลือกอะไรคืนรายการตัวเดิม ตารางจะได้ไม่เด้งกลับหน้า 1', () => {
    expect(withPicked(ROWS, COLUMNS, { name: [] })).toBe(ROWS);
    expect(sortRows(ROWS, COLUMNS, null)).toBe(ROWS);
  });
  test('เรียงแบบไทยและแบบตัวเลข ไม่แก้รายการเดิม', () => {
    expect(names(sortRows(ROWS, COLUMNS, { id: 'name', descending: false }))).toEqual([
      'กานต์',
      'ขวัญ',
      'เอก',
    ]);
    expect(sortRows(ROWS, COLUMNS, { id: 'total', descending: true })[0]?.name).toBe('เอก');
    expect(names(ROWS)).toEqual(['เอก', 'กานต์', 'ขวัญ']);
  });
});
