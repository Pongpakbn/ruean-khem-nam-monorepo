'use client';

import { FilterIcon } from '@pongpakbn/icons';
import {
  Button,
  type ColumnDef,
  Combobox,
  DataTable,
  DataTableToolbar,
  type DataTableToolbarProps,
  EmptyState,
  Field,
  Select,
} from '@pongpakbn/ui';
import { type ReactNode, useId, useMemo, useState } from 'react';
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

export interface ListColumn<T> extends ValueColumn<T> {
  header: string;
  /** สิ่งที่แสดงในช่อง ไม่ใส่คือแสดงข้อความเดียวกับที่ใช้กรอง */
  cell?: (row: T) => ReactNode;
  numeric?: boolean;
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

const NO_SORT = 'none';

/** ตารางที่ค้นหา กรอง และเรียงได้ทุกคอลัมน์ ตัวเลือกในตัวกรองมาจากข้อมูลจริง */
export function ListTable<T>({
  caption,
  rows,
  columns,
  getRowId,
  pageSize,
  className,
  search,
  filters,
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
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Picked>({});
  const [sortBy, setSortBy] = useState<SortBy | null>(null);
  const defs = useMemo(() => columns.map(toColumnDef), [columns]);
  const shown = useMemo(
    () => sortRows(withPicked(rows, columns, picked), columns, sortBy),
    [rows, columns, picked, sortBy],
  );
  const pick = (id: string, texts: string[]) => setPicked((p) => ({ ...p, [id]: texts }));
  const active = columns.flatMap((c) =>
    (picked[c.id] ?? []).map((text) => ({
      id: `${c.id}:${text}`,
      label: `${c.header}: ${text}`,
      onRemove: () =>
        pick(
          c.id,
          (picked[c.id] ?? []).filter((t) => t !== text),
        ),
    })),
  );
  return (
    <div className="flex flex-col gap-stack-md">
      <DataTableToolbar
        search={search}
        filters={filters}
        activeFilters={active}
        onResetFilters={() => setPicked({})}
        actions={
          <>
            {actions}
            <Button
              variant="secondary"
              iconStart={<FilterIcon size="sm" />}
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen(!open)}
            >
              <span className="sm:hidden">กรองและเรียง</span>
              <span className="max-sm:hidden">ตัวกรอง</span>
              {active.length > 0 && ` (${active.length})`}
            </Button>
          </>
        }
      />
      <section
        id={panelId}
        aria-label="ตัวกรองทุกคอลัมน์"
        hidden={!open}
        className="rounded-container-lg border border-border-subtle bg-surface-card p-inset-md"
      >
        {open && (
          <div className="grid gap-stack-md sm:grid-cols-2 lg:grid-cols-3">
            {/* จอมือถือตารางเป็นรายการ ไม่มีหัวคอลัมน์ให้กดเรียง */}
            <div className="sm:hidden">
              <Field label="เรียงตาม">
                <Select
                  value={sortBy ? `${sortBy.id}:${sortBy.descending ? 'desc' : 'asc'}` : NO_SORT}
                  onValueChange={(v) => {
                    const [id = '', direction] = v.split(':');
                    setSortBy(v === NO_SORT ? null : { id, descending: direction === 'desc' });
                  }}
                  options={[
                    { value: NO_SORT, label: 'ลำดับปกติ' },
                    ...columns.flatMap((c) => [
                      { value: `${c.id}:asc`, label: `${c.header} น้อยไปมาก` },
                      { value: `${c.id}:desc`, label: `${c.header} มากไปน้อย` },
                    ]),
                  ]}
                />
              </Field>
            </div>
            {columns.map((c) => (
              <Field key={c.id} label={c.header}>
                <Combobox
                  multiple
                  placeholder="ทั้งหมด"
                  emptyText="ไม่พบตัวเลือกนี้"
                  value={picked[c.id] ?? []}
                  onValueChange={(texts) => pick(c.id, texts)}
                  options={textsIn(rows, c, picked[c.id]).map((t) => ({ value: t, label: t }))}
                />
              </Field>
            ))}
          </div>
        )}
      </section>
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
