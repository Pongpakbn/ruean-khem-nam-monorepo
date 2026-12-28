'use client';
import { DropdownMenu as M } from 'radix-ui';
// DropdownMenu — a list of actions or options opened from a trigger (menu button pattern).
// Radix: arrow keys, typeahead, Home/End, Esc returns focus; checkbox and radio items announce state.
import type { ComponentProps, ReactNode } from 'react';
import { CheckIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';

export const DropdownMenu = M.Root;
export const DropdownMenuTrigger = M.Trigger;
export const DropdownMenuGroup = M.Group;
export const DropdownMenuRadioGroup = M.RadioGroup;

export function DropdownMenuContent({
  className,
  sideOffset = 4,
  align = 'start',
  ...props
}: ComponentProps<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content
        data-slot="dropdown-menu"
        sideOffset={sideOffset}
        align={align}
        collisionPadding={8}
        className={cn(
          'wds-anim-pop z-dropdown min-w-[max(var(--radix-dropdown-menu-trigger-width),12rem)] max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto',
          'rounded-container-sm border border-border-subtle bg-surface-overlay p-inset-xs text-text-primary shadow-overlay',
          className,
        )}
        {...props}
      />
    </M.Portal>
  );
}

const item =
  'relative flex min-h-control-sm cursor-default select-none items-center gap-inline-sm rounded-control-sm px-inline-md py-inset-xs text-body-md outline-none pointer-coarse:min-h-touch-target data-[highlighted]:bg-interactive-hover data-[disabled]:text-disabled-foreground';

export interface DropdownMenuItemProps extends ComponentProps<typeof M.Item> {
  icon?: ReactNode;
  /** Keyboard shortcut hint, e.g. "⌘D". Visual only. */
  shortcut?: string;
  /** Destructive action: danger color. Confirm it in a Modal. */
  destructive?: boolean;
}

export function DropdownMenuItem({
  icon,
  shortcut,
  destructive,
  className,
  children,
  ...props
}: DropdownMenuItemProps) {
  return (
    <M.Item
      className={cn(
        item,
        destructive &&
          'text-feedback-danger-foreground data-[highlighted]:bg-feedback-danger-background',
        className,
      )}
      {...props}
    >
      {icon && (
        <span
          className={cn(
            'inline-flex [&_svg]:size-icon-sm!',
            destructive ? 'text-feedback-danger-icon' : 'text-text-secondary',
          )}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate whitespace-nowrap">{children}</span>
      {shortcut && (
        <span
          aria-hidden="true"
          className="ms-auto ps-inline-md font-mono text-caption text-text-muted"
        >
          {shortcut}
        </span>
      )}
    </M.Item>
  );
}

export function DropdownMenuCheckboxItem({
  className,
  children,
  ...props
}: ComponentProps<typeof M.CheckboxItem>) {
  return (
    <M.CheckboxItem className={cn(item, 'ps-inset-xl', className)} {...props}>
      <M.ItemIndicator className="absolute start-inline-sm inline-flex">
        <CheckIcon size="sm" />
      </M.ItemIndicator>
      {children}
    </M.CheckboxItem>
  );
}

export function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: ComponentProps<typeof M.RadioItem>) {
  return (
    <M.RadioItem className={cn(item, 'ps-inset-xl', className)} {...props}>
      <M.ItemIndicator className="absolute start-inline-md inline-flex">
        <span className="size-inline-sm rounded-pill bg-current" />
      </M.ItemIndicator>
      {children}
    </M.RadioItem>
  );
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof M.Label>) {
  return (
    <M.Label
      className={cn(
        'px-inline-md pb-inset-xs pt-inset-sm text-label-sm text-text-secondary',
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof M.Separator>) {
  return <M.Separator className={cn('my-stack-xs h-px bg-border-subtle', className)} {...props} />;
}
