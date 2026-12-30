'use client';

import {
  addDays,
  addMonths,
  type CalendarNight,
  type NightRange,
  nightsOf,
  pickNight,
  quote,
  ratesOf,
  todayInThailand,
} from '@rkn/shared';
import { Badge, Button, Field, Input, Tag } from '@rkn/ui';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { BookingDrawer, NewBookingDrawer } from '../_components/BookingDrawer';
import type { StayDates } from '../_components/BookingForm';
import { Header } from '../_components/Header';
import { MonthCard } from '../_components/Month';
import { ActionBar, done, FormDialog, failed, Page, TextLink } from '../_components/ui';
import {
  ApiError,
  messageOf,
  useCalendar,
  useCloseDays,
  useOpenDays,
  useSettings,
} from '../_lib/api';
import { baht, nightsText, shortDate, useNow } from '../_lib/format';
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

/** ตอบว่าเดือนนี้ยังขายได้อีกกี่คืนโดยไม่ต้องนับช่องเอง คืนที่ผ่านไปแล้วขายไม่ได้จึงไม่นับว่าว่าง */
function MonthSummary({
  month,
  today,
  nights,
}: {
  month: string;
  today: string;
  nights: CalendarNight[];
}) {
  const mine = nights.filter((n) => n.night.startsWith(month.slice(0, 7)));
  const total = Number(monthRange(month).to.slice(8));
  const booked = mine.filter((n) => n.bookingId).length;
  const closed = mine.length - booked;
  const { from, to } = monthRange(month);
  const used = new Set(mine.map((n) => n.night));
  const left = nightsOf(from > today ? from : today, addDays(to, 1)).filter(
    (night) => !used.has(night),
  ).length;
  return (
    <ul className="flex flex-wrap gap-inline-sm">
      <li>
        <Badge tone="success">
          จองแล้ว {booked} คืน ({Math.round((booked / total) * 100)}%)
        </Badge>
      </li>
      <li>
        <Badge>ว่าง {left} คืน</Badge>
      </li>
      {closed > 0 && (
        <li>
          <Badge emphasis="outline">ปิด {closed} คืน</Badge>
        </li>
      )}
    </ul>
  );
}

/** ราคาบ้านพักของช่วงที่เลือก ไว้ตอบคนที่โทรถามได้เลย */
function useCabinPrice(range: NightRange | null, holidays: ReadonlySet<string>) {
  const settings = useSettings().data;
  if (!settings || !range) return null;
  const stay = { checkIn: range.from, checkOut: addDays(range.to, 1) };
  return quote({ ...stay, cabin: true, campGuests: 0, extraBeds: 0 }, ratesOf(settings), holidays)
    .total;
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
  const price = useCabinPrice(
    picked && !picked.closed ? picked : null,
    new Set(calendar.data?.holidays.map((h) => h.date)),
  );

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
          : [
              picked.from === picked.to
                ? '1 คืน ถ้าพักหลายคืนให้กดคืนสุดท้ายต่อ'
                : nightsText(picked.from, addDays(picked.to, 1)),
              price !== null && `บ้านพัก ${baht(price)}`,
            ]
              .filter(Boolean)
              .join(' · ')
      }
    >
      <Button variant="ghost" onClick={() => setPicked(null)}>
        ล้าง
      </Button>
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
    <Page>
      <Header title="ปฏิทินวันว่าง" description="กดคืนว่างเพื่อเพิ่มการจองหรือปิดวัน กดชื่อเพื่อเปิดการจอง" />
      <MonthCard
        summary={
          calendar.data && (
            <MonthSummary month={month} today={today} nights={calendar.data.nights} />
          )
        }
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
