'use client';
import { Tooltip as T } from 'radix-ui';
// Tooltip — contract: docs/architecture/05 §Tooltip. Plain text only; shows on hover AND focus,
// Esc closes, hoverable (WCAG 1.4.13). Never the only place essential information lives.
import { createContext, type ReactElement, type ReactNode, use } from 'react';
import { cn } from '../lib/cn.ts';

const HasTooltipProvider = createContext(false);

/** Shared Tooltip.Provider mounted by WdsProvider so sibling tooltips share skipDelayDuration. */
export function SharedTooltipProvider({ children }: { children: ReactNode }) {
  const already = use(HasTooltipProvider);
  if (already) return <>{children}</>;
  return (
    <HasTooltipProvider value={true}>
      <T.Provider delayDuration={600} skipDelayDuration={300}>
        {children}
      </T.Provider>
    </HasTooltipProvider>
  );
}

export interface TooltipProps {
  content: string;
  children: ReactElement;
  side?: 'top' | 'right' | 'bottom' | 'left';
  delayDuration?: number;
  /** Controlled open state (tests, guided tours). */
  open?: boolean;
  className?: string;
}

export function Tooltip({
  content,
  children,
  side = 'top',
  delayDuration = 600,
  open,
  className,
}: TooltipProps) {
  const hasProvider = use(HasTooltipProvider);
  const root = (
    <T.Root open={open} delayDuration={delayDuration}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          data-slot="tooltip"
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className={cn(
            'z-tooltip max-w-prose rounded-control-sm bg-surface-inverse px-inline-sm py-inset-xs text-caption text-text-inverse shadow-overlay',
            'motion-safe:transition-opacity motion-safe:duration-moderate',
            className,
          )}
        >
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
  if (hasProvider) return root;
  return (
    <T.Provider delayDuration={delayDuration} skipDelayDuration={300}>
      {root}
    </T.Provider>
  );
}
