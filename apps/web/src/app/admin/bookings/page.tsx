'use client';

import { PlusIcon } from '@pongpakbn/icons';
import {
  Button,
  type ColumnDef,
  DataTable,
  DataTableToolbar,
  EmptyState,
  PageHeader,
  SegmentedControl,
} from '@pongpakbn/ui';
import { type BookingStatus, type BookingView, STATUS_LABEL } from '@rkn/shared';
import { useRouter } from 'next/navigation';
import { useDeferredValue, useMemo, useState } from 'react';
import { NewBookingDrawer } from '../_components/BookingDrawer';
import { Page, RowLink, rowsPressable, StatusBadge, Waiting } from '../_components/ui';
import { useBookings } from '../_lib/api';
import {
  baht,
  countPeople,
  describePeople,
  describeStay,
  nightsText,
  phoneText,
  shortDate,
  useNow,
} from '../_lib/format';
import { nextStep } from '../_lib/nextStep';

type Group = 'active' | 'past' | 'ended';
const GROUPS: { value: Group; label: string; statuses: BookingStatus[] }[] = [
  {
    value: 'active',
    label: 'กำลังมา',
    statuses: ['pending_deposit', 'pending_review', 'confirmed', 'checked_in', 'checked_out'],
  },
  {
    value: 'past',
    label: 'ผ่านไปแล้ว',
    statuses: ['pending_deposit', 'pending_review', 'confirmed', 'checked_in', 'checked_out'],
  },
  { value: 'ended', label: 'ไม่ได้มา', statuses: ['expired', 'cancelled', 'no_show'] },
];
const ENDED = GROUPS[2]?.statuses ?? [];

const columnsAt = (now: number): ColumnDef<BookingView>[] => [
  {
    id: 'guest',
    header: 'ผู้จอง',
    accessorFn: (b) => b.guestName,
    cell: ({ row: { original: b } }) => (
      <RowLink href={`/admin/bookings/${b.id}`} note={b.id}>
        {b.guestName}
      </RowLink>
    ),
  },
  {
    id: 'checkIn',
    header: 'เข้าพัก',
    accessorFn: (b) => b.checkIn,
    cell: ({ row: { original: b } }) => (
      <span className="whitespace-nowrap">
        {shortDate(b.checkIn)}, {nightsText(b.checkIn, b.checkOut)}
      </span>
    ),
  },
  {
    id: 'stay',
    header: 'ที่พัก',
    accessorFn: describeStay,
    meta: { hideOnMobile: true },
  },
  {
    id: 'people',
    header: 'จำนวนคน',
    accessorFn: (b) => countPeople([b]).total,
    cell: ({ row: { original: b } }) => describePeople(b) || 'ยังไม่ได้ใส่',
    meta: { hideOnMobile: true },
  },
  {
    id: 'phone',
    header: 'เบอร์',
    accessorFn: (b) => b.phone,
    enableSorting: false,
    cell: ({ row: { original: b } }) => (
      <span className="whitespace-nowrap">{phoneText(b.phone)}</span>
    ),
    meta: { hideOnMobile: true },
  },
  {
    id: 'total',
    header: 'ยอดรวม',
    accessorFn: (b) => b.total,
    cell: ({ row: { original: b } }) => <span className="whitespace-nowrap">{baht(b.total)}</span>,
    meta: { numeric: true, hideOnMobile: true },
  },
  {
    id: 'status',
    header: 'สถานะ',
    accessorFn: (b) => STATUS_LABEL[b.status],
    cell: ({ row: { original: b } }) => <StatusBadge status={b.status} />,
  },
  {
    id: 'next',
    header: 'ถัดไป',
    enableSorting: false,
    accessorFn: (b) => nextStep(b, now),
  },
];

export default function BookingsPage() {
  const now = useNow();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [group, setGroup] = useState<Group>('active');
  const [status, setStatus] = useState<BookingStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim());
  const upcoming = useBookings('upcoming', q);
  const past = useBookings('past', q);
  const columns = useMemo(() => columnsAt(now), [now]);

  const came = (b: BookingView) => !ENDED.includes(b.status);
  const rows: Record<Group, BookingView[] | undefined> = {
    active: upcoming.data?.filter(came),
    past: past.data?.filter(came),
    ended:
      upcoming.data &&
      past.data &&
      [...upcoming.data, ...past.data]
        .filter((b) => !came(b))
        .sort((a, b) => b.checkIn.localeCompare(a.checkIn)),
  };
  const shown = rows[group]?.filter((b) => status === 'all' || b.status === status);
  const statuses = GROUPS.find((g) => g.value === group)?.statuses ?? [];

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
            onValueChange={(g) => {
              setGroup(g);
              setStatus('all');
            }}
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
        <div className="flex flex-col gap-stack-md">
          <DataTableToolbar
            search={{
              label: 'ค้นหาการจอง',
              placeholder: 'ชื่อ เบอร์ หรือเลขที่จอง',
              value: search,
              onChange: setSearch,
            }}
            filters={[
              {
                id: 'status',
                label: 'สถานะ',
                value: status,
                onChange: (v) => setStatus(v as BookingStatus | 'all'),
                options: [
                  { value: 'all', label: 'ทุกสถานะ' },
                  ...statuses.map((s) => ({ value: s, label: STATUS_LABEL[s] })),
                ],
              },
            ]}
          />
          <DataTable
            key={group}
            caption={`การจอง ${GROUPS.find((g) => g.value === group)?.label}`}
            className={rowsPressable}
            data={shown}
            columns={columns}
            getRowId={(b) => b.id}
            pageSize={20}
            empty={
              q || status !== 'all' ? (
                <EmptyState size="sm" variant="no-results" title="ไม่พบการจองที่ค้นหา" />
              ) : (
                <EmptyState size="sm" title="ไม่มีรายการในกลุ่มนี้" />
              )
            }
          />
        </div>
      )}
      {adding && (
        <NewBookingDrawer
          onClose={() => setAdding(false)}
          onSaved={(b) => router.push(`/admin/bookings/${b.id}`)}
        />
      )}
    </Page>
  );
}
