'use client';

import { EmptyState, PageHeader } from '@pongpakbn/ui';
import type { BookingDetail } from '@rkn/shared';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { BookingForm } from '../../../_components/BookingForm';
import { Page, RouterLink, Waiting } from '../../../_components/ui';
import { useBooking, useSettings } from '../../../_lib/api';

export default function EditBookingPage() {
  const { id } = useParams<{ id: string }>();
  const settings = useSettings();
  const booking = useBooking(id);
  // จำรุ่นที่เริ่มแก้ไว้ ถ้ามีคนอื่นแก้ระหว่างนี้ api จะเตือนแทนที่จะเขียนทับ
  const [start, setStart] = useState<BookingDetail | null>(null);
  if (!start && booking.data && !booking.isPlaceholderData) setStart(booking.data);
  return (
    <Page>
      <PageHeader
        className="mb-0"
        back={{ href: `/admin/bookings/${id}`, label: 'กลับ', as: RouterLink }}
        title="แก้การจอง"
        description={start?.guestName}
      />
      {!settings.data || !start ? (
        <Waiting
          error={settings.error ?? booking.error}
          retry={() => {
            void settings.refetch();
            void booking.refetch();
          }}
        />
      ) : start.editable ? (
        <BookingForm settings={settings.data} booking={start} />
      ) : (
        <EmptyState title="รายการนี้จบแล้ว แก้ไม่ได้" />
      )}
    </Page>
  );
}
