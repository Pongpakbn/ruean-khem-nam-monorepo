'use client';

import { PlusIcon } from '@pongpakbn/icons';
import { Button, Field, Input, PageHeader, StatCard, StatGrid, Tag } from '@pongpakbn/ui';
import {
  addDays,
  addMonths,
  daysBetween,
  type NightRange,
  pickNight,
  todayInThailand,
} from '@rkn/shared';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { BookingDrawer, NewBookingDrawer } from '../_components/BookingDrawer';
import type { StayDates } from '../_components/BookingForm';
import { MonthCard } from '../_components/Month';
import { ActionBar, done, FormDialog, failed, Page, TextLink } from '../_components/ui';
import {
  ApiError,
  messageOf,
  useBookings,
  useCalendar,
  useCloseDays,
  useOpenDays,
} from '../_lib/api';
import { describePeople, describeStay, nightsText, shortDate, useNow } from '../_lib/format';
import { isMonth, monthRange, monthStart } from '../_lib/nights';

const REASONS = ['น้ำหลาก', 'ซ่อมแซม', 'ใช้เอง'];

function CloseDialog({ range, onDone }: { range: NightRange; onDone: (closed: boolean) => void }) {
  const [reason, setReason] = useState('');
  const close = useCloseDays();
  const blocking = close.error instanceof ApiError ? close.error.bookings : undefined;
  return (
    <FormDialog
      title="ปิดรับจอง"
      submit="ปิดรับจอง"
      busy={close.isPending}
      blocked={!reason.trim()}
      onClose={() => onDone(false)}
      onSubmit={() => close.mutate({ ...range, reason }, { onSuccess: () => onDone(true) })}
      error={
        close.error && (
          <>
            {messageOf(close.error)}
            {blocking?.map((b) => (
              <span key={b.id} className="block">
                <TextLink href={`/bookings/${b.id}`}>เปิดการจองของ {b.guestName}</TextLink>
              </span>
            ))}
          </>
        )
      }
    >
      <p>
        คืนวันที่ {shortDate(range.from)}
        {range.to !== range.from && ` ถึง ${shortDate(range.to)}`} จะจองไม่ได้
      </p>
      <Field label="เหตุผล">
        <Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-inline-sm">
        {REASONS.map((r) => (
          <Tag key={r} selected={reason === r} onSelectedChange={(on) => setReason(on ? r : '')}>
            {r}
          </Tag>
        ))}
      </div>
    </FormDialog>
  );
}

const SHOWN_GROUPS = 4;

const whenText = (today: string, checkIn: string) => {
  const days = daysBetween(today, checkIn);
  return days <= 0 ? 'วันนี้' : days === 1 ? 'พรุ่งนี้' : `อีก ${days} วัน`;
};

/** กลุ่มที่พักอยู่และกลุ่มที่ยืนยันแล้ว ใกล้ถึงก่อน กดเปิดดูได้ */
function NextGroups({ today, onOpen }: { today: string; onOpen: (id: string) => void }) {
  const groups = useBookings('upcoming')
    .data?.filter((b) => ['confirmed', 'checked_in'].includes(b.status))
    .slice(0, SHOWN_GROUPS);
  if (!groups?.length) return null;
  return (
    <StatGrid columns={4} aria-label="กลุ่มต่อไป">
      {groups.map((b) => (
        <button
          key={b.id}
          type="button"
          onClick={() => onOpen(b.id)}
          className="wds-focus-ring min-w-0 rounded-container-md text-start transition-shadow duration-fast hover:shadow-raised"
        >
          <StatCard
            className="h-full"
            label={b.status === 'checked_in' ? 'พักอยู่' : whenText(today, b.checkIn)}
            value={<span className="block truncate text-heading-md">{b.guestName}</span>}
            hint={
              <>
                <span className="block">
                  {shortDate(b.checkIn)}, {nightsText(b.checkIn, b.checkOut)}
                </span>
                <span className="block">{describePeople(b) || 'ยังไม่ได้ใส่จำนวนคน'}</span>
                <span className="block truncate">{describeStay(b)}</span>
              </>
            }
          />
        </button>
      ))}
    </StatGrid>
  );
}

export default function CalendarPage() {
  const now = useNow();
  const today = todayInThailand(now);
  const searchParams = useSearchParams();
  const asked = searchParams.get('month');
  const month = isMonth(asked) ? `${asked}-01` : monthStart(today);
  // โหลดเผื่อเดือนข้าง ๆ เพื่อเลือกช่วงข้ามเดือนได้
  const calendar = useCalendar(addMonths(month, -1), monthRange(addMonths(month, 1)).to);
  const open = useOpenDays();
  const [picked, setPicked] = useState<(NightRange & { closed: boolean }) | null>(null);
  const [closing, setClosing] = useState(false);
  const [adding, setAdding] = useState<{ dates?: StayDates } | null>(null);

  // การจองที่เปิดอยู่เก็บไว้ในที่อยู่ของหน้า กดย้อนกลับหรือรีเฟรชจึงยังอยู่ที่เดิม
  const openId = searchParams.get('booking');
  const setUrl = (values: { month?: string; booking?: string | null }, push = false) => {
    const q = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(values)) v ? q.set(k, v) : q.delete(k);
    window.history[push ? 'pushState' : 'replaceState'](
      null,
      '',
      `/calendar${q.size ? `?${q}` : ''}`,
    );
  };
  const openBooking = (id: string) => {
    setPicked(null);
    setUrl({ booking: id }, true);
  };

  const taken = new Map(calendar.data?.nights.map((n) => [n.night, n]));
  const isClosed = (night: string) => !!taken.get(night)?.closedReason;
  const isFree = (night: string) => night >= today && !taken.has(night);

  /** วันที่เลือกไว้ ปุ่มเพิ่มการจองทุกปุ่มส่งไปเหมือนกัน */
  const add = () =>
    setAdding(
      picked && !picked.closed
        ? { dates: { checkIn: picked.from, checkOut: addDays(picked.to, 1) } }
        : {},
    );

  const pickedText = picked && (
    <ActionBar
      title={
        picked.closed
          ? `ปิดอยู่: ${taken.get(picked.from)?.closedReason ?? ''}`
          : `เข้า ${shortDate(picked.from)} ออก ${shortDate(addDays(picked.to, 1))}`
      }
      hint={
        picked.closed
          ? `${shortDate(picked.from)}${picked.to !== picked.from ? ` ถึง ${shortDate(picked.to)}` : ''}`
          : picked.from === picked.to
            ? '1 คืน ถ้าพักหลายคืนให้กดคืนสุดท้ายต่อ'
            : nightsText(picked.from, addDays(picked.to, 1))
      }
    >
      {picked.closed ? (
        <Button
          loading={open.isPending}
          onClick={() =>
            open.mutate(
              { from: picked.from, to: picked.to },
              {
                onSuccess: () => {
                  done('เปิดรับจองแล้ว');
                  setPicked(null);
                },
                onError: failed,
              },
            )
          }
        >
          เปิดรับจอง
        </Button>
      ) : (
        <>
          <Button variant="secondary" onClick={() => setClosing(true)}>
            ปิดวัน
          </Button>
          <Button onClick={add}>เพิ่มการจอง</Button>
        </>
      )}
    </ActionBar>
  );

  return (
    <Page full>
      <PageHeader
        className="mb-0"
        title="ปฏิทิน"
        description="กดคืนว่างเพื่อเพิ่มการจองหรือปิดวัน กดชื่อเพื่อเปิดการจอง"
        action={
          <Button iconStart={<PlusIcon size="sm" />} onClick={add}>
            เพิ่มการจอง
          </Button>
        }
      />
      <NextGroups today={today} onOpen={openBooking} />
      <MonthCard
        detailed
        month={month}
        onMonth={(m) => setUrl({ month: m.slice(0, 7) })}
        calendar={calendar}
        today={today}
        range={picked}
        openId={openId}
        press={(night, t) => {
          const id = t?.bookingId;
          if (id) return () => openBooking(id);
          if (night < today || !calendar.data) return null;
          return () => {
            const closed = !!t?.closedReason;
            const previous = picked?.closed === closed ? picked : null;
            const range = pickNight(previous, night, closed ? isClosed : isFree);
            setPicked(range && { ...range, closed });
          };
        }}
      />
      {pickedText}
      {openId && <BookingDrawer id={openId} onClose={() => setUrl({ booking: null })} />}
      {adding && (
        <NewBookingDrawer
          dates={adding.dates}
          onClose={() => setAdding(null)}
          onSaved={(b) => {
            setAdding(null);
            openBooking(b.id);
          }}
        />
      )}
      {closing && picked && (
        <CloseDialog
          range={{ from: picked.from, to: picked.to }}
          onDone={(closed) => {
            setClosing(false);
            if (!closed) return;
            setPicked(null);
            done('ปิดรับจองแล้ว');
          }}
        />
      )}
    </Page>
  );
}
