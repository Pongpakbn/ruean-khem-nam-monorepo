import { addDays, addMonths } from '@rkn/shared';

export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
export const monthRange = (month: string) => ({
  from: month,
  to: addDays(addMonths(month, 1), -1),
});
/** ทุกเดือนตั้งแต่ first ถึง last แบบ YYYY-MM ใหม่สุดก่อน */
export function monthsFrom(first: string, last: string): string[] {
  const months: string[] = [];
  for (let m = last; m >= first; m = addMonths(`${m}-01`, -1).slice(0, 7)) months.push(m);
  return months;
}
/** เปลี่ยนปีโดยคงเดือนเดิมไว้ ถ้าปีนั้นเลือกเดือนนี้ไม่ได้ ใช้เดือนที่ใกล้ที่สุดของปีนั้น */
export function monthInYear(months: string[], year: string, current: string): string {
  const inYear = months.filter((m) => m.startsWith(year)).sort();
  const want = `${year}${current.slice(4)}`;
  if (inYear.includes(want)) return want;
  const [first = current, last = first] = [inYear[0], inYear.at(-1)];
  return want < first ? first : last;
}
export const isMonth = (v: string | null): v is string => !!v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
