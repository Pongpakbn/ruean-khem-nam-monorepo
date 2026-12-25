'use client';

import { Badge, EmptyState, SegmentedControl } from '@pongpakbn/ui';
import { type Customer, HEARD_LABEL } from '@rkn/shared';
import { useDeferredValue, useMemo, useState } from 'react';
import { Header } from '../_components/Header';
import { type ListColumn, ListTable } from '../_components/ListTable';
import { SlidingPill } from '../_components/Motion';
import {
  Avatar,
  initialOf,
  Muted,
  Page,
  RowLink,
  rowsPressable,
  Stacked,
  Waiting,
} from '../_components/ui';
import { useCustomers } from '../_lib/api';
import { baht, phoneText, shortDate } from '../_lib/format';

/** มาแล้วตั้งแต่สองครั้งนับเป็นขาประจำ */
const isRegular = (c: Customer) => c.visits >= 2;

const visitText = (c: Customer) =>
  [
    c.visits > 0 ? `มาแล้ว ${c.visits} ครั้ง` : 'ยังไม่เคยมา',
    c.noShows > 0 && `ไม่มา ${c.noShows}`,
    c.cancels > 0 && `ยกเลิก ${c.cancels}`,
  ]
    .filter(Boolean)
    .join(', ');

function Badges({ customer: c }: { customer: Customer }) {
  return (
    <>
      {isRegular(c) && <Badge tone="success">ขาประจำ</Badge>}
      {c.upcoming > 0 && <Badge tone="info">จองไว้</Badge>}
      {c.noShows > 0 && <Badge tone="danger">เคยไม่มา</Badge>}
    </>
  );
}

const FILTERS: Record<string, { label: string; keep: (c: Customer) => boolean }> = {
  all: { label: 'ทั้งหมด', keep: () => true },
  regular: { label: 'ลูกค้าประจำ', keep: isRegular },
  upcoming: { label: 'จองไว้', keep: (c) => c.upcoming > 0 },
  noShow: { label: 'เคยไม่มา', keep: (c) => c.noShows > 0 },
};

const COLUMNS: ListColumn<Customer>[] = [
  {
    id: 'name',
    header: 'ชื่อ',
    value: (c) => c.name,
    cell: (c) => (
      // โน้ตมีไม่กี่คน เป็นคอลัมน์ของตัวเองแล้วว่างเกือบทั้งตาราง
      <span className="flex items-center gap-inline-md">
        <Avatar>{initialOf(c.name)}</Avatar>
        <Stacked>
          <span className="flex flex-wrap items-center gap-inline-sm">
            <RowLink href={`/customers/${c.id}`}>{c.name}</RowLink>
            <Badges customer={c} />
          </span>
          {c.note && <Muted>{c.note}</Muted>}
        </Stacked>
      </span>
    ),
  },
  {
    id: 'phone',
    header: 'เบอร์',
    value: (c) => c.phone,
    text: (c) => phoneText(c.phone),
    cell: (c) => <span className="whitespace-nowrap">{phoneText(c.phone) || 'ยังไม่รู้เบอร์'}</span>,
  },
  {
    id: 'visits',
    header: 'การมาพัก',
    value: (c) => c.visits,
    text: visitText,
    cell: (c) => (
      <Stacked>
        {visitText(c)}
        <Muted>
          {[
            c.lastVisit && `ล่าสุด ${shortDate(c.lastVisit)}`,
            c.heardFrom && `รู้จักจาก ${HEARD_LABEL[c.heardFrom]}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Muted>
      </Stacked>
    ),
  },
  {
    id: 'spent',
    header: 'จ่ายแล้วรวม',
    value: (c) => c.spent,
    text: (c) => baht(c.spent),
    cell: (c) => <span className="whitespace-nowrap">{baht(c.spent)}</span>,
    numeric: true,
  },
];

export default function CustomersPage() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const q = useDeferredValue(search.trim());
  const customers = useCustomers(q);
  const list = useMemo(
    () => customers.data?.filter((c) => FILTERS[filter]?.keep(c) ?? true),
    [customers.data, filter],
  );
  return (
    <Page>
      <Header title="ลูกค้า" description="รายชื่อขึ้นเองเมื่อเพิ่มการจอง แยกคนด้วยเบอร์โทร" />
      {customers.data && (
        <SlidingPill>
          <SegmentedControl
            aria-label="ประเภทลูกค้า"
            className="max-w-full self-start"
            scrollable
            size="sm"
            value={filter}
            onValueChange={setFilter}
            options={Object.entries(FILTERS).map(([value, { label, keep }]) => ({
              value,
              label,
              count: customers.data.filter(keep).length,
            }))}
          />
        </SlidingPill>
      )}
      {!list ? (
        <Waiting error={customers.error} retry={() => void customers.refetch()} />
      ) : (
        <ListTable
          caption="ลูกค้า"
          className={rowsPressable}
          rows={list}
          columns={COLUMNS}
          getRowId={(c) => String(c.id)}
          pageSize={20}
          search={{
            label: 'ค้นหาลูกค้า',
            placeholder: 'ชื่อหรือเบอร์',
            value: search,
            onChange: setSearch,
          }}
          narrowed={!!q || filter !== 'all'}
          noResults="ไม่พบลูกค้าที่ค้นหา"
          empty={<EmptyState size="sm" title="ยังไม่มีลูกค้า" description="รายชื่อจะขึ้นเองเมื่อเพิ่มการจอง" />}
        />
      )}
    </Page>
  );
}
