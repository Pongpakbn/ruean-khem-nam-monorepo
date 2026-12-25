'use client';

import {
  type ColumnDef,
  DataTable,
  DataTableToolbar,
  type DataTableToolbarProps,
  EmptyState,
} from '@pongpakbn/ui';
import { type ReactNode, useMemo, useState } from 'react';
import {
  compareValues,
  type Picked,
  type SortBy,
  sortRows,
  textIn,
  textsIn,
  type ValueColumn,
  withPicked,
} from '../_lib/listFilter';
import { usePhone } from '../_lib/useWide';

export interface ListColumn<T> extends ValueColumn<T> {
  header: string;
  /** สิ่งที่แสดงในช่อง ไม่ใส่คือแสดงข้อความเดียวกับที่ใช้กรอง */
  cell?: (row: T) => ReactNode;
  numeric?: boolean;
  /** มีเมนูกรองบนแถบเครื่องมือ ใส่เฉพาะคอลัมน์ที่ค่าซ้ำกันหลายแถว ชื่อหรือเบอร์ใช้ช่องค้นหา */
  filter?: boolean;
  hideOnMobile?: boolean;
}

const toColumnDef = <T,>(column: ListColumn<T>): ColumnDef<T> => ({
  id: column.id,
  header: column.header,
  accessorFn: column.value,
  sortingFn: (a, b) => compareValues(column.value(a.original), column.value(b.original)),
  cell: ({ row }) => (column.cell ? column.cell(row.original) : textIn(column, row.original)),
  meta: { numeric: column.numeric, hideOnMobile: column.hideOnMobile },
});

const ALL = 'all';
const NO_SORT = 'none';

/** ตารางที่ค้นหาได้ กรองได้เฉพาะคอลัมน์ที่กำหนด และเรียงได้ทุกคอลัมน์ ตัวเลือกในตัวกรองมาจากข้อมูลจริง */
export function ListTable<T>({
  caption,
  rows,
  columns,
  getRowId,
  pageSize,
  className,
  search,
  filters = [],
  actions,
  narrowed,
  noResults,
  empty,
}: {
  caption: string;
  /** ต้องเป็นตัวเดิมถ้าข้อมูลไม่เปลี่ยน (useMemo) ไม่อย่างนั้นตารางเด้งกลับหน้า 1 */
  rows: T[];
  columns: ListColumn<T>[];
  getRowId: (row: T) => string;
  pageSize: number;
  className?: string;
  /** หน้านี้ค้นหาหรือกรองเองไว้ก่อนส่ง rows มาหรือไม่ */
  narrowed: boolean;
  noResults: string;
  empty: ReactNode;
} & Pick<DataTableToolbarProps, 'search' | 'filters' | 'actions'>) {
  const phone = usePhone();
  const [picked, setPicked] = useState<Picked>({});
  const [sortBy, setSortBy] = useState<SortBy | null>(null);
  const defs = useMemo(() => columns.map(toColumnDef), [columns]);
  const shown = useMemo(
    () => sortRows(withPicked(rows, columns, picked), columns, sortBy),
    [rows, columns, picked, sortBy],
  );
  const pick = (id: string, text: string) => setPicked((p) => ({ ...p, [id]: text }));
  const active = columns.flatMap(({ id, header }) =>
    picked[id] ? [{ id, label: `${header}: ${picked[id]}`, onRemove: () => pick(id, '') }] : [],
  );
  const columnFilters = columns
    .filter((c) => c.filter)
    .map((c) => ({
      id: c.id,
      label: c.header,
      value: picked[c.id] || ALL,
      onChange: (v: string) => pick(c.id, v === ALL ? '' : v),
      options: [
        { value: ALL, label: `${c.header}: ทั้งหมด` },
        ...textsIn(rows, c, picked[c.id]).map((t) => ({ value: t, label: t })),
      ],
    }));
  // จอมือถือตารางเป็นรายการ ไม่มีหัวคอลัมน์ให้กดเรียง
  const sorting = {
    id: 'sort',
    label: 'เรียงตาม',
    value: sortBy ? `${sortBy.id}:${sortBy.descending ? 'desc' : 'asc'}` : NO_SORT,
    onChange: (v: string) => {
      const [id = '', direction] = v.split(':');
      setSortBy(v === NO_SORT ? null : { id, descending: direction === 'desc' });
    },
    options: [
      { value: NO_SORT, label: 'เรียงตาม: ลำดับปกติ' },
      ...columns.flatMap((c) => [
        { value: `${c.id}:asc`, label: `${c.header} น้อยไปมาก` },
        { value: `${c.id}:desc`, label: `${c.header} มากไปน้อย` },
      ]),
    ],
  };
  return (
    <div className="flex flex-col gap-stack-md">
      <DataTableToolbar
        search={search}
        filters={[...filters, ...columnFilters, ...(phone ? [sorting] : [])]}
        foldFilters
        // จอคอมเห็นค่าที่เลือกในเมนูอยู่แล้ว มือถือเมนูถูกพับไว้จึงต้องบอก
        activeFilters={phone ? active : []}
        actions={actions}
      />
      <DataTable
        caption={caption}
        className={className}
        data={shown}
        columns={defs}
        getRowId={getRowId}
        pageSize={pageSize}
        empty={
          narrowed || active.length > 0 ? (
            <EmptyState size="sm" variant="no-results" title={noResults} />
          ) : (
            empty
          )
        }
      />
    </div>
  );
}
