'use client';
// Tag — contract: docs/architecture/05 §Tag. An interactive label: filter chip (toggle, aria-pressed)
// or removable selection (with a labelled remove button). For read-only status use Badge.
import type { ReactNode } from 'react';
import { format, useWdsI18n } from '../i18n/provider.tsx';
import { CheckIcon, XIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';

export interface TagProps {
  children: ReactNode;
  /** Filter-chip mode: renders a toggle button with aria-pressed. */
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  /** Removable mode: adds a remove button. */
  onRemove?: () => void;
  /** Accessible text for the remove button when children isn't plain text. */
  removeLabel?: string;
  icon?: ReactNode;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}

const sizes = {
  sm: 'h-icon-lg gap-inline-xs px-inline-sm text-label-sm',
  md: 'h-control-sm gap-inline-xs px-inline-md text-label-md',
} as const;
const base =
  'inline-flex shrink-0 items-center whitespace-nowrap rounded-pill border transition-colors duration-fast';

export function Tag({
  children,
  selected = false,
  onSelectedChange,
  onRemove,
  removeLabel,
  icon,
  size = 'md',
  disabled,
  className,
}: TagProps) {
  const { t } = useWdsI18n();
  const tone = selected
    ? 'border-transparent bg-interactive-selected text-interactive-selected-foreground'
    : 'border-border-default bg-surface-card text-text-primary';

  if (onSelectedChange) {
    return (
      <button
        type="button"
        data-slot="tag"
        aria-pressed={selected}
        disabled={disabled}
        onClick={() => onSelectedChange(!selected)}
        className={cn(
          base,
          sizes[size],
          tone,
          'wds-focus-ring hover:bg-interactive-hover disabled:cursor-not-allowed disabled:text-disabled-foreground',
          selected && 'hover:bg-interactive-selected-hover',
          className,
        )}
      >
        {selected ? <CheckIcon size="sm" /> : icon}
        {children}
      </button>
    );
  }

  const label = (removeLabel ?? (typeof children === 'string' ? children : '')).trim();
  const removeAriaLabel = label ? format(t.remove, { label }) : t.close;
  return (
    <span
      data-slot="tag"
      className={cn(
        base,
        sizes[size],
        tone,
        onRemove && 'pe-inset-xs',
        disabled && 'text-disabled-foreground',
        className,
      )}
    >
      {icon}
      {children}
      {onRemove && (
        <button
          type="button"
          aria-label={removeAriaLabel}
          disabled={disabled}
          onClick={onRemove}
          className="wds-focus-ring -me-(--wds-space-inline-xs) inline-flex size-icon-lg items-center justify-center rounded-pill text-text-secondary hover:bg-interactive-hover hover:text-text-primary disabled:cursor-not-allowed"
        >
          <XIcon size="sm" />
        </button>
      )}
    </span>
  );
}
