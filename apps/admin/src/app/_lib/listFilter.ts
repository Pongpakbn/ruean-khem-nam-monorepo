export interface ValueColumn<T> {
  id: string;
  /** ค่าที่ใช้เรียง วันที่ใช้แบบ 2026-12-24 */
  value: (row: T) => string | number;
  /** ข้อความที่ใช้กรอง ไม่ใส่คือใช้ value */
  text?: (row: T) => string;
}
/** ข้อความที่เลือกไว้ของแต่ละคอลัมน์ */
export type Picked = Record<string, string[]>;
export interface SortBy {
  id: string;
  descending: boolean;
}

const EMPTY = 'ไม่ได้ใส่';

/** เรียงแบบไทย และเลขในข้อความเรียงตามจำนวน 5 จึงมาก่อน 12 */
export const compareValues = (a: string | number, b: string | number): number =>
  typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), 'th', { numeric: true });

export const textIn = <T>(column: ValueColumn<T>, row: T): string =>
  (column.text?.(row) ?? String(column.value(row))) || EMPTY;

export function sortRows<T>(rows: T[], columns: ValueColumn<T>[], by: SortBy | null): T[] {
  const column = columns.find((c) => c.id === by?.id);
  if (!by || !column) return rows;
  const direction = by.descending ? -1 : 1;
  return [...rows].sort((a, b) => direction * compareValues(column.value(a), column.value(b)));
}

/** ตัวเลือกของคอลัมน์จากข้อมูลที่มีจริง ตัวที่เลือกไว้ยังอยู่แม้ค้นหาแล้วไม่มีแถวนั้น */
export function textsIn<T>(rows: T[], column: ValueColumn<T>, picked: string[] = []): string[] {
  const sorted = sortRows(rows, [column], { id: column.id, descending: false });
  return [...new Set([...sorted.map((r) => textIn(column, r)), ...picked])];
}

/** คอลัมน์เดียวกันเลือกหลายค่าได้ ตรงค่าใดค่าหนึ่งก็ผ่าน แต่ต้องผ่านทุกคอลัมน์ที่เลือก */
export function withPicked<T>(rows: T[], columns: ValueColumn<T>[], picked: Picked): T[] {
  const used = columns.filter((c) => picked[c.id]?.length);
  if (used.length === 0) return rows;
  return rows.filter((r) => used.every((c) => picked[c.id]?.includes(textIn(c, r))));
}
