'use client';
import { EmptyState, SegmentedControl } from '@pongpakbn/ui';
import { type BookingStatus, type BookingView, STATUS_LABEL } from '@rkn/shared';
import { useDeferredValue, useMemo, useState } from 'react';
import { Header } from '../_components/Header';
import { type ListColumn, ListTable } from '../_components/ListTable';
import { SlidingPill } from '../_components/Motion';
import {
  Muted,
  Page,
  RowLink,
  rowsPressable,
  Stacked,
  StatusBadge,
  Waiting,
  WebBadge,
} from '../_components/ui';
import { useBookings } from '../_lib/api';
import {
  baht,
  describePeople,
  describeStay,
  monthName,
  nightsText,
  phoneText,
  shortDate,
  useNow,
} from '../_lib/format';
import { endedCause, needsFollowUp, nextStep } from '../_lib/nextStep';

type Group = 'active' | 'past' | 'ended';
const GROUPS: { value: Group; label: string }[] = [
  { value: 'active', label: 'กำลังมา' },
  { value: 'past', label: 'ผ่านไปแล้ว' },
  { value: 'ended', label: 'ไม่ได้มา' },
];
const ENDED: BookingStatus[] = ['expired', 'cancelled', 'no_show'];
const came = (b: BookingView) => !ENDED.includes(b.status);

/** นับเวลาเองในช่อง ตารางทั้งอันจะได้ไม่ต้องสร้างใหม่ทุก 20 วินาที */
function NextStep({ booking }: { booking: BookingView }) {
  const now = useNow();
  // จอแคบแล้วช่องนี้โดนบีบจนตัดเป็นสิบบรรทัด
  return (
    <span className="block text-body-sm text-text-secondary sm:min-w-48">
      {nextStep(booking, now)}
    </span>
  );
}

/** เก็บอีกเท่าไรหรือครบแล้ว รายการที่ไม่ได้มาบอกแค่ยอด */
function MoneyCell({ booking: b }: { booking: BookingView }) {
  const owed =
    b.balance > 0 ? (
      <span className="text-feedback-warning-foreground">ค้าง {baht(b.balance)}</span>
    ) : (
      <span className="text-feedback-success-foreground">
        {b.balance < 0 ? `รับเกิน ${baht(-b.balance)}` : 'ครบแล้ว'}
      </span>
    );
  return (
    <Stacked>
      <span className="whitespace-nowrap text-label-md">{came(b) ? owed : baht(b.total)}</span>
      <Muted>
        <span className="whitespace-nowrap">
          รวม {baht(b.total)} · รับแล้ว {baht(b.paid)}
        </span>
      </Muted>
    </Stacked>
  );
}

/** ทำไมถึงไม่ได้มา ถ้ายังมีเงินหรือสลิปค้างบอกต่อท้ายด้วย */
function CauseCell({ booking: b }: { booking: BookingView }) {
  return (
    <Stacked>
      <span className="whitespace-nowrap">{endedCause(b)}</span>
      {b.cancelReason && <Muted>{b.cancelReason}</Muted>}
      {needsFollowUp(b) && <NextStep booking={b} />}
    </Stacked>
  );
}

const DETAIL: ListColumn<BookingView> = {
  id: 'detail',
  header: 'รายละเอียด',
  value: (b) => nextStep(b, Date.now()),
  cell: (b) => <NextStep booking={b} />,
};
const CAUSE: ListColumn<BookingView> = {
  id: 'cause',
  header: 'สาเหตุ',
  value: endedCause,
  filter: true,
  cell: (b) => <CauseCell booking={b} />,
};

const COLUMNS: ListColumn<BookingView>[] = [
  {
    id: 'guest',
    header: 'ผู้จอง',
    value: (b) => b.guestName,
    cell: (b) => (
      <Stacked>
        <span className="flex flex-wrap items-center gap-inline-sm">
          <RowLink href={`/bookings/${b.id}`}>{b.guestName}</RowLink>
          <WebBadge source={b.source} />
        </span>
        <Muted>
          <span className="whitespace-nowrap">
            {b.id} · {phoneText(b.phone)}
          </span>
        </Muted>
      </Stacked>
    ),
  },
  {
    id: 'checkIn',
    header: 'วันเข้าพัก',
    value: (b) => b.checkIn,
    text: (b) => monthName(b.checkIn),
    filter: true,
    cell: (b) => (
      <Stacked>
        <span className="whitespace-nowrap">{shortDate(b.checkIn)}</span>
        <Muted>{nightsText(b.checkIn, b.checkOut)}</Muted>
      </Stacked>
    ),
  },
  {
    id: 'stay',
    header: 'ที่พักและคน',
    value: describeStay,
    cell: (b) => (
      <Stacked>
        {describeStay(b)}
        {describePeople(b) && <Muted>{describePeople(b)}</Muted>}
      </Stacked>
    ),
    hideOnMobile: true,
  },
  {
    id: 'money',
    header: 'การเงิน',
    value: (b) => b.balance,
    cell: (b) => <MoneyCell booking={b} />,
    hideOnMobile: true,
  },
  {
    id: 'status',
    header: 'สถานะ',
    value: (b) => STATUS_LABEL[b.status],
    filter: true,
    cell: (b) => <StatusBadge status={b.status} />,
  },
];
// สร้างไว้ครั้งเดียว ตารางจะได้ไม่สร้างคอลัมน์ใหม่ทุกครั้งที่วาด
const COLUMNS_BY_GROUP: Record<Group, ListColumn<BookingView>[]> = {
  active: [...COLUMNS, DETAIL],
  past: [...COLUMNS, DETAIL],
  ended: [...COLUMNS, CAUSE],
};

export default function BookingsPage() {
  const [group, setGroup] = useState<Group>('active');
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim());
  const upcoming = useBookings('upcoming', q);
  const past = useBookings('past', q);
  const rows = useMemo<Record<Group, BookingView[] | undefined>>(
    () => ({
      active: upcoming.data?.filter(came),
      past: past.data?.filter(came),
      ended:
        upcoming.data &&
        past.data &&
        [...upcoming.data, ...past.data]
          .filter((b) => !came(b))
          .sort((a, b) => b.checkIn.localeCompare(a.checkIn)),
    }),
    [upcoming.data, past.data],
  );
  const listed = rows[group];

  return (
    <Page>
      <Header
        title="การจอง"
        tabs={
          <SlidingPill>
            <SegmentedControl
              aria-label="กลุ่ม"
              scrollable
              value={group}
              onValueChange={setGroup}
              options={GROUPS.map(({ value, label }) => ({
                value,
                label: rows[value] ? `${label} ${rows[value].length}` : label,
              }))}
            />
          </SlidingPill>
        }
      />
      {!listed ? (
        <Waiting
          error={upcoming.error ?? past.error}
          retry={() => {
            void upcoming.refetch();
            void past.refetch();
          }}
        />
      ) : (
        <ListTable
          // แต่ละกลุ่มมีตัวเลือกคนละชุด เปลี่ยนกลุ่มแล้วเริ่มกรองใหม่
          key={group}
          caption={`การจอง ${GROUPS.find((g) => g.value === group)?.label}`}
          className={rowsPressable}
          rows={listed}
          columns={COLUMNS_BY_GROUP[group]}
          getRowId={(b) => b.id}
          pageSize={20}
          search={{
            label: 'ค้นหาการจอง',
            placeholder: 'ชื่อ เบอร์ หรือเลขที่จอง',
            value: search,
            onChange: setSearch,
          }}
          narrowed={!!q}
          noResults="ไม่พบการจองที่ค้นหา"
          empty={<EmptyState size="sm" title="ไม่มีรายการในกลุ่มนี้" />}
        />
      )}
    </Page>
  );
}
