'use client';

import { BedDoubleIcon, CheckCircleIcon, PlusIcon } from '@pongpakbn/icons';
import {
  Alert,
  Badge,
  Button,
  Card,
  Chart,
  EmptyState,
  ErrorState,
  List,
  ListItem,
  PageHeader,
  SectionCard,
  SectionCardLink,
  Skeleton,
  StatCard,
  StatGrid,
} from '@pongpakbn/ui';
import { type BookingView, daysBetween, type TodayView, todayInThailand } from '@rkn/shared';
import Link from 'next/link';
import { useState } from 'react';
import { MonthCalendar } from './_components/MonthCalendar';
import { RouterLink } from './_components/Shell';
import { WaterCard } from './_components/WaterCard';
import { useBookings, useMoney, useToday } from './_lib/api';
import { baht, describeStay, longDate, shortDate, shortMonth, useNow } from './_lib/format';
import { moneyDue, todosOf } from './_lib/todos';

const names = (list: BookingView[]) => list.map((b) => b.guestName).join(', ');

/** คำตอบสั้น ๆ ว่าคืนนี้มีใครพัก */
function tonight({ staying, arriving }: TodayView): string {
  if (staying.length > 0) return `คืนนี้ ${names(staying)} พักอยู่`;
  if (arriving.length > 0) return `คืนนี้ ${names(arriving)} จะเข้าพัก`;
  return 'คืนนี้ว่าง';
}

function Stats({ t }: { t: TodayView | undefined }) {
  const due = t && moneyDue(t);
  const cards: { href: string; label: string; value: string; hint: string }[] = [
    {
      href: '/admin/calendar',
      label: 'คืนที่มีคนจอง',
      value: t ? `${t.month.nightsBooked} คืน` : '',
      hint: t ? `จาก ${t.month.nightsInMonth} คืนในเดือนนี้` : '',
    },
    {
      href: '/admin/money',
      label: 'รับเดือนนี้',
      value: t ? baht(t.month.income) : '',
      hint: 'เงินที่เข้ามาจริง',
    },
    {
      href: '/admin/money',
      label: 'เหลือเดือนนี้',
      value: t ? baht(t.month.profit) : '',
      hint: t ? `จ่ายไป ${baht(t.month.expense)}` : '',
    },
    {
      href: '/admin/bookings',
      label: 'ต้องเก็บตอนนี้',
      value: due ? baht(due.collect) : '',
      hint: due
        ? due.refund > 0
          ? `และต้องคืนลูกค้า ${baht(due.refund)}`
          : due.deposits > 0
            ? `เป็นมัดจำ ${baht(due.deposits)}`
            : 'ไม่มีเงินที่ต้องคืน'
        : '',
    },
  ];
  return (
    <StatGrid columns={4} aria-label="สรุปเดือนนี้">
      {cards.map(({ href, ...card }) => (
        <Link
          key={card.label}
          href={href}
          className="wds-focus-ring rounded-container-md transition-shadow duration-fast hover:shadow-raised"
        >
          <StatCard {...card} loading={!t} className="h-full" />
        </Link>
      ))}
    </StatGrid>
  );
}

/** รายการยาวดันอย่างอื่นตกจอ จึงแสดงเท่านี้ก่อน */
const TODO_LIMIT = 5;

function Todos({ t, now }: { t: TodayView | undefined; now: number }) {
  const [all, setAll] = useState(false);
  const todos = t && todosOf(t, now);
  return (
    <SectionCard title={todos?.length ? `ต้องทำ ${todos.length} เรื่อง` : 'ต้องทำ'}>
      {!todos ? (
        <Skeleton lines={5} />
      ) : todos.length > 0 ? (
        <>
          <List className="-mx-inline-md">
            {(all ? todos : todos.slice(0, TODO_LIMIT)).map((d) => (
              <ListItem
                key={d.key}
                href={d.href}
                linkAs={RouterLink}
                title={d.title}
                description={d.detail}
                meta={d.money && <Badge tone="warning">{d.money}</Badge>}
                chevron={false}
              />
            ))}
          </List>
          {todos.length > TODO_LIMIT && (
            <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? 'ย่อรายการ' : `ดูอีก ${todos.length - TODO_LIMIT} เรื่อง`}
            </Button>
          )}
        </>
      ) : (
        <EmptyState size="sm" variant="cleared" icon={<CheckCircleIcon />} title="ไม่มีเรื่องค้าง" />
      )}
    </SectionCard>
  );
}

function Guests({ t, today }: { t: TodayView | undefined; today: string }) {
  const upcoming = useBookings('upcoming');
  const now = t
    ? [
        ...t.leaving.map((b) => [b, 'ออกวันนี้'] as const),
        ...t.staying.map((b) => [b, 'พักอยู่'] as const),
        ...t.arriving.map((b) => [b, 'เข้าวันนี้'] as const),
      ]
    : [];
  const next = (upcoming.data ?? [])
    .filter((b) => b.status === 'confirmed' && b.checkIn > today)
    .slice(0, 4)
    .map((b) => {
      const days = daysBetween(today, b.checkIn);
      return [b, days === 1 ? 'พรุ่งนี้' : `อีก ${days} วัน`] as const;
    });
  const rows = [...now, ...next];
  return (
    <SectionCard
      title="คนเข้าพัก"
      action={
        <SectionCardLink href="/admin/bookings" as={RouterLink}>
          ทั้งหมด
        </SectionCardLink>
      }
    >
      {!t || upcoming.isPending ? (
        <Skeleton lines={5} />
      ) : upcoming.isError && !upcoming.data ? (
        <ErrorState
          size="sm"
          title="โหลดรายการไม่ได้"
          description={upcoming.error.message}
          onRetry={() => void upcoming.refetch()}
        />
      ) : rows.length > 0 ? (
        <List className="-mx-inline-md">
          {rows.map(([b, when], i) => (
            <ListItem
              key={b.id}
              href={`/admin/bookings/${b.id}`}
              linkAs={RouterLink}
              title={b.guestName}
              description={`${shortDate(b.checkIn)} ถึง ${shortDate(b.checkOut)}, ${describeStay(b)}`}
              meta={i < now.length ? <Badge emphasis="solid">{when}</Badge> : when}
              chevron={false}
            />
          ))}
        </List>
      ) : (
        <EmptyState
          size="sm"
          icon={<BedDoubleIcon />}
          title="ยังไม่มีกลุ่มที่จองไว้"
          description="กดคืนว่างในปฏิทินเพื่อเพิ่มการจอง"
        />
      )}
    </SectionCard>
  );
}

function MoneyChart({ today }: { today: string }) {
  const money = useMoney(today.slice(0, 7));
  const months = money.data?.months;
  const left = months?.reduce((total, m) => total + m.income - m.expense, 0) ?? 0;
  return (
    <Card variant="outlined">
      {months ? (
        <Chart
          type="bar"
          title={left >= 0 ? `12 เดือนที่ผ่านมาเหลือ ${baht(left)}` : `12 เดือนที่ผ่านมาขาด ${baht(-left)}`}
          description="เงินรับและจ่ายจริงในแต่ละเดือน (บาท)"
          data={months.map((m) => ({
            month: shortMonth(`${m.month}-01`),
            income: m.income,
            expense: m.expense,
          }))}
          xKey="month"
          xLabel="เดือน"
          series={[
            { key: 'income', label: 'รับ' },
            { key: 'expense', label: 'จ่าย' },
          ]}
          formatValue={(n) => n.toLocaleString('th-TH')}
        />
      ) : money.isError ? (
        <ErrorState
          size="sm"
          title="โหลดกราฟไม่ได้"
          description={money.error.message}
          onRetry={() => void money.refetch()}
        />
      ) : (
        <Skeleton shape="rect" className="aspect-[3/1] w-full" />
      )}
    </Card>
  );
}

export default function DashboardPage() {
  const now = useNow();
  const query = useToday();
  const t = query.data;
  const today = t?.date ?? todayInThailand(now);
  return (
    <main className="mx-auto flex w-full max-w-content flex-col gap-inline-lg p-inset-md md:p-inset-lg">
      <PageHeader
        className="mb-0"
        title={longDate(today)}
        description={t && tonight(t)}
        action={
          <Button asChild>
            <Link href="/admin/bookings/new">
              <PlusIcon size="sm" />
              เพิ่มการจอง
            </Link>
          </Button>
        }
      />
      {query.isError &&
        (t ? (
          <Alert tone="warning" role="status" title="ข้อมูลอาจไม่ล่าสุด">
            {query.error.message}
          </Alert>
        ) : (
          <ErrorState
            live
            title="โหลดแดชบอร์ดไม่ได้"
            description={query.error.message}
            onRetry={() => void query.refetch()}
          />
        ))}
      {(t || !query.isError) && (
        <>
          <Stats t={t} />
          <div className="grid items-start gap-inline-lg lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-inline-lg max-lg:order-last">
              <MonthCalendar key={today} today={today} />
              <MoneyChart today={today} />
            </div>
            <div className="flex flex-col gap-inline-lg">
              <Todos t={t} now={now} />
              <Guests t={t} today={today} />
              {t && <WaterCard water={t.water} />}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
