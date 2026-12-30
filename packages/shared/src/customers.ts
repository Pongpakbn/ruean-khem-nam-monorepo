import { z } from 'zod';
import type { BookingView } from './api.ts';
import {
  type BookingStatus,
  canEdit,
  hasLateSlip,
  isMoneyUnchecked,
  STATUS_LABEL,
} from './booking.ts';
import { phoneSchema } from './schemas.ts';
import { baht } from './text.ts';
import { needsRefund } from './today.ts';

export const HEARD_LABEL = {
  facebook: 'Facebook',
  tiktok: 'TikTok',
  google: 'Google',
  friend: 'เพื่อนบอก',
  passing: 'ขับผ่าน',
  other: 'อื่น ๆ',
} as const;
export type HeardFrom = keyof typeof HEARD_LABEL;
export const HEARD_FROM = Object.keys(HEARD_LABEL) as [HeardFrom, ...HeardFrom[]];

export const customerEditSchema = z.strictObject({
  name: z.string().trim().min(1, 'ใส่ชื่อลูกค้า').max(100),
  phone: phoneSchema,
  note: z.string().trim().max(1000),
  heardFrom: z.enum(HEARD_FROM).nullable(),
});
export type CustomerEdit = z.infer<typeof customerEditSchema>;

/** ขึ้นแทนชื่อของลูกค้าที่ลบข้อมูลแล้ว */
export const ERASED_NAME = 'ลบข้อมูลแล้ว';

/** ลบแล้วกู้ไม่ได้ ต้องพิมพ์เบอร์ของลูกค้าคนนั้นยืนยัน กันลบผิดคน */
export const eraseCustomerSchema = z.strictObject({
  phone: phoneSchema,
  /** รายชื่อเดิมทุกคนที่ระบบถาม ว่าเป็นคนเดียวกันหรือคนละคน ระบบไม่เลือกให้ */
  others: z
    .array(
      z.discriminatedUnion('same', [
        z.strictObject({ id: z.number().int().min(1), same: z.literal(true) }),
        z.strictObject({
          id: z.number().int().min(1),
          same: z.literal(false),
          /** ชื่อและโน้ตของคนใหม่ที่จะเก็บไว้ในรายชื่อนั้น */
          name: customerEditSchema.shape.name,
          note: customerEditSchema.shape.note,
        }),
      ]),
    )
    .default([]),
});
export type EraseCustomer = z.input<typeof eraseCustomerSchema>;

/** รายชื่อที่การจองของลูกค้าคนนี้เคยอยู่ก่อนเปลี่ยนเบอร์ และตอนนี้ยังมีการจองอื่นใช้อยู่ */
export interface OldCustomer {
  id: number;
  name: string;
  phone: string;
  note: string;
  bookings: Pick<BookingView, 'id' | 'guestName' | 'checkIn' | 'status'>[];
  /** ถ้าเป็นคนเดียวกัน ต้องจัดการเรื่องเหล่านี้ก่อนจึงลบได้ */
  blocked: string[];
  /** ถ้าเป็นคนละคน ชื่อและโน้ตที่น่าจะเป็นของคนใหม่ ให้เจ้าของแก้ได้ก่อนลบ */
  suggested: { name: string; note: string };
}

/** เรื่องที่ยังต้องใช้ชื่อหรือเบอร์ติดต่อลูกค้า รวมเงินที่ค้างกันอยู่ ต้องจัดการให้จบก่อนลบข้อมูล ไม่มีคืน null */
export function eraseBlocker(
  b: Parameters<typeof needsRefund>[0] & Pick<BookingView, 'slipAt'>,
): string | null {
  if (canEdit(b.status)) return `สถานะ "${STATUS_LABEL[b.status]}" ยังไม่จบ`;
  if (hasLateSlip(b)) return 'มีสลิปที่ยังไม่ได้ตรวจ';
  if (isMoneyUnchecked(b)) return 'ยังไม่ได้เช็กเงินเข้า';
  if (needsRefund(b)) return 'ยังไม่ได้คืนเงิน';
  // ยกเลิก ไม่มา หรือหมดเวลา ไม่ได้พักจึงไม่มีค่าที่พักให้ตามเก็บ
  if (b.status === 'checked_out' && b.balance > 0) return `ยังจ่ายไม่ครบ ค้าง ${baht(b.balance)}`;
  return null;
}

export interface CustomerStats {
  visits: number;
  upcoming: number;
  noShows: number;
  cancels: number;
  /** เงินที่จ่ายเราจริง หักยอดที่คืนไปแล้ว */
  spent: number;
  lastVisit: string | null;
}
export interface Customer extends CustomerEdit, CustomerStats {
  id: number;
}
export type CustomerDetail = Customer & { bookings: BookingView[] };

export function customerStats(
  bookings: {
    status: BookingStatus;
    cancelledBy: 'guest' | 'us' | null;
    paid: number;
    checkIn: string;
  }[],
): CustomerStats {
  const count = (...s: BookingStatus[]) => bookings.filter((b) => s.includes(b.status)).length;
  const visited = bookings.filter((b) => ['checked_in', 'checked_out'].includes(b.status));
  return {
    visits: visited.length,
    upcoming: count('pending_deposit', 'pending_review', 'confirmed'),
    noShows: count('no_show'),
    cancels: bookings.filter((b) => b.status === 'cancelled' && b.cancelledBy === 'guest').length,
    spent: bookings.reduce((a, b) => a + b.paid, 0),
    lastVisit: visited.reduce<string | null>(
      (last, b) => (last === null || b.checkIn > last ? b.checkIn : last),
      null,
    ),
  };
}
