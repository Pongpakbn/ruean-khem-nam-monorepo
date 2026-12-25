import { z } from 'zod';
import { dateSchema } from './schemas.ts';

/** ข้อความที่พิมพ์เองและไม่มีหน้าจอให้แก้แล้ว อาจมีชื่อเล่นหรือเรื่องของคนที่ขอลบข้อมูล */
export const TEXT_SOURCE_LABEL = {
  activity: 'บันทึกการใช้งาน',
  water: 'สภาพน้ำ',
  booking: 'การจองที่จบแล้ว',
  repair: 'งานซ่อมที่เสร็จแล้ว',
  check: 'เช็กของหลังลูกค้าออก',
  item: 'ของที่เอาออกแล้ว',
  closure: 'วันที่ปิดซึ่งผ่านไปแล้ว',
} as const;
export type TextSource = keyof typeof TEXT_SOURCE_LABEL;

/** ขึ้นแทนข้อความในประวัติที่ล้างแล้ว */
export const CLEARED_TEXT = 'ล้างข้อความแล้ว';

const NUMBER = z.string().regex(/^\d{1,9}$/);
const BOOKING = z.string().regex(/^K-[A-Z0-9]{1,12}$/);
/** วันที่ปิดไม่มีเลขรายการ ใช้วันที่ของคืนนั้น */
const ID = {
  activity: NUMBER,
  water: NUMBER,
  booking: BOOKING,
  repair: NUMBER,
  check: BOOKING,
  item: NUMBER,
  closure: dateSchema,
} satisfies Record<TextSource, z.ZodType>;

export const clearTextSchema = z
  .strictObject({
    source: z.enum(Object.keys(TEXT_SOURCE_LABEL) as [TextSource, ...TextSource[]]),
    id: z.string(),
    /** เวลาที่สร้างแถวนั้น กู้ข้อมูลแล้วเลขเดิมอาจเป็นคนละรายการ */
    stamp: z.string().regex(/^\d{1,16}$/),
  })
  .refine((o) => ID[o.source].safeParse(o.id).success, 'รายการไม่ถูกต้อง');
export type ClearText = z.infer<typeof clearTextSchema>;

export interface TextRow extends ClearText {
  at: number;
  actor: string | null;
  /** เฉพาะประวัติการแก้ */
  action: string | null;
  bookingId: string | null;
  text: string;
}
export interface TextList {
  rows: TextRow[];
  /** ยังมีมากกว่านี้ ต้องค้นให้แคบลง */
  more: boolean;
}
