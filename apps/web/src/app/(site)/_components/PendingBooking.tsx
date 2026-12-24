'use client';

import { Alert, Button } from '@pongpakbn/ui';
import type { GuestBooking } from '@rkn/shared';
import { ApiError, request } from '@rkn/shared/client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { longDate, nightsText } from '../_lib/dates';
import { forgetBooking, savedBooking } from '../_lib/saved';

const unfinished = (b: GuestBooking) =>
  b.state === 'awaiting_transfer' ||
  b.state === 'slip_rejected' ||
  (b.state === 'expired' && b.datesStillFree);

/** เผลอปิดหน้าการจองไป เปิดเว็บใหม่แล้วกลับไปแนบสลิปต่อได้ */
export function PendingBooking() {
  /** booking เป็น null คือเน็ตหลุด ยังไม่รู้ว่าเป็นของวันไหน */
  const [pending, setPending] = useState<{ token: string; booking: GuestBooking | null } | null>(
    null,
  );
  useEffect(() => {
    const saved = savedBooking();
    if (!saved) return;
    request<GuestBooking>('GET', `/bookings/${encodeURIComponent(saved)}`)
      .then((b) =>
        unfinished(b) ? setPending({ token: saved, booking: b }) : forgetBooking(saved),
      )
      .catch((error) => {
        // เน็ตหลุดชั่วคราวยังไม่รู้ว่าจบหรือยัง ให้กดกลับไปดูเองได้
        if (error instanceof ApiError && error.code === 'not_found') forgetBooking(saved);
        else setPending({ token: saved, booking: null });
      });
  }, []);
  if (!pending) return null;
  const { token, booking } = pending;
  return (
    <Alert
      tone="warning"
      title={
        booking
          ? `การจอง${longDate(booking.checkIn)} (${nightsText(booking.checkIn, booking.checkOut)}) ยังไม่ได้ส่งสลิป`
          : 'มีการจองที่ยังไม่ได้ส่งสลิป'
      }
      action={
        <Button asChild size="sm">
          <Link href={`/booking/${token}`}>กลับไปส่งสลิป</Link>
        </Button>
      }
    >
      ส่งสลิปมัดจำก่อนหมดเวลา ไม่อย่างนั้นวันจะกลับมาว่างให้คนอื่นจอง
    </Alert>
  );
}
