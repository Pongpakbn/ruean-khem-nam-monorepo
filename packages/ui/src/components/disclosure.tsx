'use client';
import { Collapsible } from 'radix-ui';
// Disclosure — contract: docs/architecture/05 §Disclosure. One section that opens and closes (Radix Collapsible:
// a real button with aria-expanded controlling the panel). Several in a row make an accordion.
import type { ComponentProps, ReactNode } from 'react';
import { ChevronDownIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';

export interface DisclosureProps extends Omit<ComponentProps<typeof Collapsible.Root>, 'title'> {
  /** The always-visible heading line (the button's name). */
  summary: ReactNode;
  children: ReactNode;
}

export function Disclosure({ summary, children, className, ...props }: DisclosureProps) {
  return (
    <Collapsible.Root
      data-slot="disclosure"
      className={cn('group/disclosure border-b border-border-subtle', className)}
      {...props}
    >
      <Collapsible.Trigger className="wds-focus-ring flex w-full items-center justify-between gap-inline-sm rounded-control-sm py-inset-sm text-start text-label-lg text-text-primary hover:text-text-secondary disabled:cursor-not-allowed disabled:text-disabled-foreground">
        <span className="min-w-0">{summary}</span>
        <ChevronDownIcon
          size="sm"
          className="shrink-0 text-text-secondary transition-transform duration-fast group-data-[state=open]/disclosure:rotate-180"
        />
      </Collapsible.Trigger>
      <Collapsible.Content className="pb-inset-md text-body-md text-text-secondary">
        {children}
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
