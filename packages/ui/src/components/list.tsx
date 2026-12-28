// List + ListItem — contract: docs/architecture/05 §ListItem. Rows for settings, menus, mobile lists.
// One focusable element per row: a link (href) or button (onClick) covering the row, OR a trailing
// control (Switch, IconButton) that is the interactive part. Never both. Server-component safe.
import type { ComponentProps, ReactNode } from 'react';
import { ChevronRightIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';
import { type LinkComponent, NavLink } from './nav-shared.tsx';

export interface ListProps extends ComponentProps<'ul'> {
  /** Divider lines between rows. */
  divided?: boolean;
}

export function List({ divided = true, className, ...props }: ListProps) {
  return (
    <ul
      role="list"
      data-slot="list"
      className={cn(
        'm-0 flex list-none flex-col p-0',
        divided && '[&>li+li]:border-t [&>li+li]:border-border-subtle',
        className,
      )}
      {...props}
    />
  );
}

export interface ListItemProps {
  title: ReactNode;
  description?: ReactNode;
  /** Icon, avatar or checkbox at the start. */
  leading?: ReactNode;
  /** Secondary text at the end (value, date, count). */
  meta?: ReactNode;
  /** A control at the end (Switch, IconButton). Makes the control the interactive element. */
  trailing?: ReactNode;
  /** Whole row is a link. */
  href?: string;
  linkAs?: LinkComponent;
  /** Whole row is a button. */
  onClick?: () => void;
  /** Show a chevron (default true for links). */
  chevron?: boolean;
  /** The current page in a navigation list: aria-current="page". */
  current?: boolean;
  disabled?: boolean;
  className?: string;
}

const row =
  'flex w-full items-center gap-inline-md px-inline-md py-inset-sm text-start min-h-control-lg pointer-coarse:min-h-touch-target';

export function ListItem({
  title,
  description,
  leading,
  meta,
  trailing,
  href,
  linkAs,
  onClick,
  chevron,
  current,
  disabled,
  className,
}: ListItemProps) {
  const body = (
    <>
      {leading && (
        <span className="flex shrink-0 items-center text-text-secondary [&>svg]:size-icon-md!">
          {leading}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn(
            'truncate text-body-md',
            disabled ? 'text-disabled-foreground' : 'text-text-primary',
          )}
        >
          {title}
        </span>
        {description && (
          <span
            className={cn(
              'text-body-sm',
              disabled ? 'text-disabled-foreground' : 'text-text-secondary',
            )}
          >
            {description}
          </span>
        )}
      </span>
      {meta && (
        <span className="shrink-0 text-body-sm text-text-secondary tabular-nums">{meta}</span>
      )}
    </>
  );
  const interactive = cn(
    row,
    'wds-focus-ring rounded-control-md transition-colors duration-fast hover:bg-interactive-hover active:bg-interactive-pressed',
    current &&
      'bg-interactive-selected text-interactive-selected-foreground hover:bg-interactive-selected-hover',
    disabled &&
      'pointer-events-none cursor-not-allowed text-disabled-foreground hover:bg-transparent active:bg-transparent',
  );

  return (
    <li data-slot="list-item" className={className}>
      {href ? (
        <NavLink
          as={linkAs}
          href={href}
          aria-current={current ? 'page' : undefined}
          aria-disabled={disabled || undefined}
          tabIndex={disabled ? -1 : undefined}
          onClick={(e) => {
            if (disabled) {
              e.preventDefault();
              return;
            }
            onClick?.();
          }}
          className={interactive}
        >
          {body}
          {(chevron ?? true) && (
            <ChevronRightIcon size="sm" className="shrink-0 text-text-secondary" />
          )}
        </NavLink>
      ) : onClick ? (
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-current={current ? 'page' : undefined}
          className={interactive}
        >
          {body}
          {chevron && <ChevronRightIcon size="sm" className="shrink-0 text-text-secondary" />}
        </button>
      ) : (
        <div className={cn(row, disabled && 'text-disabled-foreground')}>
          {body}
          {trailing && <span className="flex shrink-0 items-center">{trailing}</span>}
        </div>
      )}
    </li>
  );
}
