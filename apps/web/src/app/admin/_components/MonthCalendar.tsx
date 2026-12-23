'use client';

import { addDays } from '@rkn/shared';
import { useState } from 'react';
import { useCalendar } from '../_lib/api';
import { monthRange, monthStart } from '../_lib/nights';
import { MonthCard } from './Month';

/** ปฏิทินในแดชบอร์ด กดชื่อเพื่อเปิดการจอง กดคืนว่างเพื่อเพิ่มการจอง */
export function MonthCalendar({ today }: { today: string }) {
  const [month, setMonth] = useState(monthStart(today));
  const { from, to } = monthRange(month);
  const calendar = useCalendar(from, to);
  return (
    <MonthCard
      month={month}
      onMonth={setMonth}
      today={today}
      calendar={calendar}
      press={(night, t) => {
        if (t?.bookingId) return `/admin/bookings/${t.bookingId}`;
        if (night < today) return null;
        return t
          ? `/admin/calendar?month=${month.slice(0, 7)}`
          : `/admin/bookings/new?in=${night}&out=${addDays(night, 1)}`;
      }}
    />
  );
}
