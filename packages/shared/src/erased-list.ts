import { z } from 'zod';
import { BOOKING_STATUSES } from './booking.ts';
import { clearTextSchema } from './clear-text.ts';

const id = z.number().int().min(1);
const time = z.number().int();
/** เลขลูกค้าอย่างเดียวไม่พอ กู้ข้อมูลแล้วเลขเดิมอาจถูกใช้กับคนใหม่ ต้องตรงทั้งเลขและเวลาที่สร้าง */
const row = z.strictObject({ id, createdAt: time });

/** สิ่งที่ลบไปหนึ่งครั้ง ใช้ลบซ้ำหลังกู้ไฟล์สำรองเก่า ห้ามมีชื่อ เบอร์ หรือข้อความของลูกค้า */
export const erasedEntrySchema = z.discriminatedUnion('action', [
  z.strictObject({
    key: z.uuid(),
    at: time,
    action: z.literal('erase_customer'),
    detail: z.strictObject({
      customerId: id,
      /** รายชื่อของคนที่ขอลบ */
      customers: z.array(row),
      /** รายชื่อที่การจองของเขาเคยอยู่ แต่เป็นของคนอื่นหรือไม่เหลือการจองแล้ว */
      left: z.array(row.extend({ keepName: z.boolean(), keepNote: z.boolean() })),
      /** การจองที่ลบข้อมูล และสถานะตอนลบ ไฟล์สำรองที่เก่ากว่านั้นอาจยังเป็นการจองที่ไม่จบ */
      bookings: z.array(
        z.strictObject({ id: z.string().regex(/^K-[A-Z0-9]+$/), status: z.enum(BOOKING_STATUSES) }),
      ),
    }),
  }),
  z.strictObject({
    key: z.uuid(),
    at: time,
    action: z.literal('clear_text'),
    detail: clearTextSchema,
  }),
]);
export type ErasedEntry = z.infer<typeof erasedEntrySchema>;
export type ErasedCustomer = Extract<ErasedEntry, { action: 'erase_customer' }>;

export const erasedListSchema = z.strictObject({
  version: z.literal(1),
  entries: z.array(erasedEntrySchema),
});

/** รวมหลายรายการโดยไม่ซ้ำ เก่าไปใหม่ */
export const mergeErased = (...lists: ErasedEntry[][]): ErasedEntry[] =>
  [...new Map(lists.flat().map((e) => [e.key, e])).values()].sort((a, b) => a.at - b.at);
