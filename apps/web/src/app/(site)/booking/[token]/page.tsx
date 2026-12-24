import { DEFAULT_SETTINGS } from '@rkn/shared';
import type { Metadata } from 'next';
import { SimplePage } from '../../_components/SimplePage';
import { loadBooking, loadSite } from '../../_lib/api';
import { BookingStatus } from './BookingStatus';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'การจองของคุณ เรือนเข็มน้ำ',
  // ใครมีลิงก์ก็เปิดดูได้ จึงห้าม Google เก็บและไม่บอกลิงก์กับเว็บอื่น
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function BookingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [site, booking] = await Promise.all([loadSite(), loadBooking(token)]);
  return (
    <SimplePage>
      <main>
        <BookingStatus
          token={token}
          initial={booking}
          phone={site?.phone ?? DEFAULT_SETTINGS.sitePhone}
        />
      </main>
    </SimplePage>
  );
}
