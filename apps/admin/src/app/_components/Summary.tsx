'use client';

import { addDays, isWeekendNight, nightsOf, type TodayView } from '@rkn/shared';
import { Badge, Skeleton, StatCard, StatGrid } from '@rkn/ui';
import { BedDoubleIcon, CalendarIcon, DatabaseIcon, ListIcon } from '@rkn/ui/icons';
import Link from 'next/link';
import type { MouseEventHandler, ReactNode } from 'react';
import { useCalendar, useMoney } from '../_lib/api';
import { baht, describePeople, describeStay, shortMonth } from '../_lib/format';
import { monthRange, monthStart } from '../_lib/nights';
import type { Todo } from '../_lib/todos';
import { Rolling } from './Motion';
import { openHere } from './ui';

/** การ์ดตัวเลขที่กดเข้าไปดูต่อได้ */
function CardLink({
  href,
  onClick,
  children,
}: {
  href: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      // มุมเท่ากล่องข้างล่าง และบรรทัดใต้ตัวเลขเริ่มระดับเดียวกันทุกใบ
      className="wds-focus-ring flex min-w-0 flex-col rounded-container-lg [&>*]:flex-1 [&>*]:justify-start [&>*]:rounded-container-lg [&>*]:shadow-raised [&>*]:hover:border-border-strong sm:[&>*]:p-inset-lg"
    >
      {children}
    </Link>
  );
}

function Tonight({ t, open }: { t: TodayView; open: (bookingId: string) => void }) {
  const guests = [...t.staying, ...t.arriving];
  const first = guests[0];
  if (!first)
    return (
      <CardLink href="/calendar">
        <StatCard icon={<BedDoubleIcon />} label="คืนนี้" value="ว่าง" hint="กดเพื่อดูปฏิทิน" />
      </CardLink>
    );
  return (
    <CardLink href={`/bookings/${first.id}`} onClick={openHere(() => open(first.id))}>
      <StatCard
        icon={<BedDoubleIcon />}
        label="คืนนี้มีแขกพัก"
        value={guests.map((b) => b.guestName).join(', ')}
        hint={[
          describeStay(first),
          describePeople(first),
          first.balance > 0 && `เก็บอีก ${baht(first.balance)}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      />
    </CardLink>
  );
}

function Pending({ todos }: { todos: Todo[] }) {
  const byTag = new Map<string, number>();
  for (const d of todos) byTag.set(d.tag, (byTag.get(d.tag) ?? 0) + 1);
  return (
    <CardLink href="#todos">
      <StatCard
        icon={<ListIcon />}
        label="รอคุณจัดการ"
        value={<Rolling text={`${todos.length} เรื่อง`} />}
        hint={
          todos.length > 0 ? [...byTag].map(([tag, n]) => `${tag} ${n}`).join(' · ') : 'ไม่มีเรื่องค้าง'
        }
      />
    </CardLink>
  );
}

function Occupancy({ t, today }: { t: TodayView; today: string }) {
  const { from, to } = monthRange(monthStart(today));
  const taken = useCalendar(from, to).data?.nights;
  const { nightsBooked, nightsInMonth } = t.month;
  const percent = Math.round((nightsBooked / nightsInMonth) * 100);
  const used = new Set(taken?.map((n) => n.night));
  // คืนที่ผ่านไปแล้วขายไม่ได้ นับตั้งแต่คืนนี้
  const closed = taken?.filter((n) => !n.bookingId && n.night >= today).length ?? 0;
  const ahead = nightsOf(today, addDays(to, 1));
  const left = ahead.filter((night) => !used.has(night)).length;
  const weekends = ahead.filter(isWeekendNight);
  const weekendLeft = weekends.filter((night) => !used.has(night)).length;
  return (
    <CardLink href="/calendar">
      <StatCard
        icon={<CalendarIcon />}
        label={`ยอดจอง ${shortMonth(from)}`}
        // จอมือถือป้ายตกบรรทัด ตัวเลขจะไม่ตรงกับการ์ดข้าง ๆ
        badge={<Badge className="max-sm:hidden">{percent}%</Badge>}
        value={<Rolling text={`${nightsBooked} จาก ${nightsInMonth} คืน`} />}
        hint={
          taken && (
            <>
              ว่างอีก {left} คืน
              {closed > 0 && ` · ปิด ${closed} คืน`}
              {/* ปลายเดือนไม่มีศุกร์เสาร์เหลือ ไม่ได้แปลว่าเต็ม จึงไม่ขึ้น */}
              {weekends.length > 0 && (
                <>
                  {/* ตัดบรรทัดทั้งวลี ไม่ให้ตัวเลขหลุดไปอยู่บรรทัดใหม่ตัวเดียว */}{' '}
                  <span className="whitespace-nowrap">
                    {weekendLeft > 0 ? `· ศุกร์เสาร์ยังว่าง ${weekendLeft}` : '· ศุกร์เสาร์เต็มแล้ว'}
                  </span>
                </>
              )}
            </>
          )
        }
      />
    </CardLink>
  );
}

function Balance({ t, today }: { t: TodayView; today: string }) {
  const previous = useMoney(today.slice(0, 7)).data?.months.at(-2);
  const before = previous ? previous.income - previous.expense : 0;
  const change = before > 0 ? Math.round(((t.month.profit - before) / before) * 100) : null;
  return (
    <CardLink href="/money">
      <StatCard
        icon={<DatabaseIcon />}
        label={`คงเหลือ ${shortMonth(monthStart(today))}`}
        badge={
          change !== null && (
            <Badge tone={change < 0 ? 'danger' : 'success'}>
              {change < 0 ? '▼' : '▲'} {Math.abs(change)}%
            </Badge>
          )
        }
        value={<Rolling text={baht(t.month.profit)} />}
        hint={`เข้า ${baht(t.month.income)} · ออก ${baht(t.month.expense)}`}
      />
    </CardLink>
  );
}

/** สี่คำตอบที่เปิดแดชบอร์ดมาดู: คืนนี้ใครพัก มีอะไรค้าง จองได้แค่ไหน เหลือเงินเท่าไร */
export function Summary({
  t,
  today,
  todos,
  open,
}: {
  t: TodayView | undefined;
  today: string;
  todos: Todo[];
  open: (bookingId: string) => void;
}) {
  if (!t) return <Skeleton lines={3} />;
  return (
    <StatGrid aria-label="ภาพรวม" columns={4}>
      <Tonight t={t} open={open} />
      <Pending todos={todos} />
      <Occupancy t={t} today={today} />
      <Balance t={t} today={today} />
    </StatGrid>
  );
}
