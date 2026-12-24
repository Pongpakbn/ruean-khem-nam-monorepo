import type { GuestBooking, PublicCalendar, PublicSite } from '@rkn/shared';
import { cache } from 'react';

/** เรียก API จากฝั่งเซิร์ฟเวอร์ ต่อไม่ได้คืน null หน้าเว็บต้องเปิดได้เสมอ */
async function read<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${process.env.API_URL || 'http://127.0.0.1:4000'}/api${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch (error) {
    console.error('หน้าเว็บลูกค้าอ่านข้อมูลไม่ได้', error);
    return null;
  }
}

/** ทั้งหน้าและ metadata ใช้ข้อมูลเดียวกัน เรียกครั้งเดียว */
export const loadSite = cache(() => read<PublicSite>('/site'));
export const loadCalendar = (from: string, to: string) =>
  read<PublicCalendar>(`/calendar?from=${from}&to=${to}`);
export const loadBooking = (token: string) =>
  read<GuestBooking>(`/bookings/${encodeURIComponent(token)}`);
