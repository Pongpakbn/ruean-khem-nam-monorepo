'use client';

import { BedDoubleIcon, CheckCircleIcon, PlusIcon } from '@pongpakbn/icons';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  SectionCard,
  Skeleton,
  StatCard,
  StatGrid,
} from '@pongpakbn/ui';
import {
  addDays,
  type BookingView,
  isWeekendNight,
  nightsOf,
  type SystemProblem,
  type TodayView,
  todayInThailand,
} from '@rkn/shared';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { BookingDialog } from './_components/ActionDialog';
import { BookingDrawer, NewBookingDrawer } from './_components/BookingDrawer';
import type { StayDates } from './_components/BookingForm';
import { MonthCard } from './_components/Month';
import { Column, copyForGuest, Page, PhoneLink, ruled, TaskRow } from './_components/ui';
import { WaterCard } from './_components/Water';
import { useCalendar, useSettings, useToday } from './_lib/api';
import {
  baht,
  countPeople,
  dateTime,
  describePeople,
  describeStay,
  longDate,
  reminderMessage,
  useNow,
} from './_lib/format';
import type { Asking } from './_lib/nextStep';
import { monthRange, monthStart } from './_lib/nights';
import { todosOf } from './_lib/todos';

interface Handlers {
  ask: (bookingId: string, asking: Asking) => void;
  open: (bookingId: string) => void;
}

const names = (list: BookingView[]) => list.map((b) => b.guestName).join(', ');

const PROBLEM_TITLE: Record<SystemProblem['key'], string> = {
  line: 'ส่ง LINE ไม่ได้ จะไม่มีข้อความเตือนจนกว่าจะส่งผ่าน',
  backup: 'สำรองข้อมูลไม่สำเร็จ',
  erase: 'จดรายการลบข้อมูลไม่สำเร็จ ถ้ากู้ไฟล์สำรองตอนนี้ ข้อมูลที่ลบแล้วอาจกลับมา',
  phone: 'มีการจองที่ต้องตรวจเบอร์ลูกค้า',
};

/** เรื่องของระบบที่ต้องรู้ ไม่ใช่งานของการจองรายการใดรายการหนึ่ง */
const SystemAlerts = ({ t }: { t: TodayView }) => (
  <>
    {t.webFull && (
      <Alert tone="warning" title="เว็บหยุดรับจองอยู่ เพราะรายการที่ยังไม่จบเต็มเพดาน">
        ตรวจสลิปที่ค้างอยู่ให้เสร็จ เว็บจะกลับมารับจองเอง
      </Alert>
    )}
    {t.problems.map((p) => (
      <Alert key={p.key} tone="danger" title={PROBLEM_TITLE[p.key]}>
        {p.message} (ล่าสุด {dateTime(p.at)})
      </Alert>
    ))}
  </>
);

/** คำตอบสั้น ๆ ว่าคืนนี้มีใครพัก */
function tonight({ staying, arriving }: TodayView): string {
  if (staying.length > 0) return `คืนนี้ ${names(staying)} พักอยู่`;
  if (arriving.length > 0) return `คืนนี้ ${names(arriving)} จะเข้าพัก`;
  return 'คืนนี้ว่าง';
}

/** แยกผู้ใหญ่กับเด็ก และบอกถ้ามีกลุ่มที่ยังไม่ได้ใส่จำนวน ตัวเลขจะได้ไม่หลอก */
function peopleHint(list: BookingView[]): string {
  const { adults, children, total, unknown } = countPeople(list);
  return [
    total > 0 && `ผู้ใหญ่ ${adults} เด็ก ${children}`,
    unknown > 0 && `${unknown} กลุ่มยังไม่ได้ใส่จำนวนคน`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function Stats({ t, today, now }: { t: TodayView | undefined; today: string; now: number }) {
  const { from, to } = monthRange(monthStart(today));
  const taken = useCalendar(from, to).data?.nights;
  const nights = new Set(taken?.map((n) => n.night));
  const weekendLeft = nightsOf(today, addDays(to, 1)).filter(
    (night) => isWeekendNight(night) && !nights.has(night),
  ).length;
  const tonight = t ? [...t.staying, ...t.arriving] : [];
  const todos = t ? todosOf(t, now) : [];
  const money = todos.filter((d) => d.money).length;
  const cards = [
    {
      label: 'พักคืนนี้',
      value: tonight.length > 0 ? `${countPeople(tonight).total || '?'} คน` : 'ว่าง',
      hint: tonight.length > 0 ? peopleHint(tonight) : 'ยังไม่มีคนจองคืนนี้',
    },
    {
      label: 'เข้าและออกวันนี้',
      value: `เข้า ${t?.arriving.length ?? 0} ออก ${t?.leaving.length ?? 0}`,
      hint: t?.arriving.length ? `คนเข้า ${peopleHint(t.arriving)}` : 'ไม่มีกลุ่มเข้าใหม่',
    },
    {
      label: 'เดือนนี้จองแล้ว',
      value: `${t?.month.nightsBooked ?? 0}/${t?.month.nightsInMonth ?? 0} คืน`,
      hint: taken && (weekendLeft > 0 ? `ศุกร์เสาร์ยังว่าง ${weekendLeft} คืน` : 'ศุกร์เสาร์เต็มแล้ว'),
    },
    {
      label: 'รอคุณจัดการ',
      value: `${todos.length} เรื่อง`,
      hint: money > 0 ? `เรื่องเงิน ${money} เรื่อง` : 'ไม่มีเรื่องเงินค้าง',
    },
  ];
  return (
    <StatGrid columns={4} aria-label="ภาพรวมวันนี้">
      {cards.map((card) => (
        <StatCard key={card.label} {...card} loading={!t} />
      ))}
    </StatGrid>
  );
}

/** ทั้งเดือน กดชื่อเพื่อดูการจอง กดคืนว่างเพื่อเพิ่มการจอง */
function MonthOverview({
  today,
  open,
  add,
}: {
  today: string;
  open: Handlers['open'];
  add: (dates: StayDates) => void;
}) {
  const [month, setMonth] = useState(monthStart(today));
  const { from, to } = monthRange(month);
  const calendar = useCalendar(from, to);
  return (
    <MonthCard
      detailed
      month={month}
      onMonth={setMonth}
      today={today}
      calendar={calendar}
      press={(night, t) => {
        const id = t?.bookingId;
        if (id) return () => open(id);
        if (night < today || !calendar.data) return null;
        return t
          ? `/calendar?month=${month.slice(0, 7)}`
          : () => add({ checkIn: night, checkOut: addDays(night, 1) });
      }}
    />
  );
}

function Guests({ t, now, ask, open }: Handlers & { t: TodayView | undefined; now: number }) {
  const settings = useSettings();
  const row = (b: BookingView, when: string, action?: ReactNode) => (
    <TaskRow
      key={b.id}
      href={`/bookings/${b.id}`}
      onOpen={() => open(b.id)}
      title={b.guestName}
      badge={<Badge>{when}</Badge>}
      actions={action}
    >
      <p>{describePeople(b) || 'ยังไม่ได้ใส่จำนวนคน'}</p>
      <p>
        {describeStay(b)}
        {b.balance > 0 && ` เก็บอีก ${baht(b.balance)}`}
      </p>
      <PhoneLink phone={b.phone} />
    </TaskRow>
  );
  const button = (b: BookingView, label: string, asking: Asking) => (
    <Button variant="secondary" size="sm" onClick={() => ask(b.id, asking)}>
      {label}
    </Button>
  );
  const rows = t && [
    ...t.leaving.map((b) => row(b, 'ออกวันนี้', button(b, 'ออกแล้ว', 'check_out'))),
    ...t.arriving.map((b) => row(b, 'เข้าวันนี้', button(b, 'เข้าพักแล้ว', 'check_in'))),
    ...t.staying.map((b) => row(b, 'พักอยู่')),
    ...t.tomorrow.map((b) =>
      row(
        b,
        'เข้าพรุ่งนี้',
        settings.data && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void copyForGuest(reminderMessage(b, settings.data, t.water, now))}
          >
            คัดลอกข้อความ
          </Button>
        ),
      ),
    ),
  ];
  return (
    <SectionCard title="วันนี้และพรุ่งนี้">
      {!rows ? (
        <Skeleton lines={3} />
      ) : rows.length > 0 ? (
        <ul className={ruled}>{rows}</ul>
      ) : (
        <EmptyState size="sm" icon={<BedDoubleIcon />} title="ไม่มีใครเข้าหรือออก" />
      )}
    </SectionCard>
  );
}

/** รายการยาวดันอย่างอื่นตกจอ จึงแสดงเท่านี้ก่อน */
const TODO_LIMIT = 5;

function Todos({ t, now, ask, open }: Handlers & { t: TodayView | undefined; now: number }) {
  const [all, setAll] = useState(false);
  const todos = t && todosOf(t, now);
  return (
    <SectionCard title={todos?.length ? `รอคุณจัดการ ${todos.length} เรื่อง` : 'รอคุณจัดการ'}>
      {!todos ? (
        <Skeleton lines={3} />
      ) : todos.length > 0 ? (
        <>
          <ul className={ruled}>
            {(all ? todos : todos.slice(0, TODO_LIMIT)).map(({ action, ...d }) => (
              <TaskRow
                key={d.key}
                href={d.href}
                onOpen={d.bookingId ? () => open(d.bookingId ?? '') : undefined}
                title={d.title}
                badge={d.money && <Badge tone="warning">{d.money}</Badge>}
                actions={
                  'ask' in action ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => ask(action.bookingId, action.ask)}
                    >
                      {action.label}
                    </Button>
                  ) : (
                    <Button asChild variant="secondary" size="sm">
                      <Link href={action.href}>{action.label}</Link>
                    </Button>
                  )
                }
              >
                {d.detail}
              </TaskRow>
            ))}
          </ul>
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

export default function DashboardPage() {
  const now = useNow();
  const query = useToday();
  const [asking, setAsking] = useState<{ id: string; asking: Asking } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ dates?: StayDates } | null>(null);
  const t = query.data;
  const today = t?.date ?? todayInThailand(now);
  const handlers: Handlers = { ask: (id, asking) => setAsking({ id, asking }), open: setOpenId };
  return (
    <Page full>
      <PageHeader
        className="mb-0"
        title={longDate(today)}
        description={t && tonight(t)}
        action={
          <Button iconStart={<PlusIcon size="sm" />} onClick={() => setAdding({})}>
            เพิ่มการจอง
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
          {t && <SystemAlerts t={t} />}
          <Stats t={t} today={today} now={now} />
          <div className="grid items-start gap-inline-lg lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            {/* มือถือเห็นคนเข้าออกวันนี้ก่อน แล้วค่อยเลื่อนลงไปดูปฏิทิน */}
            <div className="max-lg:order-last">
              <MonthOverview
                key={today}
                today={today}
                open={setOpenId}
                add={(dates) => setAdding({ dates })}
              />
            </div>
            <Column>
              <Guests t={t} now={now} {...handlers} />
              <Todos t={t} now={now} {...handlers} />
              <WaterCard />
            </Column>
          </div>
        </>
      )}
      {openId && <BookingDrawer id={openId} onClose={() => setOpenId(null)} />}
      {adding && (
        <NewBookingDrawer
          dates={adding.dates}
          onClose={() => setAdding(null)}
          onSaved={(b) => {
            setAdding(null);
            setOpenId(b.id);
          }}
        />
      )}
      {asking && <BookingDialog {...asking} onClose={() => setAsking(null)} />}
    </Page>
  );
}
