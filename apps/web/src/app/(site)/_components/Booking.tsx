'use client';

import type { NightRange, PublicCalendar, PublicSite } from '@rkn/shared';
import { type ReactNode, useState } from 'react';
import { Availability } from './Availability';
import { BookingForm } from './BookingForm';

/** ปฏิทินวันว่างคู่กับฟอร์มจอง ปิดรับจองบนเว็บอยู่จะเหลือแค่ปฏิทินกับช่องทางติดต่อ */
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
  const [range, setRange] = useState<NightRange | null>(null);
  const [round, setRound] = useState(0);
  const open = options && prices;
  return (
    <div
      className="grid scroll-mt-inset-md items-start gap-stack-lg lg:grid-cols-[2fr_1fr]"
      id="dates"
    >
      {/* ฟอร์มยาวกว่าปฏิทินมาก ให้เห็นวันที่เลือกไว้ตลอดตอนกรอก */}
      <div className="lg:sticky lg:top-below-nav">
        <Availability
          today={today}
          initial={calendar}
          round={round}
          picking={open ? { range, onRange: setRange } : undefined}
        />
      </div>
      <div className="grid content-start gap-stack-lg">
        {open && (
          <BookingForm
            today={today}
            range={range}
            prices={prices}
            options={options}
            onTaken={() => {
              setRange(null);
              setRound((n) => n + 1);
            }}
          />
        )}
        {children}
      </div>
    </div>
  );
}
