'use client';

import { UserIcon } from '@pongpakbn/icons';
import { Badge, Button, EmptyState, Select } from '@pongpakbn/ui';
import { type Activity, todayInThailand } from '@rkn/shared';
import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { Header } from '../_components/Header';
import { type ListColumn, ListTable } from '../_components/ListTable';
import { Muted, Page, Panel, ruled, Stacked, TextLink, Waiting } from '../_components/ui';
import { useActivity, useActivityMonths, usePeople } from '../_lib/api';
import {
  type ActivityGroup,
  activityGroup,
  actorName,
  dateTime,
  describeActivity,
  monthName,
  useNow,
} from '../_lib/format';

interface Row {
  id: number;
  at: number;
  actor: string;
  title: string;
  detail: string;
  bookingId: string;
  group: ActivityGroup;
}

const GROUP_TONE = {
  การจอง: 'success',
  สลิป: 'info',
  การเงิน: 'warning',
  ปฏิทิน: 'brand',
  ทั่วไป: 'neutral',
} as const satisfies Record<ActivityGroup, string>;

const rowOf = (a: Activity): Row => ({
  id: a.id,
  at: a.at,
  actor: actorName(a.actor),
  ...describeActivity(a),
  bookingId: a.bookingId ?? '',
  group: activityGroup(a.action),
});

const COLUMNS: ListColumn<Row>[] = [
  {
    id: 'at',
    header: 'เมื่อ',
    value: (r) => r.at,
    cell: (r) => <span className="whitespace-nowrap">{dateTime(r.at)}</span>,
  },
  {
    id: 'group',
    header: 'หมวด',
    value: (r) => r.group,
    cell: (r) => <Badge tone={GROUP_TONE[r.group]}>{r.group}</Badge>,
    filter: true,
  },
  { id: 'actor', header: 'คนทำ', value: (r) => r.actor, filter: true },
  {
    id: 'title',
    header: 'เรื่อง',
    value: (r) => r.title,
    cell: (r) => (
      <Stacked>
        {r.title}
        {r.detail && <Muted>{r.detail}</Muted>}
      </Stacked>
    ),
    filter: true,
  },
  {
    id: 'booking',
    header: 'การจอง',
    value: (r) => r.bookingId,
    cell: (r) =>
      r.bookingId && <TextLink href={`/bookings/${r.bookingId}`}>{r.bookingId}</TextLink>,
  },
];

function People() {
  const people = usePeople();
  return (
    <Panel
      icon={<UserIcon />}
      title="คนที่เคยเข้ามาแก้ข้อมูล"
      hint="เพิ่มหรือเอาคนออกทำที่ Cloudflare Access เมื่อขึ้นใช้จริง"
    >
      {!people.data ? (
        <Waiting error={people.error} retry={() => void people.refetch()} />
      ) : people.data.length === 0 ? (
        <Muted>ยังไม่มี</Muted>
      ) : (
        <ul className={ruled}>
          {people.data.map((p) => (
            <li
              key={p.actor}
              className="flex items-center justify-between gap-inline-md py-inset-sm first:pt-0 last:pb-0"
            >
              <span className="min-w-0 break-words">{p.actor}</span>
              <Muted>ล่าสุด {dateTime(p.lastAt)}</Muted>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const monthOf = (a: Activity) => todayInThailand(a.at).slice(0, 7);

/** ช่องเดียวเลือกได้ทั้ง "ทั้งปี" (YYYY) และรายเดือน (YYYY-MM) */
function periodOptions(months: string[]) {
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];
  return years.flatMap((y) => [
    { value: y, label: `ทั้งปี ${Number(y) + 543}` },
    ...months
      .filter((m) => m.startsWith(y))
      .map((m) => ({ value: m, label: monthName(`${m}-01`) })),
  ]);
}

export default function HistoryPage() {
  const thisMonth = todayInThailand(useNow()).slice(0, 7);
  const [period, setPeriod] = useState(thisMonth.slice(0, 4));
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim().toLowerCase());
  const months = useActivityMonths().data ?? [thisMonth];
  const year = Number(period.slice(0, 4));
  const activity = useActivity(year);
  const all = activity.data;
  const rows = useMemo(
    () =>
      all
        ?.filter((a) => monthOf(a).startsWith(period))
        .map(rowOf)
        .filter((r) =>
          `${r.actor} ${r.title} ${r.detail} ${r.bookingId}`.toLowerCase().includes(q),
        ),
    [all, period, q],
  );
  const periodText = period.length === 4 ? `ปี ${year + 543}` : monthName(`${period}-01`);
  return (
    <Page>
      <Header
        title="บันทึกการใช้งาน"
        description="ใครแก้อะไรเมื่อไร"
        action={
          <Button variant="secondary" asChild>
            <Link href="/history/clear">ล้างข้อความในบันทึก</Link>
          </Button>
        }
        tabs={
          <Select
            aria-label="ช่วงเวลา"
            className="w-48"
            value={period}
            onValueChange={setPeriod}
            options={periodOptions(months)}
          />
        }
      />
      {!all || !rows ? (
        <Waiting error={activity.error} retry={() => void activity.refetch()} />
      ) : (
        <ListTable
          // แต่ละปีมีตัวเลือกคนละชุด เปลี่ยนปีแล้วเริ่มกรองใหม่
          key={year}
          caption={`บันทึกการใช้งาน ${periodText}`}
          rows={rows}
          columns={COLUMNS}
          getRowId={(r) => String(r.id)}
          pageSize={20}
          search={{
            label: 'ค้นหาบันทึก',
            placeholder: 'ชื่อ เรื่อง หรือเลขที่จอง',
            value: search,
            onChange: setSearch,
          }}
          narrowed={all.length > rows.length}
          noResults="ไม่พบรายการที่ค้นหา"
          empty={<EmptyState size="sm" title="ช่วงนี้ยังไม่มีบันทึก" />}
        />
      )}
      <People />
    </Page>
  );
}
