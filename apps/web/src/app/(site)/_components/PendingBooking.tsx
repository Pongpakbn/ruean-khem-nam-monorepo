'use client';

import { Alert, Button } from '@pongpakbn/ui';
import type { GuestBooking } from '@rkn/shared';
import { ApiError, request } from '@rkn/shared/client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { forgetBooking, savedBooking } from '../_lib/saved';

const unfinished = (b: GuestBooking) =>
  b.state === 'awaiting_transfer' ||
  b.state === 'slip_rejected' ||
  (b.state === 'expired' && b.datesStillFree);

/** เผลอปิดหน้าการจองไป เปิดเว็บใหม่แล้วกลับไปแนบสลิปต่อได้ */
export function PendingBooking() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    const saved = savedBooking();
    if (!saved) return;
    request<GuestBooking>('GET', `/bookings/${encodeURIComponent(saved)}`)
      .then((b) => (unfinished(b) ? setToken(saved) : forgetBooking(saved)))
      .catch((error) => {
        // เน็ตหลุดชั่วคราวยังไม่รู้ว่าจบหรือยัง ให้กดกลับไปดูเองได้
        if (error instanceof ApiError && error.code === 'not_found') forgetBooking(saved);
        else setToken(saved);
      });
  }, []);
  if (!token) return null;
  return (
    <Alert
      tone="warning"
      title="มีการจองที่ยังไม่ได้แนบสลิป"
      action={
        <Button asChild size="sm">
          <Link href={`/booking/${token}`}>กลับไปแนบสลิป</Link>
        </Button>
      }
    >
      แนบสลิปมัดจำก่อนหมดเวลา ไม่อย่างนั้นวันจะกลับมาว่างให้คนอื่นจอง
    </Alert>
  );
}
