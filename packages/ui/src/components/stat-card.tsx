// StatCard / StatGrid — contract: docs/architecture/05 §StatCard. The summary-number card of an overview page:
// icon tile + label, the value, an optional hint. Same anatomy everywhere so a row of cards lines up.
// `tone="inverse"` is the single hero card of a view. Loading swaps the text for skeletons in the same lines.
// Server-component safe (no hooks).
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import { Skeleton } from './skeleton.tsx';

export interface StatCardProps extends Omit<ComponentProps<'div'>, 'children' | 'title'> {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  /** Icon in a small tile before the label. Decorative: the label names the card. */
  icon?: ReactNode;
  /** Small tag after the label, e.g. a "Sample" status badge. */
  badge?: ReactNode;
  /** `inverse` is the one hero card of a view. */
  tone?: 'default' | 'inverse';
  loading?: boolean;
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  badge,
  tone = 'default',
  loading = false,
  className,
  ...props
}: StatCardProps) {
  const inverse = tone === 'inverse';
  // Skeleton blocks are drawn with background-subtle, which vanishes on the inverse surface.
  const skeleton = inverse ? '[&_[data-slot=skeleton]_span_span]:bg-text-inverse/20' : undefined;
  return (
    <div
      data-slot="stat-card"
      data-tone={tone}
      className={cn(
        'flex min-w-0 flex-col justify-between gap-stack-xs rounded-(--wds-card-radius) border p-(--wds-card-padding-md)',
        inverse
          ? 'border-transparent bg-surface-inverse text-text-inverse'
          : 'border-(--wds-card-border) bg-(--wds-card-background) text-text-primary',
        className,
      )}
      {...props}
    >
      <div className="flex flex-col gap-stack-xs">
        <p
          className={cn(
            'flex flex-wrap items-center gap-inline-sm text-body-sm',
            inverse ? 'text-text-inverse/70' : 'text-text-secondary',
          )}
        >
          {icon ? (
            <span
              aria-hidden="true"
              className={cn(
                'flex size-icon-xl shrink-0 items-center justify-center rounded-control-sm [&_svg]:size-icon-md',
                inverse ? 'bg-text-inverse/10' : 'bg-background-subtle text-text-primary',
              )}
            >
              {icon}
            </span>
          ) : null}
          {label}
          {badge}
        </p>
        <div className="min-w-0 break-words text-heading-md tabular-nums sm:text-heading-lg">
          {loading ? (
            <Skeleton textClass="text-heading-lg" className={cn('w-32', skeleton)} />
          ) : (
            value
          )}
        </div>
      </div>
      {hint || loading ? (
        <div
          className={cn('text-caption', inverse ? 'text-text-inverse/70' : 'text-text-secondary')}
        >
          {loading ? <Skeleton textClass="text-caption" className={cn('w-40', skeleton)} /> : hint}
        </div>
      ) : null}
    </div>
  );
}

const gridColumns = {
  4: 'grid grid-cols-2 gap-inline-md xl:grid-cols-4',
  3: 'grid grid-cols-2 gap-inline-md sm:grid-cols-3 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1',
  2: 'grid grid-cols-1 gap-inline-md sm:grid-cols-2',
} as const;

export interface StatGridProps extends ComponentProps<'section'> {
  /** 3 (default): three across from sm; phones two across with an odd last card spanning both. 4: two across, four from xl. 2: one on phones, two from sm. */
  columns?: 2 | 3 | 4;
}

/** The row of StatCards at the top of a page. Name it with `aria-label` so it is a labelled region. */
export function StatGrid({ columns = 3, className, ...props }: StatGridProps) {
  return (
    <section data-slot="stat-grid" className={cn(gridColumns[columns], className)} {...props} />
  );
}
