'use client';
import { cva } from 'class-variance-authority';
import { ToggleGroup } from 'radix-ui';
// SegmentedControl: pick exactly one of 2-5 short, mutually exclusive options that change a setting
// or a view of the same content (list/grid, sort order, density). Radix ToggleGroup (single): one Tab
// stop, arrow keys move between options, the selected option cannot be cleared.
// For switching between panels of content use Tabs; for a form answer among many options use RadioGroup/Select.
import { type ReactNode, useState } from 'react';
import { cn } from '../lib/cn.ts';
import { type LinkComponent, NavLink } from './nav-shared.tsx';

export interface SegmentedControlOption<T extends string = string> {
  value: T;
  label: ReactNode;
  /** Optional count shown after the label (e.g. list size). */
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string = string> {
  options: SegmentedControlOption<T>[];
  value?: T;
  defaultValue?: T;
  onValueChange?: (value: T) => void;
  /** Accessible name of the group (required: there is no visible legend). */
  'aria-label': string;
  size?: 'sm' | 'md';
  /** subtle = raised segment on a tinted track; solid = filled primary segment. */
  variant?: 'subtle' | 'solid';
  /** Pill-shaped track and segments instead of control radius. */
  pill?: boolean;
  /** Segments share the width equally and the control fills its container. */
  fullWidth?: boolean;
  /** More options than fit (e.g. 6+ languages): the track scrolls horizontally instead of overflowing; segments don't shrink. */
  scrollable?: boolean;
  disabled?: boolean;
  className?: string;
}

const track = cva('items-center gap-inline-xs p-inline-xs', {
  variants: {
    variant: {
      subtle: 'bg-background-subtle',
      solid: 'border border-border-subtle bg-surface-card',
    },
    pill: { true: 'rounded-pill', false: 'rounded-control-md' },
    fullWidth: { true: 'flex w-full', false: 'inline-flex' },
    scrollable: { true: 'max-w-full overflow-x-auto overflow-y-hidden', false: '' },
  },
});

const segment = cva(
  [
    'wds-focus-ring inline-flex min-w-0 items-center justify-center gap-inline-xs whitespace-nowrap text-label-md',
    'transition-[color,background-color,border-color,box-shadow] duration-fast ease-standard text-text-secondary hover:text-text-primary',
    'disabled:cursor-not-allowed disabled:text-disabled-foreground disabled:hover:text-disabled-foreground',
  ],
  {
    variants: {
      size: { sm: 'h-control-sm px-inline-md', md: 'h-control-md px-inline-lg' },
      pill: { true: 'rounded-pill', false: 'rounded-control-sm' },
      variant: {
        // The border carries the selection (1.4.11, 3:1 against the track): the fill is ~1.1-1.2:1 and the shadow is
        // invisible in dark mode. Every segment reserves the 1px so selecting one does not shift the others.
        subtle:
          'border border-transparent data-[state=on]:border-border-strong data-[state=on]:bg-surface-card dark:data-[state=on]:bg-surface-overlay data-[state=on]:text-text-primary data-[state=on]:shadow-raised',
        solid:
          'data-[state=on]:bg-action-primary-default data-[state=on]:text-action-primary-foreground data-[state=on]:hover:text-action-primary-foreground',
      },
      fullWidth: { true: 'flex-1', false: '' },
      scrollable: { true: 'shrink-0', false: '' },
    },
  },
);

export function SegmentedControl<T extends string = string>({
  options,
  value,
  defaultValue,
  onValueChange,
  size = 'md',
  variant = 'subtle',
  pill = false,
  fullWidth = false,
  scrollable = false,
  disabled,
  className,
  ...aria
}: SegmentedControlProps<T>) {
  // Always controlled underneath: Radix would clear its own state when the pressed item is pressed again.
  const [inner, setInner] = useState<T | undefined>(defaultValue);
  const current = value ?? inner;
  return (
    <ToggleGroup.Root
      type="single"
      data-slot="segmented-control"
      aria-label={aria['aria-label']}
      value={current ?? ''}
      // Radix reports '' when the pressed item is pressed again; a segmented control always has a selection.
      onValueChange={(v) => {
        if (!v) return;
        if (value === undefined) setInner(v as T);
        onValueChange?.(v as T);
      }}
      disabled={disabled}
      className={cn(track({ variant, pill, fullWidth, scrollable }), className)}
    >
      {options.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          disabled={o.disabled}
          data-slot="segmented-control-item"
          className={segment({ size, pill, variant, fullWidth, scrollable })}
        >
          {o.icon}
          {o.label}
          {o.count !== undefined && <span className="tabular-nums opacity-70">{o.count}</span>}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

export interface SegmentedNavItem {
  href: string;
  label: ReactNode;
  icon?: ReactNode;
  count?: number;
  /** The current page: sets aria-current="page" and the selected look. */
  current?: boolean;
}

export interface SegmentedNavProps {
  items: SegmentedNavItem[];
  /** Accessible name of the navigation landmark. */
  'aria-label': string;
  /** Your router's link (e.g. next/link) so navigation is client-side. Defaults to <a>. */
  linkAs?: LinkComponent;
  size?: 'sm' | 'md';
  variant?: 'subtle' | 'solid';
  pill?: boolean;
  fullWidth?: boolean;
  scrollable?: boolean;
  className?: string;
}

/**
 * SegmentedNav: the SegmentedControl look for a switch between sibling pages (e.g. /expenses and /incomes).
 * Each option is a link, the current one carries aria-current="page", and Tab moves through the links:
 * it navigates, so it is not a radio group. Use SegmentedControl when the choice changes a view in place.
 */
export function SegmentedNav({
  items,
  linkAs,
  size = 'md',
  variant = 'subtle',
  pill = false,
  fullWidth = false,
  scrollable = false,
  className,
  ...aria
}: SegmentedNavProps) {
  return (
    <nav
      data-slot="segmented-nav"
      aria-label={aria['aria-label']}
      className={cn(track({ variant, pill, fullWidth, scrollable }), className)}
    >
      {items.map((item) => (
        <NavLink
          key={item.href}
          as={linkAs}
          href={item.href}
          aria-current={item.current ? 'page' : undefined}
          // Same selected styling as SegmentedControl, which keys off Radix's data-state.
          data-state={item.current ? 'on' : 'off'}
          className={segment({ size, pill, variant, fullWidth, scrollable })}
        >
          {item.icon}
          {item.label}
          {item.count !== undefined && (
            <span className="tabular-nums opacity-70">{item.count}</span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
