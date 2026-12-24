import type { PublicCalendar, PublicSite } from '@rkn/shared';
import type { ReactNode } from 'react';
import { Availability } from './Availability';

/** ปฏิทินวันว่างคู่กับช่องทางติดต่อ เปิดรับจองบนเว็บอยู่จะแตะคืนว่างเพื่อไปจองได้ */
export function Booking({
  today,
  calendar,
  prices,
  options,
  children,
}: {
  today: string;
  calendar: PublicCalendar | null;
  prices: PublicSite['prices'] | null;
  options: PublicSite['webBooking'];
  /** ช่องทางติดต่อ */
  children: ReactNode;
}) {
  return (
    <div
      className="grid scroll-mt-inset-md items-start gap-stack-lg lg:grid-cols-[2fr_1fr]"
      id="dates"
    >
      {/* ช่องทางติดต่อยาวกว่าปฏิทิน ให้ปฏิทินอยู่ในจอตอนเลื่อนอ่าน */}
      <div className="lg:sticky lg:top-below-nav">
        <Availability
          today={today}
          initial={calendar}
          prices={options && prices ? prices : undefined}
        />
      </div>
      <div className="grid content-start gap-stack-lg">{children}</div>
    </div>
  );
}
