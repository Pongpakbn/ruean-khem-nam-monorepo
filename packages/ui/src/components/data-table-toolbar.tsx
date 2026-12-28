'use client';
// DataTableToolbar — contract: docs/architecture/05 §DataTableToolbar. The row above a table: a search field with a
// clear button, filter dropdowns, and actions at the end, the same everywhere. It owns no state: the product holds the
// values and filters its rows (or hands them to a server), so it works with DataTable and with Table primitives.
import { type ReactNode, useId, useState } from 'react';
import { useWdsI18n } from '../i18n/provider.tsx';
import { FilterIcon, SearchIcon, XIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';
import { Button } from './button.tsx';
import { IconButton } from './icon-button.tsx';
import { Input } from './input.tsx';
import { Select, type SelectOption } from './select.tsx';
import { Tag } from './tag.tsx';

export interface DataTableToolbarSearch {
  value: string;
  onChange: (value: string) => void;
  /** Names the field for assistive tech (also the placeholder unless `placeholder` is set). */
  label: string;
  placeholder?: string;
}

export interface DataTableToolbarFilter {
  /** Stable key. */
  id: string;
  /** Names the dropdown. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
}

/** A filter that is on right now, shown as a removable tag under the toolbar. */
export interface DataTableToolbarActiveFilter {
  id: string;
  /** What the tag says, e.g. "Status: Paid". */
  label: string;
  onRemove: () => void;
}

export interface DataTableToolbarProps {
  search?: DataTableToolbarSearch;
  filters?: readonly DataTableToolbarFilter[];
  /** End side: add button, export, view options. */
  actions?: ReactNode;
  /** Filters that are on. Each shows as a removable tag under the toolbar. */
  activeFilters?: readonly DataTableToolbarActiveFilter[];
  /** Clears every filter. A "Clear all filters" button shows beside the tags while any is active. */
  onResetFilters?: () => void;
  /** On narrow screens, fold the filter dropdowns behind a "Filters" button (with a count of the active ones) instead of filling the row. */
  foldFilters?: boolean;
  /** Names the toolbar region (default "Table tools"). */
  label?: string;
  className?: string;
}

export function DataTableToolbar({
  search,
  filters,
  actions,
  activeFilters,
  onResetFilters,
  foldFilters,
  label,
  className,
}: DataTableToolbarProps) {
  const { t } = useWdsI18n();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const hasFilters = !!filters?.length;
  const folded = foldFilters && hasFilters;
  const active = activeFilters ?? [];
  return (
    <div
      data-slot="data-table-toolbar"
      role="search"
      aria-label={label ?? t.tableTools}
      className={cn('flex flex-col gap-inline-sm', className)}
    >
      <div className="flex flex-wrap items-center gap-inline-sm">
        {search && (
          <div className="w-full min-w-0 flex-1 sm:max-w-(--wds-size-sidebar)">
            <Input
              aria-label={search.label}
              placeholder={search.placeholder ?? search.label}
              value={search.value}
              onChange={(e) => search.onChange(e.target.value)}
              prefix={<SearchIcon size="sm" />}
              suffix={
                search.value ? (
                  <IconButton
                    label={t.clearSearch}
                    icon={<XIcon />}
                    size="sm"
                    variant="ghost"
                    tooltip={false}
                    onClick={() => search.onChange('')}
                  />
                ) : undefined
              }
            />
          </div>
        )}
        {folded && (
          <Button
            type="button"
            variant="secondary"
            data-slot="data-table-toolbar-filters-toggle"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((v) => !v)}
            className="sm:hidden"
          >
            <FilterIcon size="sm" aria-hidden="true" />
            {t.filters}
            {active.length > 0 && <span className="tabular-nums">({active.length})</span>}
          </Button>
        )}
        {hasFilters && (
          <div
            id={panelId}
            data-slot="data-table-toolbar-filters"
            className={cn(
              folded
                ? open
                  ? 'flex w-full flex-wrap items-center gap-inline-sm sm:contents'
                  : 'hidden sm:contents'
                : 'contents',
            )}
          >
            {filters.map((f) => (
              <div key={f.id} data-slot="data-table-toolbar-filter" className="w-full sm:w-48">
                <Select
                  aria-label={f.label}
                  value={f.value}
                  onValueChange={f.onChange}
                  options={f.options}
                  placeholder={f.placeholder ?? f.label}
                />
              </div>
            ))}
          </div>
        )}
        {actions && <div className="ms-auto flex items-center gap-inline-sm">{actions}</div>}
      </div>
      {active.length > 0 && (
        <ul
          data-slot="data-table-toolbar-active"
          className="flex flex-wrap items-center gap-inline-xs"
        >
          {active.map((f) => (
            <li key={f.id}>
              <Tag size="sm" onRemove={f.onRemove}>
                {f.label}
              </Tag>
            </li>
          ))}
          {onResetFilters && (
            <li>
              <Button type="button" variant="ghost" size="sm" onClick={onResetFilters}>
                {t.clearAllFilters}
              </Button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
