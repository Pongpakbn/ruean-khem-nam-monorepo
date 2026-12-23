'use client';

import { useParams } from 'next/navigation';
import { BookingPanel } from '../../_components/BookingPanel';
import { Page } from '../../_components/ui';

export default function BookingPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <Page>
      <BookingPanel id={id} />
    </Page>
  );
}
