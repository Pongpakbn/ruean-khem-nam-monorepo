'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { BookingPanel } from '../../_components/BookingPanel';

export default function BookingPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <main className="narrow detail">
      <Link className="back" href="/admin/bookings">
        ‹ การจอง
      </Link>
      <BookingPanel id={id} heading="h1" />
    </main>
  );
}
