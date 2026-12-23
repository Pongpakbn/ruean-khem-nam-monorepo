'use client';

import { PageHeader } from '@pongpakbn/ui';
import { BookingForm } from '../../_components/BookingForm';
import { Page, RouterLink, Waiting } from '../../_components/ui';
import { useSettings } from '../../_lib/api';

export default function NewBookingPage() {
  const settings = useSettings();
  return (
    <Page>
      <PageHeader
        className="mb-0"
        back={{ href: '/admin/bookings', label: 'การจอง', as: RouterLink }}
        title="เพิ่มการจอง"
      />
      {settings.data ? (
        <BookingForm settings={settings.data} />
      ) : (
        <Waiting error={settings.error} retry={() => void settings.refetch()} />
      )}
    </Page>
  );
}
