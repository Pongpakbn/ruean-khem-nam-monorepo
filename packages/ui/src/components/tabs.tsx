'use client';
import { Tabs as T } from 'radix-ui';
// Tabs — contract: docs/architecture/05 §Tabs. Radix Tabs (tablist/tab/tabpanel, roving arrow keys).
// For URL-addressable sections use navigation links, not Tabs.
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export interface TabsProps extends ComponentProps<typeof T.Root> {
  variant?: 'underline' | 'pill';
}

export function Tabs({ variant = 'underline', className, ...props }: TabsProps) {
  return (
    <T.Root
      data-slot="tabs"
      data-variant={variant}
      className={cn('group/tabs flex flex-col gap-stack-md', className)}
      {...props}
    />
  );
}

export function TabsList({ className, ...props }: ComponentProps<typeof T.List>) {
  return (
    <T.List
      data-slot="tabs-list"
      className={cn(
        // overflow-y-hidden: with overflow-x-auto the other axis computes to auto, and the 1px underline border made the list scroll vertically.
        'flex gap-inline-md overflow-x-auto overflow-y-hidden',
        'group-data-[variant=underline]/tabs:border-b group-data-[variant=underline]/tabs:border-nav-border',
        'group-data-[variant=pill]/tabs:gap-inline-xs',
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof T.Trigger>) {
  return (
    <T.Trigger
      data-slot="tabs-trigger"
      className={cn(
        // Ring drawn inside the trigger (negative offset): TabsList scrolls (overflow clips), so an outside ring was cut off.
        'wds-focus-ring -outline-offset-2 inline-flex shrink-0 items-center gap-inline-xs text-label-lg text-nav-item-foreground transition-colors duration-fast hover:text-text-primary',
        'disabled:cursor-not-allowed disabled:text-disabled-foreground',
        // underline
        'group-data-[variant=underline]/tabs:-mb-px group-data-[variant=underline]/tabs:border-b-2 group-data-[variant=underline]/tabs:border-transparent group-data-[variant=underline]/tabs:pb-inset-xs',
        'group-data-[variant=underline]/tabs:data-[state=active]:border-nav-indicator group-data-[variant=underline]/tabs:data-[state=active]:text-nav-item-foreground-active',
        // pill
        'group-data-[variant=pill]/tabs:h-control-sm group-data-[variant=pill]/tabs:rounded-pill group-data-[variant=pill]/tabs:px-inline-md group-data-[variant=pill]/tabs:hover:bg-interactive-hover',
        'group-data-[variant=pill]/tabs:data-[state=active]:bg-nav-item-background-active group-data-[variant=pill]/tabs:data-[state=active]:text-nav-item-foreground-active',
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: ComponentProps<typeof T.Content>) {
  return (
    <T.Content data-slot="tabs-content" className={cn('wds-focus-ring', className)} {...props} />
  );
}
