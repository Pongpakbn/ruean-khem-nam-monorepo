'use client';
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type RowSelectionState,
  type SortingState,
  useReactTable,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
// DataTable — contract: docs/architecture/05 §Table. TanStack Table for state, WDS for markup/styling.
//   - semantic <table> with a required <caption>, <th scope>, and aria-sort on sorted columns,
//   - sortable headers are buttons (keyboard + screen reader), selection uses real checkboxes,
//   - pagination (client-side) or `virtualize` for long lists (not both),
//   - below the `sm` breakpoint the table becomes a list of label/value cards (tables don't fit phones).
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { format, useWdsI18n } from '../i18n/provider.tsx';
import { ArrowLeftIcon, ArrowRightIcon, ChevronDownIcon, ChevronUpIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';
import { Button } from './button.tsx';
import { Checkbox } from './checkbox.tsx';
import { EmptyState } from './empty-state.tsx';

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    /** Right-align (numbers, amounts). */
    numeric?: boolean;
    /** Hide this column in the mobile list view. */
    hideOnMobile?: boolean;
    /** Row actions (e.g. an ActionMenu): beside the row title in the mobile list view, without a visible label. */
    rowActions?: boolean;
  }
}

export interface DataTableProps<T> {
  /** Required: names the table for assistive tech. */
  caption: string;
  /** Show the caption visibly (default: visually hidden, still read by screen readers). */
  captionVisible?: boolean;
  data: T[];
  /** TanStack column defs. Use string `header`s: they label cells in the mobile view. */
  columns: ColumnDef<T, any>[];
  getRowId: (row: T) => string;
  /** Text label for a row, used in "Select row {label}". */
  getRowLabel?: (row: T) => string;
  sortable?: boolean;
  initialSorting?: SortingState;
  selectable?: boolean;
  selectedIds?: string[];
  onSelectedIdsChange?: (ids: string[]) => void;
  /** Rows per page. Omit for no pagination. */
  pageSize?: number;
  /** Render only visible rows (fixed `height` px scroll area). For hundreds+ of rows. */
  virtualize?: boolean;
  /** Scroll-area height in px when virtualizing (default 400). */
  height?: number;
  /** Estimated row height in px when virtualizing (default 48). */
  rowHeight?: number;
  /** Replace the default empty state. */
  empty?: ReactNode;
  /** Toolbar slot above the table (filters, bulk actions). */
  toolbar?: ReactNode;
  className?: string;
}

function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 40rem)');
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);
  return mobile;
}

export function DataTable<T>({
  caption,
  captionVisible = false,
  data,
  columns,
  getRowId,
  getRowLabel,
  sortable = true,
  initialSorting = [],
  selectable = false,
  selectedIds,
  onSelectedIdsChange,
  pageSize,
  virtualize = false,
  height = 400,
  rowHeight = 48,
  empty,
  toolbar,
  className,
}: DataTableProps<T>) {
  const { t } = useWdsI18n();
  const mobile = useIsMobile();
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [innerSel, setInnerSel] = useState<RowSelectionState>({});
  const rowSelection: RowSelectionState = useMemo(
    () => (selectedIds ? Object.fromEntries(selectedIds.map((id) => [id, true])) : innerSel),
    [selectedIds, innerSel],
  );

  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: { sorting, rowSelection },
    enableSorting: sortable,
    enableRowSelection: selectable,
    onSortingChange: setSorting,
    onRowSelectionChange: (updater) => {
      const next = typeof updater === 'function' ? updater(rowSelection) : updater;
      if (!selectedIds) setInnerSel(next);
      onSelectedIdsChange?.(Object.keys(next).filter((k) => next[k]));
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    ...(pageSize && !virtualize
      ? {
          getPaginationRowModel: getPaginationRowModel(),
          initialState: { pagination: { pageSize } },
        }
      : {}),
  });

  useEffect(() => {
    if (pageSize && !virtualize && table.getState().pagination.pageSize !== pageSize) {
      table.setPageSize(pageSize);
    }
  }, [pageSize, virtualize, table]);

  const rows = table.getRowModel().rows;
  const headers = table.getHeaderGroups()[0]!.headers;
  const currentRowIds = useMemo(() => new Set(data.map(getRowId)), [data, getRowId]);
  const selectedCount = Object.entries(rowSelection).filter(
    ([id, on]) => on && currentRowIds.has(id),
  ).length;
  const labelOf = (row: (typeof rows)[number]) => getRowLabel?.(row.original) ?? row.id;

  const scrollRef = useRef<HTMLDivElement>(null);
  const virt = useVirtualizer({
    count: virtualize ? rows.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: 8,
  });

  const colCount = headers.length + (selectable ? 1 : 0);
  const th =
    'px-(--wds-table-cell-padding-inline) py-inset-sm text-label-md text-(--wds-table-header-foreground)';

  const selectCell = (row: (typeof rows)[number]) => (
    <Checkbox
      label={<span className="sr-only">{format(t.selectRow, { label: labelOf(row) })}</span>}
      checked={row.getIsSelected()}
      onCheckedChange={(v) => row.toggleSelected(v === true)}
      className="min-h-0"
    />
  );

  const renderRow = (row: (typeof rows)[number], style?: React.CSSProperties, index?: number) => (
    <tr
      key={row.id}
      data-index={index}
      aria-rowindex={virtualize && index !== undefined ? index + 2 : undefined}
      style={style}
      aria-selected={selectable ? row.getIsSelected() : undefined}
      className="h-(--wds-table-row-height) border-b border-(--wds-table-border) data-[selected=true]:bg-(--wds-table-row-selected) hover:bg-(--wds-table-row-hover)"
      data-selected={row.getIsSelected() || undefined}
    >
      {selectable && <td className="w-icon-lg px-inline-md py-inset-xs">{selectCell(row)}</td>}
      {row.getVisibleCells().map((cell, i) => {
        const Cell = i === 0 ? 'th' : 'td';
        return (
          <Cell
            key={cell.id}
            {...(i === 0 ? { scope: 'row' as const } : {})}
            className={cn(
              'px-(--wds-table-cell-padding-inline) py-(--wds-table-cell-padding-block) text-body-md text-text-primary',
              i === 0 && 'text-start text-label-lg',
              cell.column.columnDef.meta?.numeric && 'text-end tabular-nums',
            )}
          >
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </Cell>
        );
      })}
    </tr>
  );

  const body = !rows.length ? (
    <div className="p-inset-lg">{empty ?? <EmptyState title={t.noRows} />}</div>
  ) : mobile ? (
    <ul role="list" className="m-0 flex list-none flex-col p-0" aria-label={caption}>
      {rows.map((row) => {
        const shown = row.getVisibleCells().filter((c) => !c.column.columnDef.meta?.hideOnMobile);
        const actions = shown.filter((c) => c.column.columnDef.meta?.rowActions);
        const [title, ...details] = shown.filter((c) => !c.column.columnDef.meta?.rowActions);
        return (
          <li
            key={row.id}
            className="flex flex-col gap-stack-xs border-b border-border-subtle px-inset-md py-inset-sm"
          >
            <div className="flex items-center gap-inline-sm">
              {selectable && selectCell(row)}
              {title && (
                <span className="min-w-0 flex-1 text-label-lg text-text-primary">
                  {flexRender(title.column.columnDef.cell, title.getContext())}
                </span>
              )}
              {actions.map((cell) => (
                <span key={cell.id} className="shrink-0">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </span>
              ))}
            </div>
            {details.length > 0 && (
              <div className="grid grid-cols-2 gap-x-inline-md gap-y-stack-xs">
                {details.map((cell) => (
                  // Wraps, so a value too long for half the width goes under its label.
                  <div
                    key={cell.id}
                    className="flex min-w-0 flex-wrap items-baseline gap-x-inline-sm"
                  >
                    <span className="text-label-sm text-text-secondary">
                      {typeof cell.column.columnDef.header === 'string'
                        ? cell.column.columnDef.header
                        : cell.column.id}
                    </span>
                    <span className="min-w-0 text-body-sm text-text-primary tabular-nums">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  ) : (
    <div
      ref={scrollRef}
      className="overflow-auto"
      style={virtualize ? { maxHeight: height } : undefined}
      {...(virtualize ? { tabIndex: 0, role: 'region', 'aria-label': caption } : {})}
    >
      <table
        className="w-full border-collapse text-start"
        {...(virtualize ? { 'aria-rowcount': rows.length + 1 } : {})}
      >
        <caption
          className={
            captionVisible ? 'p-inset-md text-start text-label-lg text-text-primary' : 'sr-only'
          }
        >
          {caption}
        </caption>
        <thead
          className={cn(
            'border-b border-(--wds-table-border-strong) bg-(--wds-table-header-background)',
            virtualize && 'sticky top-0 z-sticky',
          )}
        >
          <tr aria-rowindex={virtualize ? 1 : undefined}>
            {selectable && (
              <th scope="col" className="w-icon-lg px-inline-md py-inset-sm">
                <Checkbox
                  label={<span className="sr-only">{t.selectAllRows}</span>}
                  checked={
                    table.getIsAllRowsSelected()
                      ? true
                      : table.getIsSomeRowsSelected()
                        ? 'indeterminate'
                        : false
                  }
                  onCheckedChange={(v) => table.toggleAllRowsSelected(v === true)}
                  className="min-h-0"
                />
              </th>
            )}
            {headers.map((h) => {
              const sorted = h.column.getIsSorted();
              const canSort = h.column.getCanSort();
              const label =
                typeof h.column.columnDef.header === 'string'
                  ? h.column.columnDef.header
                  : h.column.id;
              return (
                <th
                  key={h.id}
                  scope="col"
                  aria-sort={
                    sorted === 'asc'
                      ? 'ascending'
                      : sorted === 'desc'
                        ? 'descending'
                        : canSort
                          ? 'none'
                          : undefined
                  }
                  className={cn(th, 'text-start', h.column.columnDef.meta?.numeric && 'text-end')}
                >
                  {canSort ? (
                    <button
                      type="button"
                      onClick={h.column.getToggleSortingHandler()}
                      aria-label={format(t.sortBy, { label })}
                      className="wds-focus-ring inline-flex items-center gap-inline-xs rounded-control-sm text-label-md hover:text-text-primary"
                    >
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      <span aria-hidden="true" className="flex size-icon-sm items-center">
                        {sorted === 'asc' ? (
                          <ChevronUpIcon size="sm" />
                        ) : sorted === 'desc' ? (
                          <ChevronDownIcon size="sm" />
                        ) : null}
                      </span>
                    </button>
                  ) : (
                    flexRender(h.column.columnDef.header, h.getContext())
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {virtualize ? (
            <>
              {virt.getVirtualItems()[0] && virt.getVirtualItems()[0]!.start > 0 && (
                <tr aria-hidden="true">
                  <td
                    colSpan={colCount}
                    style={{ height: virt.getVirtualItems()[0]!.start, padding: 0 }}
                  />
                </tr>
              )}
              {virt.getVirtualItems().map((v) => renderRow(rows[v.index]!, undefined, v.index))}
              {virt.getVirtualItems().length > 0 && (
                <tr aria-hidden="true">
                  <td
                    colSpan={colCount}
                    style={{
                      height: virt.getTotalSize() - virt.getVirtualItems().at(-1)!.end,
                      padding: 0,
                    }}
                  />
                </tr>
              )}
            </>
          ) : (
            rows.map((row) => renderRow(row))
          )}
        </tbody>
      </table>
    </div>
  );

  const paged = Boolean(pageSize) && !virtualize;
  return (
    <div
      data-slot="data-table"
      className={cn(
        'flex flex-col overflow-hidden rounded-(--wds-table-radius) border border-(--wds-table-border) bg-surface-card',
        className,
      )}
    >
      {(toolbar || selectedCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-stack-sm border-b border-(--wds-table-border) p-inset-sm">
          <div className="flex flex-wrap items-center gap-inline-sm">{toolbar}</div>
          {selectable && (
            <p role="status" className="text-body-sm text-text-secondary">
              {selectedCount > 0 ? format(t.rowsSelected, { count: selectedCount }) : ''}
            </p>
          )}
        </div>
      )}
      {/* Keep the live region mounted so the first selection is announced even without a toolbar. */}
      {selectable && !toolbar && selectedCount === 0 && <p role="status" className="sr-only" />}
      {body}
      {paged && table.getPageCount() > 1 && (
        <nav
          aria-label={caption}
          className="flex items-center justify-between gap-inline-md p-inset-sm"
        >
          <span aria-live="polite" className="text-body-sm text-text-secondary tabular-nums">
            {format(t.pageOf, {
              page: table.getState().pagination.pageIndex + 1,
              total: table.getPageCount(),
            })}
          </span>
          <div className="flex gap-inline-xs">
            <Button
              variant="secondary"
              size="sm"
              aria-label={t.previousPage}
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              <ArrowLeftIcon size="sm" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              aria-label={t.nextPage}
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              <ArrowRightIcon size="sm" />
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}
