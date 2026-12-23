import { z } from 'zod';
import type { BookingView } from './api.ts';
import type { BookingStatus } from './booking.ts';
import { phoneSchema } from './schemas.ts';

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
