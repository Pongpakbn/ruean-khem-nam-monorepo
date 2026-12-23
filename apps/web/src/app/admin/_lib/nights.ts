import { addDays, addMonths, nightsOf } from '@rkn/shared';

export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
export const monthRange = (month: string) => ({
  from: month,
  to: addDays(addMonths(month, 1), -1),
});
export const isMonth = (v: string | null): v is string => !!v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

/** ช่วงคืนที่เลือก รวมคืนสุดท้าย */
export interface NightRange {
  from: string;
  to: string;
}

/** แตะคืนแรกแล้วแตะคืนสุดท้าย ถ้ามีคืนที่เลือกไม่ได้คั่นอยู่ ให้เริ่มนับใหม่จากคืนที่แตะ */
export function pickNight(
  range: NightRange | null,
  night: string,
  selectable: (night: string) => boolean,
): NightRange | null {
  if (range && range.from === range.to) {
    if (night === range.from) return null;
    if (night > range.from && nightsOf(range.from, addDays(night, 1)).every(selectable))
      return { from: range.from, to: night };
  }
  return { from: night, to: night };
}
