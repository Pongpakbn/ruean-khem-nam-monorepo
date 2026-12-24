import {
  addDays,
  DEFAULT_SETTINGS,
  todayInThailand,
  WEB_MAX_NIGHTS,
  WEB_MONTHS_AHEAD,
} from '@rkn/shared';
import type { Metadata } from 'next';
import { BookingForm } from '../_components/BookingForm';
import { NoStay, TAKEN } from '../_components/NoStay';
import { SimplePage } from '../_components/SimplePage';
import { loadCalendar, loadSite } from '../_lib/api';
import { readStay } from '../_lib/stay';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'จองที่พัก เรือนเข็มน้ำ',
  robots: { index: false, follow: false },
};

const CLOSED = { title: 'ตอนนี้จองบนเว็บไม่ได้', text: 'โทรจองกับเราได้เลย' };
const WRONG = {
  title: 'จองวันที่เลือกบนเว็บไม่ได้',
  text: `เลือกจากปฏิทินอีกครั้ง บนเว็บจองได้ตั้งแต่พรุ่งนี้ ล่วงหน้าไม่เกิน ${WEB_MONTHS_AHEAD} เดือน ครั้งละไม่เกิน ${WEB_MAX_NIGHTS} คืน เข้าพักวันนี้กรุณาโทรหาเรา`,
};

async function content(query: Record<string, string | string[] | undefined>) {
  const today = todayInThailand();
  const site = await loadSite();
  const phone = site?.phone ?? DEFAULT_SETTINGS.sitePhone;
  if (!site?.webBooking || !site.prices) return <NoStay {...CLOSED} phone={phone} />;
  const stay = readStay(query, today);
  if (!stay) return <NoStay {...WRONG} phone={phone} />;
  const calendar = await loadCalendar(stay.checkIn, addDays(stay.checkIn, stay.nights - 1));
  if (!calendar) return <NoStay {...CLOSED} phone={phone} />;
  if (calendar.unavailable.length > 0) return <NoStay {...TAKEN} phone={phone} />;
  return (
    <BookingForm
      today={today}
      checkIn={stay.checkIn}
      checkOut={addDays(stay.checkIn, stay.nights)}
      prices={site.prices}
      options={site.webBooking}
      phone={phone}
    />
  );
}

export default async function NewBookingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <SimplePage>
      <main>{await content(await searchParams)}</main>
    </SimplePage>
  );
}
