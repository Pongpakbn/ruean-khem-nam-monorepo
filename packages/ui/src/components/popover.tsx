'use client';
import { Popover as P } from 'radix-ui';
// Popover — contract: docs/architecture/05 §Popover. Non-modal floating panel with interactive content,
// anchored to a trigger. Radix: aria-expanded/controls on the trigger, Esc closes and returns focus,
// collision-aware placement. Portalled, so it takes the theme from <html data-brand data-theme>.
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export const PopoverAnchor = P.Anchor;
export const PopoverClose = P.Close;

export function PopoverContent({
  className,
  sideOffset = 6,
  align = 'center',
  ...props
}: ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content
        data-slot="popover"
        sideOffset={sideOffset}
        align={align}
        collisionPadding={8}
        className={cn(
          'wds-anim-pop wds-focus-ring z-popover w-max max-w-[min(var(--radix-popover-content-available-width),var(--wds-size-dialog-sm))]',
          'flex flex-col gap-stack-sm rounded-container-sm border border-border-subtle bg-surface-overlay p-inset-md text-text-primary shadow-overlay',
          className,
        )}
        {...props}
      />
    </P.Portal>
  );
}
