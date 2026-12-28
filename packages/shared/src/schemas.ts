import { z } from 'zod';
import { BOOKING_STATUSES } from './booking.ts';
import { daysBetween, isDate } from './dates.ts';
import { amountSchema, methodSchema } from './money.ts';

export const MAX_NIGHTS = 30;

export const dateSchema = z.string().refine(isDate, 'วันที่ไม่ถูกต้อง');

/** เก็บเบอร์เป็นตัวเลขล้วน +66 กลายเป็น 0 เพื่อให้ลูกค้าคนเดิมเป็นรายการเดียว */
export const phoneSchema = z
  .string()
  .transform((v) => v.replace(/[^\d+]/g, '').replace(/^\+?66(?=\d{8,9}$)/, '0'))
  .pipe(z.string().regex(/^\+?\d{9,15}$/, 'ใส่เบอร์โทรให้ครบ 9–10 หลัก'));

const stayShape = {
  checkIn: dateSchema,
  checkOut: dateSchema,
  cabin: z.boolean(),
  campGuests: z.int().min(0).max(200),
  extraBeds: z.int().min(0).max(20),
};
/** จำนวนคนที่มา ไม่มีผลกับราคา null คือยังไม่ได้ถาม */
const people = z.int().min(0).max(200).nullable();
const peopleShape = { adults: people, children: people };
/** ยอดที่ตกลงกันนอกราคาปกติ ติดลบคือลดให้ */
const adjustment = z.int().min(-1_000_000).max(1_000_000);
const contactShape = {
  guestName: z.string().trim().min(1, 'ใส่ชื่อผู้จอง').max(100),
  phone: phoneSchema,
  note: z.string().trim().max(1000),
};

type StayInput = z.infer<z.ZodObject<typeof stayShape & typeof peopleShape>>;

function checkStay(v: StayInput, ctx: z.RefinementCtx) {
  const add = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });
  const nights = daysBetween(v.checkIn, v.checkOut);
  if (nights < 1) add('checkOut', 'วันออกต้องอยู่หลังวันเข้าพัก');
  if (nights > MAX_NIGHTS) add('checkOut', `จองได้ครั้งละไม่เกิน ${MAX_NIGHTS} คืน`);
  if (!v.cabin && v.campGuests === 0) add('cabin', 'เลือกบ้านพักหรือลานกางเต็นท์ก่อน');
  if (v.adults !== null && v.adults + (v.children ?? 0) < Math.max(1, v.campGuests))
    add('adults', 'จำนวนคนที่มาน้อยกว่าคนกางเต็นท์');
  if (!v.cabin && v.extraBeds > 0) add('extraBeds', 'เตียงเสริมใช้ได้กับบ้านพักเท่านั้น');
}

export const staySchema = z.object({ ...stayShape, ...peopleShape }).superRefine(checkStay);

export const newBookingSchema = z
  .strictObject({
    ...stayShape,
    ...contactShape,
    extraBeds: stayShape.extraBeds.default(0),
    adults: people.default(null),
    children: people.default(null),
    note: contactShape.note.default(''),
    adjustment: adjustment.default(0),
    source: z.enum(['phone', 'walk_in', 'other']).default('phone'),
    /** ลูกค้าประจำหรือคนรู้จัก ยืนยันเลยโดยไม่ต้องมัดจำ */
    waiveDeposit: z.boolean().default(false),
  })
  .superRefine(checkStay);
export type NewBooking = z.infer<typeof newBookingSchema>;

const version = z.int().min(1);
const method = methodSchema.default('transfer');
/** เงินที่เก็บพร้อมกับกดเข้าพักหรือออก */
const payment = z.strictObject({ amount: amountSchema, method: methodSchema }).optional();

export const editBookingSchema = z.strictObject({
  version,
  ...z.object({ ...stayShape, ...peopleShape, ...contactShape, adjustment }).partial().shape,
});
export type EditBooking = z.infer<typeof editBookingSchema>;

export const bookingActionSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('receive_deposit'),
    version,
    /** ไม่ใส่ = รับตามยอดมัดจำ */
    amount: amountSchema.optional(),
    method,
  }),
  z.strictObject({ action: z.literal('receive_late'), version, amount: amountSchema, method }),
  z.strictObject({ action: z.literal('confirm_money'), version }),
  z.strictObject({ action: z.literal('reject_slip'), version }),
  z.strictObject({ action: z.literal('waive_deposit'), version }),
  z.strictObject({ action: z.literal('extend_hold'), version }),
  z.strictObject({ action: z.literal('check_in'), version, payment }),
  z.strictObject({ action: z.literal('check_out'), version, payment }),
  z.strictObject({
    action: z.literal('cancel'),
    version,
    /** us = น้ำหลากหรือเราปิดเอง คืนมัดจำเต็ม */
    by: z.enum(['guest', 'us']),
    reason: z.string().trim().max(500).default(''),
  }),
  z.strictObject({ action: z.literal('no_show'), version }),
  z.strictObject({ action: z.literal('restore'), version }),
  z.strictObject({
    action: z.literal('receive_payment'),
    version,
    kind: z.enum(['balance', 'damage']),
    amount: amountSchema,
    method,
  }),
  z.strictObject({ action: z.literal('pay_refund'), version, method }),
  z.strictObject({ action: z.literal('void_payment'), version, paymentId: z.int().min(1) }),
  z.strictObject({ action: z.literal('dismiss_slip'), version }),
  z.strictObject({ action: z.literal('no_transfer'), version }),
  /** amount คือยอดที่คนกดเห็น ต้องตรงกับยอดค้างตอนนั้น */
  z.strictObject({ action: z.literal('write_off'), version, amount: amountSchema }),
  z.strictObject({ action: z.literal('undo_write_off'), version }),
]);
export type BookingActionInput = z.infer<typeof bookingActionSchema>;
/** แบบที่หน้าจอส่ง ค่าเริ่มต้นไม่ต้องใส่ */
export type BookingActionRequest = z.input<typeof bookingActionSchema>;

const rangeShape = { from: dateSchema, to: dateSchema };
const validRange = (v: { from: string; to: string }) => {
  const days = daysBetween(v.from, v.to);
  return days >= 0 && days <= 366;
};
const RANGE_MESSAGE = 'ช่วงวันที่ไม่ถูกต้อง';

/** ช่วงวันที่ รวมวันแรกและวันสุดท้าย */
export const rangeSchema = z.object(rangeShape).refine(validRange, RANGE_MESSAGE);

export const closureSchema = z
  .strictObject({ ...rangeShape, reason: z.string().trim().min(1, 'ใส่เหตุผลที่ปิด').max(200) })
  .refine(validRange, RANGE_MESSAGE);

export const holidaySchema = z.strictObject({
  date: dateSchema,
  name: z.string().trim().min(1, 'ใส่ชื่อวันหยุด').max(100),
});

export const bookingFilterSchema = z.object({
  status: z.enum(BOOKING_STATUSES).optional(),
  /** ค้นจากชื่อ เบอร์ หรือเลขที่จอง */
  q: z.string().trim().max(100).optional(),
});
