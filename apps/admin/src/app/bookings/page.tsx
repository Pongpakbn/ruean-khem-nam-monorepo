'use client';

import { PlusIcon } from '@pongpakbn/icons';
import { Button, EmptyState, PageHeader, SegmentedControl } from '@pongpakbn/ui';
import { type BookingStatus, type BookingView, SOURCE_LABEL, STATUS_LABEL } from '@rkn/shared';
import { useRouter } from 'next/navigation';
import { useDeferredValue, useMemo, useState } from 'react';
import { NewBookingDrawer } from '../_components/BookingDrawer';
import { type ListColumn, ListTable } from '../_components/ListTable';
import { Page, RowLink, rowsPressable, StatusBadge, Waiting, WebBadge } from '../_components/ui';
import { useBookings } from '../_lib/api';
import {
  baht,
  countPeople,
  describePeople,
  describeStay,
  monthName,
  nightsText,
  phoneText,
  shortDate,
  useNow,
} from '../_lib/format';
import { nextKind, nextStep } from '../_lib/nextStep';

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
  return <span className="block sm:min-w-48">{nextStep(booking, now)}</span>;
}

const COLUMNS: ListColumn<BookingView>[] = [
  {
    id: 'guest',
    header: 'ผู้จอง',
    value: (b) => b.guestName,
    cell: (b) => (
      <RowLink href={`/bookings/${b.id}`} note={b.id}>
        {b.guestName}
      </RowLink>
    ),
  },
  {
    id: 'source',
    header: 'จองทาง',
    value: (b) => SOURCE_LABEL[b.source],
    cell: (b) =>
      b.source === 'web' ? (
        <WebBadge source={b.source} />
      ) : (
        <span className="whitespace-nowrap">{SOURCE_LABEL[b.source]}</span>
      ),
  },
  {
    id: 'checkIn',
    header: 'เข้าพัก',
    value: (b) => b.checkIn,
    text: (b) => monthName(b.checkIn),
    cell: (b) => (
      <span className="whitespace-nowrap">
        {shortDate(b.checkIn)}, {nightsText(b.checkIn, b.checkOut)}
      </span>
    ),
  },
  { id: 'stay', header: 'ที่พัก', value: describeStay, hideOnMobile: true },
  {
    id: 'people',
    header: 'จำนวนคน',
    value: (b) => countPeople([b]).total,
    text: (b) => describePeople(b) || 'ยังไม่ได้ใส่',
    hideOnMobile: true,
  },
  {
    id: 'phone',
    header: 'เบอร์',
    value: (b) => b.phone,
    text: (b) => phoneText(b.phone),
    cell: (b) => <span className="whitespace-nowrap">{phoneText(b.phone)}</span>,
    hideOnMobile: true,
  },
  {
    id: 'total',
    header: 'ยอดรวม',
    value: (b) => b.total,
    text: (b) => baht(b.total),
    cell: (b) => <span className="whitespace-nowrap">{baht(b.total)}</span>,
    numeric: true,
    hideOnMobile: true,
  },
  {
    id: 'status',
    header: 'สถานะ',
    value: (b) => STATUS_LABEL[b.status],
    cell: (b) => <StatusBadge status={b.status} />,
  },
  {
    id: 'next',
    header: 'ถัดไป',
    value: (b) => nextStep(b, Date.now()),
    text: (b) => nextKind(b, Date.now()),
    cell: (b) => <NextStep booking={b} />,
  },
];

export default function BookingsPage() {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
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
  const shown = rows[group];

  return (
    <Page>
      <PageHeader
        className="mb-0"
        title="การจอง"
        action={
          <Button iconStart={<PlusIcon size="sm" />} onClick={() => setAdding(true)}>
            เพิ่มการจอง
          </Button>
        }
        tabs={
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
        }
      />
      {!shown ? (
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
          rows={shown}
          columns={COLUMNS}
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
      {adding && (
        <NewBookingDrawer
          onClose={() => setAdding(false)}
          onSaved={(b) => router.push(`/bookings/${b.id}`)}
        />
      )}
    </Page>
  );
}
