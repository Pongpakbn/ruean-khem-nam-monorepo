'use client';

import { type ColumnDef, DataTable, DataTableToolbar, EmptyState, PageHeader } from '@pongpakbn/ui';
import type { Customer } from '@rkn/shared';
import { useDeferredValue, useState } from 'react';
import { Page, RowLink, rowsPressable, Waiting } from '../_components/ui';
import { useCustomers } from '../_lib/api';
import { baht, phoneText, shortDate } from '../_lib/format';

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

const COLUMNS: ColumnDef<Customer>[] = [
  {
    id: 'name',
    header: 'ชื่อ',
    accessorFn: (c) => c.name,
    cell: ({ row: { original: c } }) => (
      <RowLink href={`/admin/customers/${c.id}`}>{c.name}</RowLink>
    ),
  },
  {
    id: 'phone',
    header: 'เบอร์',
    accessorFn: (c) => c.phone,
    enableSorting: false,
    cell: ({ row }) => <span className="whitespace-nowrap">{phoneText(row.original.phone)}</span>,
  },
  {
    id: 'visits',
    header: 'ประวัติ',
    accessorFn: (c) => c.visits,
    cell: ({ row }) => visitText(row.original),
  },
  {
    id: 'last',
    header: 'มาล่าสุด',
    accessorFn: (c) => c.lastVisit ?? '',
    cell: ({ row: { original: c } }) => (
      <span className="whitespace-nowrap">{c.lastVisit ? shortDate(c.lastVisit) : 'ยังไม่เคย'}</span>
    ),
    meta: { hideOnMobile: true },
  },
  {
    id: 'spent',
    header: 'จ่ายแล้วรวม',
    accessorFn: (c) => c.spent,
    cell: ({ row }) => <span className="whitespace-nowrap">{baht(row.original.spent)}</span>,
    meta: { numeric: true },
  },
  {
    id: 'note',
    header: 'โน้ต',
    accessorFn: (c) => c.note,
    enableSorting: false,
    meta: { hideOnMobile: true },
  },
];

export default function CustomersPage() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const q = useDeferredValue(search.trim());
  const customers = useCustomers(q);
  const keep = FILTERS[filter]?.keep;
  const list = customers.data?.filter((c) => !keep || keep(c));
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
        <div className="flex flex-col gap-stack-md">
          <DataTableToolbar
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
          />
          <DataTable
            caption="ลูกค้า"
            className={rowsPressable}
            data={list}
            columns={COLUMNS}
            getRowId={(c) => String(c.id)}
            pageSize={20}
            empty={
              q || filter !== 'all' ? (
                <EmptyState size="sm" variant="no-results" title="ไม่พบลูกค้าที่ค้นหา" />
              ) : (
                <EmptyState size="sm" title="ยังไม่มีลูกค้า" description="รายชื่อจะขึ้นเองเมื่อเพิ่มการจอง" />
              )
            }
          />
        </div>
      )}
    </Page>
  );
}
