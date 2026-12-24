'use client';

import { EmptyState, PageHeader } from '@pongpakbn/ui';
import type { Customer } from '@rkn/shared';
import { useDeferredValue, useMemo, useState } from 'react';
import { type ListColumn, ListTable } from '../_components/ListTable';
import { Page, RowLink, rowsPressable, Waiting } from '../_components/ui';
import { useCustomers } from '../_lib/api';
import { baht, monthName, phoneText, shortDate } from '../_lib/format';

const visitText = (c: Customer) =>
  [
    c.visits > 0 ? `มาแล้ว ${c.visits} ครั้ง` : 'ยังไม่เคยมา',
    c.upcoming > 0 && `จองไว้ ${c.upcoming}`,
    c.noShows > 0 && `ไม่มา ${c.noShows}`,
    c.cancels > 0 && `ยกเลิก ${c.cancels}`,
  ]
    .filter(Boolean)
    .join(', ');

const FILTERS: Record<string, { label: string; keep: (c: Customer) => boolean }> = {
  all: { label: 'ลูกค้าทุกคน', keep: () => true },
  regular: { label: 'เคยมาแล้ว', keep: (c) => c.visits > 0 },
  upcoming: { label: 'จองไว้', keep: (c) => c.upcoming > 0 },
  noShow: { label: 'เคยไม่มา', keep: (c) => c.noShows > 0 },
};

const COLUMNS: ListColumn<Customer>[] = [
  {
    id: 'name',
    header: 'ชื่อ',
    value: (c) => c.name,
    cell: (c) => <RowLink href={`/customers/${c.id}`}>{c.name}</RowLink>,
  },
  {
    id: 'phone',
    header: 'เบอร์',
    value: (c) => c.phone,
    text: (c) => phoneText(c.phone),
    cell: (c) => <span className="whitespace-nowrap">{phoneText(c.phone) || 'ยังไม่รู้เบอร์'}</span>,
  },
  { id: 'visits', header: 'ประวัติ', value: (c) => c.visits, text: visitText },
  {
    id: 'last',
    header: 'มาล่าสุด',
    value: (c) => c.lastVisit ?? '',
    text: (c) => (c.lastVisit ? monthName(c.lastVisit) : 'ยังไม่เคย'),
    cell: (c) => (
      <span className="whitespace-nowrap">{c.lastVisit ? shortDate(c.lastVisit) : 'ยังไม่เคย'}</span>
    ),
    hideOnMobile: true,
  },
  {
    id: 'spent',
    header: 'จ่ายแล้วรวม',
    value: (c) => c.spent,
    text: (c) => baht(c.spent),
    cell: (c) => <span className="whitespace-nowrap">{baht(c.spent)}</span>,
    numeric: true,
  },
  {
    id: 'note',
    header: 'โน้ต',
    value: (c) => c.note,
    cell: (c) => c.note,
    hideOnMobile: true,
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
      <PageHeader
        className="mb-0"
        title="ลูกค้า"
        description="รายชื่อขึ้นเองเมื่อเพิ่มการจอง แยกคนด้วยเบอร์โทร"
      />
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
          filters={[
            {
              id: 'kind',
              label: 'ประเภทลูกค้า',
              value: filter,
              onChange: setFilter,
              options: Object.entries(FILTERS).map(([value, { label }]) => ({ value, label })),
            },
          ]}
          narrowed={!!q || filter !== 'all'}
          noResults="ไม่พบลูกค้าที่ค้นหา"
          empty={<EmptyState size="sm" title="ยังไม่มีลูกค้า" description="รายชื่อจะขึ้นเองเมื่อเพิ่มการจอง" />}
        />
      )}
    </Page>
  );
}
