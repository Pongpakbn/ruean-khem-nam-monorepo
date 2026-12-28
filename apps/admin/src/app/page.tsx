'use client';

import { BedDoubleIcon, CheckCircleIcon, InfoIcon, ListIcon } from '@pongpakbn/icons';
import { Alert, Badge, Button, EmptyState, ErrorState, Skeleton } from '@pongpakbn/ui';
import {
  addDays,
  type BookingView,
  isAutoBooked,
  type TodayView,
  todayInThailand,
} from '@rkn/shared';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { BookingDialog } from './_components/ActionDialog';
import { BookingDrawer, NewBookingDrawer } from './_components/BookingDrawer';
import type { StayDates } from './_components/BookingForm';
import { Header } from './_components/Header';
import { Summary } from './_components/Summary';
import {
  Avatar,
  copyForGuest,
  initialOf,
  openHere,
  Page,
  Panel,
  PhoneLink,
  ruled,
  TaskRow,
} from './_components/ui';
import { WeekList } from './_components/Week';
import { useSettings, useToday } from './_lib/api';
import {
  baht,
  describePeople,
  describeStay,
  longDate,
  reminderMessage,
  useNow,
} from './_lib/format';
import type { Asking } from './_lib/nextStep';
import { systemNotices, type Todo, todosOf } from './_lib/todos';

interface Handlers {
  ask: (bookingId: string, asking: Asking) => void;
  open: (bookingId: string) => void;
}

/** ใครอยู่ในวันนี้และพรุ่งนี้ พร้อมปุ่มของขั้นถัดไป */
function Guests({ t, ask, open }: Handlers & { t: TodayView | undefined }) {
  const settings = useSettings();
  const card = (b: BookingView, when: ReactNode, action: ReactNode) => (
    <li key={b.id} className="flex items-start gap-inline-md px-inset-lg py-inset-md">
      <Avatar>{initialOf(b.guestName)}</Avatar>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-stack-xs">
        <div className="flex flex-wrap items-center gap-inline-sm">
          <Link
            href={`/bookings/${b.id}`}
            onClick={openHere(() => open(b.id))}
            className="wds-focus-ring rounded-control-sm text-label-lg hover:underline"
          >
            {b.guestName}
          </Link>
          {when}
        </div>
        <div className="text-body-sm text-text-secondary">
          <p>{[describeStay(b), describePeople(b)].filter(Boolean).join(' · ')}</p>
          {b.balance > 0 && (
            <p className="text-feedback-warning-foreground">เก็บอีก {baht(b.balance)}</p>
          )}
          {isAutoBooked(b) && <p className="text-feedback-warning-foreground">ยังไม่ได้เช็กเงินเข้า</p>}
          {b.note && <p>โน้ต: {b.note}</p>}
          <PhoneLink phone={b.phone} />
        </div>
        {action}
      </div>
    </li>
  );
  const button = (label: string, onClick: () => void) => (
    <Button variant="secondary" size="sm" onClick={onClick}>
      {label}
    </Button>
  );
  const asks = (b: BookingView, label: string, asking: Asking) =>
    button(label, () => ask(b.id, asking));
  const rows = t && [
    ...t.leaving.map((b) =>
      card(b, <Badge tone="warning">ออกวันนี้</Badge>, asks(b, 'ออกแล้ว', 'check_out')),
    ),
    ...t.arriving.map((b) =>
      card(
        b,
        <Badge tone="success">เข้าวันนี้</Badge>,
        isAutoBooked(b) ? asks(b, 'เงินเข้าแล้ว', 'confirm_money') : asks(b, 'เข้าพักแล้ว', 'check_in'),
      ),
    ),
    ...t.staying.map((b) =>
      card(
        b,
        <Badge tone="success" emphasis="solid">
          พักอยู่
        </Badge>,
        b.balance > 0
          ? asks(b, 'รับเงิน', 'receive_payment')
          : button('ดูรายละเอียด', () => open(b.id)),
      ),
    ),
    ...t.tomorrow.map((b) =>
      card(
        b,
        <Badge tone="info">เข้าพรุ่งนี้</Badge>,
        settings.data &&
          button('คัดลอกข้อความเตือนก่อนมา', () => {
            void copyForGuest(reminderMessage(b, settings.data));
          }),
      ),
    ),
  ];
  return (
    <Panel flush title="วันนี้และพรุ่งนี้" icon={<BedDoubleIcon />}>
      {!rows ? (
        <div className="p-inset-lg">
          <Skeleton lines={3} />
        </div>
      ) : rows.length > 0 ? (
        <ul className={ruled}>{rows}</ul>
      ) : (
        <EmptyState size="sm" icon={<BedDoubleIcon />} title="ไม่มีใครเข้าหรือออก" />
      )}
    </Panel>
  );
}

/** รายการยาวดันอย่างอื่นตกจอ จึงแสดงเท่านี้ก่อน */
const TODO_LIMIT = 5;

function Todos({ t, todos, ask, open }: Handlers & { t: TodayView | undefined; todos: Todo[] }) {
  const [all, setAll] = useState(false);
  return (
    <Panel
      flush
      title={todos.length ? `รอคุณจัดการ ${todos.length} เรื่อง` : 'รอคุณจัดการ'}
      hint="สลิปที่มี QR ระบบจองให้เอง"
      icon={<ListIcon />}
    >
      {!t ? (
        <div className="p-inset-lg">
          <Skeleton lines={3} />
        </div>
      ) : todos.length > 0 ? (
        <>
          <ul className={ruled}>
            {(all ? todos : todos.slice(0, TODO_LIMIT)).map(({ action, ...d }) => (
              <TaskRow
                key={d.key}
                leading={<Avatar>{d.bookingId ? initialOf(d.title) : <InfoIcon />}</Avatar>}
                href={d.href}
                onOpen={d.bookingId ? () => open(d.bookingId ?? '') : undefined}
                title={d.title}
                badge={<Badge tone={d.tone}>{d.tag}</Badge>}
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
            <div className="border-t border-border-subtle p-inset-sm">
              <Button
                variant="ghost"
                size="sm"
                fullWidth
                aria-expanded={all}
                onClick={() => setAll(!all)}
              >
                {all ? 'ย่อรายการ' : `ดูอีก ${todos.length - TODO_LIMIT} เรื่อง`}
              </Button>
            </div>
          )}
        </>
      ) : (
        <EmptyState size="sm" variant="cleared" icon={<CheckCircleIcon />} title="ไม่มีเรื่องค้าง" />
      )}
    </Panel>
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
  const todos = t ? todosOf(t, now) : [];
  return (
    <Page>
      <Header title={longDate(today)} description="ภาพรวมวันนี้" />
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
          {t &&
            systemNotices(t).map((n) => (
              <Alert key={n.key} tone={n.tone} title={n.title}>
                {n.detail}
              </Alert>
            ))}
          <Summary t={t} today={today} todos={todos} open={setOpenId} />
          <div className="grid items-start gap-inline-lg lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div id="todos">
              <Todos t={t} todos={todos} {...handlers} />
            </div>
            <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <Guests t={t} {...handlers} />
            </div>
            <WeekList
              today={today}
              open={setOpenId}
              add={(night) => setAdding({ dates: { checkIn: night, checkOut: addDays(night, 1) } })}
            />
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
