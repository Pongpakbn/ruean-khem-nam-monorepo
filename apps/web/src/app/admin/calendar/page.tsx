'use client';

import { Button, EmptyState, Field, Input, PageHeader, SectionCard, Tag } from '@pongpakbn/ui';
import { addDays, addMonths, todayInThailand } from '@rkn/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { BookingList } from '../_components/BookingList';
import { BookingPanel } from '../_components/BookingPanel';
import { MonthCard } from '../_components/Month';
import {
  ActionBar,
  Column,
  done,
  FormDialog,
  failed,
  Page,
  Split,
  TextLink,
  Waiting,
} from '../_components/ui';
import {
  ApiError,
  messageOf,
  useBookings,
  useCalendar,
  useCloseDays,
  useOpenDays,
} from '../_lib/api';
import { nightsText, shortDate, useNow } from '../_lib/format';
import { isMonth, monthRange, monthStart, type NightRange, pickNight } from '../_lib/nights';
import { useWide } from '../_lib/useWide';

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
                <TextLink href={`/admin/bookings/${b.id}`}>เปิดการจองของ {b.guestName}</TextLink>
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

export default function CalendarPage() {
  const now = useNow();
  const today = todayInThailand(now);
  const router = useRouter();
  const searchParams = useSearchParams();
  const asked = searchParams.get('month');
  const month = isMonth(asked) ? `${asked}-01` : monthStart(today);
  // โหลดเผื่อเดือนข้าง ๆ เพื่อเลือกช่วงข้ามเดือนได้
  const calendar = useCalendar(addMonths(month, -1), monthRange(addMonths(month, 1)).to);
  const upcoming = useBookings('upcoming');
  const open = useOpenDays();
  const [picked, setPicked] = useState<(NightRange & { closed: boolean }) | null>(null);
  const [closing, setClosing] = useState(false);

  // จอคอมเปิดการจองไว้ข้างปฏิทิน เก็บไว้ในที่อยู่ของหน้า กดย้อนกลับหรือรีเฟรชจึงยังอยู่ที่เดิม
  const wide = useWide();
  const openId = wide ? searchParams.get('booking') : null;
  const setUrl = (values: { month?: string; booking?: string | null }, push = false) => {
    const q = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(values)) v ? q.set(k, v) : q.delete(k);
    window.history[push ? 'pushState' : 'replaceState'](
      null,
      '',
      `/admin/calendar${q.size ? `?${q}` : ''}`,
    );
  };
  const openBooking = (id: string) => {
    if (!wide) return router.push(`/admin/bookings/${id}`);
    setPicked(null);
    setUrl({ booking: id }, true);
  };

  const taken = new Map(calendar.data?.nights.map((n) => [n.night, n]));
  const isClosed = (night: string) => !!taken.get(night)?.closedReason;
  const isFree = (night: string) => night >= today && !taken.has(night);

  const active = upcoming.data?.filter((b) =>
    ['pending_deposit', 'pending_review', 'confirmed', 'checked_in'].includes(b.status),
  );
  const waiting = active?.filter((b) => b.status.startsWith('pending'));
  const next = active?.filter((b) => !b.status.startsWith('pending')).slice(0, 5);

  const pickedText = picked && (
    <ActionBar
      floating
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
          <Button asChild>
            <Link href={`/admin/bookings/new?in=${picked.from}&out=${addDays(picked.to, 1)}`}>
              เพิ่มการจอง
            </Link>
          </Button>
        </>
      )}
    </ActionBar>
  );

  return (
    <Page>
      <PageHeader
        className="mb-0"
        title="ปฏิทิน"
        description="กดคืนว่างเพื่อเพิ่มการจองหรือปิดวัน กดชื่อเพื่อเปิดการจอง"
      />
      <Split>
        <MonthCard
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
              if (openId) setUrl({ booking: null });
            };
          }}
        />
        <Column>
          {pickedText}
          {openId ? (
            <BookingPanel key={openId} id={openId} onClose={() => setUrl({ booking: null })} />
          ) : (
            <>
              {!!waiting?.length && (
                <SectionCard title="รอมัดจำ">
                  <BookingList
                    bookings={waiting}
                    now={now}
                    onOpen={wide ? openBooking : undefined}
                  />
                </SectionCard>
              )}
              <SectionCard title="กลุ่มต่อไป">
                {!next ? (
                  <Waiting error={upcoming.error} retry={() => void upcoming.refetch()} />
                ) : next.length ? (
                  <BookingList bookings={next} now={now} onOpen={wide ? openBooking : undefined} />
                ) : (
                  <EmptyState size="sm" title="ยังไม่มีกลุ่มที่ยืนยันแล้ว" />
                )}
              </SectionCard>
            </>
          )}
        </Column>
      </Split>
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
