'use client';

import Link from 'next/link';
import { BookingForm } from '../../_components/BookingForm';
import { Waiting } from '../../_components/ui';
import { useSettings } from '../../_lib/api';

export default function NewBookingPage() {
  const settings = useSettings();
  return (
    <main className="narrow has-bar form-page">
      <Link className="back" href="/admin/calendar">
        ‹ ปฏิทิน
      </Link>
      <h1>เพิ่มการจอง</h1>
      {settings.data ? (
        <BookingForm settings={settings.data} />
      ) : (
        <Waiting error={settings.error} retry={() => void settings.refetch()} />
      )}
    </main>
  );
}
