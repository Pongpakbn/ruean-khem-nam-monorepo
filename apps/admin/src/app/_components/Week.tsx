'use client';

import { CalendarIcon, PlusIcon } from '@pongpakbn/icons';
import { Alert, Badge, Skeleton } from '@pongpakbn/ui';
import { addDays, type CalendarNight, nightsOf } from '@rkn/shared';
import Link from 'next/link';
import { useCalendar } from '../_lib/api';
import { shortDate } from '../_lib/format';
import { Panel, ruled, StatusBadge, TextLink } from './ui';

const DAYS = 7;

const ROW =
  'wds-focus-ring flex min-h-control-lg w-full items-center gap-inline-md px-inset-lg py-inset-sm text-start transition-colors duration-fast hover:bg-interactive-hover';

/** กลางแถวบอกว่าใครพัก ท้ายแถวบอกสถานะ หรือชวนให้เพิ่มการจองถ้าว่าง */
function NightState({ night: n, holiday }: { night: CalendarNight | undefined; holiday?: string }) {
  const extra = holiday && <span className="text-caption text-text-secondary"> · {holiday}</span>;
  if (!n)
    return (
      <>
        <span className="min-w-0 flex-1 truncate text-body-md text-text-secondary">ว่าง{extra}</span>
        <span className="inline-flex items-center gap-inline-xs text-label-md text-text-link">
          <PlusIcon size="sm" />
          เพิ่มการจอง
        </span>
      </>
    );
  return (
    <>
      <span className="min-w-0 flex-1 truncate text-label-md">
        {n.status ? n.guestName : n.closedReason || 'ปิดรับจอง'}
        {extra}
      </span>
      {n.status ? <StatusBadge status={n.status} /> : <Badge>ปิดรับจอง</Badge>}
    </>
  );
}

/** 7 คืนข้างหน้า บอกว่าคืนไหนว่าง ดูทั้งเดือนไปที่ปฏิทิน */
export function WeekList({
  today,
  open,
  add,
}: {
  today: string;
  open: (bookingId: string) => void;
  add: (night: string) => void;
}) {
  const nights = nightsOf(today, addDays(today, DAYS));
  const calendar = useCalendar(today, addDays(today, DAYS - 1));
  const taken = new Map(calendar.data?.nights.map((n) => [n.night, n]));
  const holidays = new Map(calendar.data?.holidays.map((h) => [h.date, h.name]));
  return (
    <Panel
      flush
      title="7 คืนข้างหน้า"
      icon={<CalendarIcon />}
      action={<TextLink href="/calendar">ดูทั้งเดือนในปฏิทิน</TextLink>}
    >
      {calendar.isError ? (
        <div className="p-inset-lg">
          <Alert tone="danger" role="alert" title="โหลดปฏิทินไม่ได้">
            {calendar.error.message}
          </Alert>
        </div>
      ) : !calendar.data ? (
        <div className="p-inset-lg">
          <Skeleton lines={4} />
        </div>
      ) : (
        <ul className={ruled}>
          {nights.map((night) => {
            const n = taken.get(night);
            const id = n?.bookingId;
            const content = (
              <>
                <span className="w-32 shrink-0 text-label-md">
                  {night === today ? 'วันนี้' : shortDate(night)}
                </span>
                <NightState night={n} holiday={holidays.get(night)} />
              </>
            );
            return (
              <li key={night}>
                {n && !id ? (
                  <Link href={`/calendar?month=${night.slice(0, 7)}`} className={ROW}>
                    {content}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => (id ? open(id) : add(night))}
                    className={ROW}
                  >
                    {content}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
