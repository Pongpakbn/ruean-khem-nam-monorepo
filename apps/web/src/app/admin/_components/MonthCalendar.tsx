'use client';

import { ChevronLeftIcon, ChevronRightIcon } from '@pongpakbn/icons';
import { Alert, Button, cn, IconButton, SectionCard } from '@pongpakbn/ui';
import { addDays, addMonths, type CalendarNight, nightsOf, STATUS_LABEL } from '@rkn/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useCalendar } from '../_lib/api';
import { longDate, monthName } from '../_lib/format';
import { monthRange, monthStart } from './MonthGrid';

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

const WAITING =
  'border border-feedback-warning-border bg-feedback-warning-background text-feedback-warning-foreground';
const BOOKED = 'bg-action-primary-subtle-hover text-text-primary';
const DONE = 'border border-border-default bg-background-subtle text-text-secondary';
const CLOSED = 'border border-dashed border-border-strong text-text-secondary';
const BAND: Partial<Record<NonNullable<CalendarNight['status']>, string>> = {
  pending_deposit: WAITING,
  pending_review: WAITING,
  confirmed: BOOKED,
  checked_in: 'bg-action-primary-default text-action-primary-foreground',
};
const LEGEND = [
  ['รอมัดจำ', WAITING],
  ['จองแล้ว', BOOKED],
  ['เข้าพัก', BAND.checked_in],
  ['ออกแล้ว', DONE],
  ['ปิด', CLOSED],
] as const;

const same = (a: CalendarNight, b: CalendarNight) =>
  a.bookingId === b.bookingId && a.closedReason === b.closedReason;

/** ทั้งเดือนในหน้าแดชบอร์ด กดชื่อเพื่อเปิดการจอง กดคืนว่างเพื่อเพิ่มการจอง */
export function MonthCalendar({ today }: { today: string }) {
  const [month, setMonth] = useState(monthStart(today));
  const { from, to } = monthRange(month);
  const calendar = useCalendar(from, to);
  const taken = new Map(calendar.data?.nights.map((n) => [n.night, n]));
  const holidays = new Map(calendar.data?.holidays.map((h) => [h.date, h.name]));
  const blanks = new Date(`${month}T00:00:00Z`).getUTCDay();
  const nights = nightsOf(from, addDays(to, 1));
  const place = (i: number) => ({
    gridRow: Math.floor((blanks + i) / 7) + 1,
    gridColumnStart: ((blanks + i) % 7) + 1,
  });
  // คืนติดกันของกลุ่มเดียวกันเป็นแถบเดียว ขึ้นสัปดาห์ใหม่แล้วเริ่มแถบใหม่
  const bands: { first: number; length: number; night: CalendarNight }[] = [];
  nights.forEach((date, i) => {
    const night = taken.get(date);
    if (!night) return;
    const last = bands.at(-1);
    if (last && last.first + last.length === i && (blanks + i) % 7 > 0 && same(last.night, night))
      last.length++;
    else bands.push({ first: i, length: 1, night });
  });

  const linkTo = (night: string, t?: CalendarNight) => {
    if (t?.bookingId) return `/admin/bookings/${t.bookingId}`;
    if (night < today) return null;
    return t
      ? `/admin/calendar?month=${month.slice(0, 7)}`
      : `/admin/bookings/new?in=${night}&out=${addDays(night, 1)}`;
  };

  return (
    <SectionCard
      title={<span aria-live="polite">{monthName(month)}</span>}
      action={
        <div className="flex items-center gap-inline-xs">
          {month !== monthStart(today) && (
            <Button variant="ghost" size="sm" onClick={() => setMonth(monthStart(today))}>
              เดือนนี้
            </Button>
          )}
          <IconButton
            size="sm"
            label="เดือนก่อน"
            icon={<ChevronLeftIcon />}
            onClick={() => setMonth(addMonths(month, -1))}
          />
          <IconButton
            size="sm"
            label="เดือนถัดไป"
            icon={<ChevronRightIcon />}
            onClick={() => setMonth(addMonths(month, 1))}
          />
        </div>
      }
    >
      {calendar.isError && (
        <Alert
          tone="danger"
          role="alert"
          title="โหลดปฏิทินไม่ได้"
          action={
            <Button variant="secondary" size="sm" onClick={() => void calendar.refetch()}>
              ลองใหม่
            </Button>
          }
        >
          {calendar.error.message}
        </Alert>
      )}
      <div>
        <div aria-hidden="true" className="grid grid-cols-7 text-label-sm text-text-secondary">
          {WEEKDAYS.map((d) => (
            <span key={d} className="px-inset-xs pb-inset-xs">
              <span className="block w-icon-lg text-center">{d}</span>
            </span>
          ))}
        </div>
        <ul
          aria-label={`ปฏิทิน ${monthName(month)}`}
          aria-busy={calendar.isPlaceholderData || calendar.isPending}
          className="grid grid-cols-7"
        >
          {WEEKDAYS.slice(0, blanks).map((d, i) => (
            <li
              key={d}
              aria-hidden="true"
              style={{ gridRow: 1, gridColumnStart: i + 1 }}
              className="border-t border-border-subtle"
            />
          ))}
          {nights.map((night, i) => {
            const t = taken.get(night);
            const holiday = holidays.get(night);
            const text = t?.bookingId ? t.guestName : t?.closedReason;
            const href = linkTo(night, t);
            const past = night < today;
            const cell = cn(
              'block aspect-[3/4] border-t border-border-subtle py-inset-xs sm:aspect-[4/3]',
              href &&
                'wds-focus-ring transition-colors duration-fast hover:bg-interactive-hover active:bg-interactive-pressed',
            );
            const body = (
              <span className="flex min-w-0 items-center gap-inline-xs px-inset-xs text-caption text-text-secondary">
                <span
                  className={cn(
                    'flex size-icon-lg shrink-0 items-center justify-center rounded-pill text-label-md tabular-nums',
                    past ? 'text-text-muted' : 'text-text-primary',
                    night === today && 'bg-action-primary-default text-action-primary-foreground',
                  )}
                >
                  {Number(night.slice(8))}
                </span>
                <span className="hidden truncate sm:block">{holiday}</span>
              </span>
            );
            const label = [
              longDate(night),
              holiday,
              t ? (t.status ? `${STATUS_LABEL[t.status]} ${text}` : `ปิด ${text}`) : 'ว่าง',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <li key={night} style={place(i)}>
                {href ? (
                  <Link href={href} aria-label={label} className={cell}>
                    {body}
                  </Link>
                ) : (
                  <div className={cell}>{body}</div>
                )}
              </li>
            );
          })}
          {bands.map(({ first, length, night }) => (
            <li
              key={night.night}
              aria-hidden="true"
              style={{ ...place(first), gridColumnEnd: `span ${length}` }}
              className={cn(
                'pointer-events-none mx-inset-xs mt-inset-xl flex h-icon-lg items-center self-start rounded-control-sm px-inset-xs text-label-sm',
                night.status ? (BAND[night.status] ?? DONE) : CLOSED,
              )}
            >
              <span className="truncate">{night.guestName ?? night.closedReason}</span>
            </li>
          ))}
        </ul>
      </div>
      <ul
        aria-label="ความหมายของสี"
        className="flex flex-wrap gap-x-inline-lg gap-y-stack-xs text-body-sm text-text-secondary"
      >
        {LEGEND.map(([text, look]) => (
          <li key={text} className="flex items-center gap-inline-xs">
            <span aria-hidden="true" className={cn('size-icon-sm rounded-control-sm', look)} />
            {text}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
