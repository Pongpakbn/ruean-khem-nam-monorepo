import { z } from 'zod';
import type { BookingView } from './api.ts';
import type { Item, Repair } from './assets.ts';
import { addDays } from './dates.ts';
import type { MonthReport } from './money.ts';

export const WATER_LABEL = {
  clear: 'น้ำใส เล่นได้',
  low: 'น้ำน้อย',
  murky: 'น้ำขุ่น',
  strong: 'น้ำแรง อย่าลงเล่น',
  flood: 'น้ำหลาก',
} as const;
export type WaterLevel = keyof typeof WATER_LABEL;
export const WATER_LEVELS = Object.keys(WATER_LABEL) as [WaterLevel, ...WaterLevel[]];
export const waterSchema = z.strictObject({
  level: z.enum(WATER_LEVELS),
  note: z.string().trim().max(200).default(''),
});
export type WaterInput = z.infer<typeof waterSchema>;
export interface WaterReport extends WaterInput {
  at: number;
  actor: string;
}

export interface TodayView {
  date: string;
  water: WaterReport | null;
  /** รอตรวจสลิปและรอมัดจำ */
  waiting: BookingView[];
  arriving: BookingView[];
  tomorrow: BookingView[];
  staying: BookingView[];
  leaving: BookingView[];
  /** เลยวันแล้วแต่ยังไม่ได้กดเข้าพักหรือไม่มา */
  overdue: BookingView[];
  refunds: BookingView[];
  /** ออกแล้วแต่ยังเก็บเงินไม่ครบ */
  unpaid: BookingView[];
  /** ออกแล้วแต่ยังไม่ได้เช็กของ */
  unchecked: BookingView[];
  low: Item[];
  repairs: Repair[];
  /** มีคนพักแต่ไม่ได้ลงค่าไฟเกิน 1 เดือน */
  missingBill: boolean;
  month: MonthReport;
}

export const needsRefund = (b: Pick<BookingView, 'refundDue' | 'refundedOn'>): boolean =>
  !!b.refundDue && b.refundedOn === null;

/** แยกการจองเป็นกลุ่มตามเรื่องที่ต้องทำวันนี้ */
export function sortToday(
  bookings: BookingView[],
  today: string,
  o: { checked: ReadonlySet<string>; hasChecklist: boolean },
) {
  const of = (status: BookingView['status'], test: (b: BookingView) => boolean = () => true) =>
    bookings.filter((b) => b.status === status && test(b));
  return {
    waiting: [...of('pending_review'), ...of('pending_deposit')],
    arriving: of('confirmed', (b) => b.checkIn === today),
    tomorrow: of('confirmed', (b) => b.checkIn === addDays(today, 1)),
    staying: of('checked_in', (b) => b.checkOut > today),
    leaving: of('checked_in', (b) => b.checkOut <= today),
    overdue: of('confirmed', (b) => b.checkIn < today),
    refunds: bookings.filter(needsRefund),
    unpaid: of('checked_out', (b) => b.balance > 0),
    unchecked: o.hasChecklist
      ? of('checked_out', (b) => b.checkOut >= addDays(today, -14) && !o.checked.has(b.id))
      : [],
  };
}
