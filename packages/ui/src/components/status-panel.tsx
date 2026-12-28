// Shared layout for EmptyState and ErrorState: icon or illustration, heading, description, actions, centered.
// Internal (not exported from the package). Server-component safe.
import type { ReactNode, Ref } from 'react';
import { cn } from '../lib/cn.ts';

export type StatusSize = 'sm' | 'md' | 'lg';

const heading: Record<StatusSize, string> = {
  sm: 'text-heading-sm',
  md: 'text-heading-md',
  lg: 'text-heading-lg',
};
const pad: Record<StatusSize, string> = {
  sm: 'gap-stack-sm py-inset-md',
  md: 'gap-stack-md py-inset-lg',
  lg: 'gap-stack-md py-inset-xl',
};
// Illustrations (@rkn/illustrations) are 4:3 with wide margins, so they get a width, not an icon box.
const illustrationBox: Record<StatusSize, string> = {
  sm: 'max-w-[10rem]',
  md: 'max-w-[15rem]',
  lg: 'max-w-[20rem]',
};
const iconBox: Record<StatusSize, string> = {
  sm: 'size-control-md [&_svg]:size-icon-md!',
  md: 'size-control-lg [&_svg]:size-icon-lg!',
  lg: 'size-control-lg [&_svg]:size-icon-lg!',
};

export interface StatusPanelProps {
  slot: string;
  media?: ReactNode;
  /** A page-level illustration; replaces the icon box (decorative, aria-hidden). */
  illustration?: ReactNode;
  iconTone?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  size?: StatusSize;
  headingLevel?: 2 | 3 | 4;
  headingRef?: Ref<HTMLHeadingElement>;
  role?: 'alert' | 'status';
  className?: string;
}

export function StatusPanel({
  slot,
  media,
  illustration,
  iconTone = 'text-text-secondary',
  title,
  description,
  actions,
  footer,
  size = 'md',
  headingLevel = 2,
  headingRef,
  role,
  className,
}: StatusPanelProps) {
  const H = `h${headingLevel}` as 'h2' | 'h3' | 'h4';
  return (
    <div
      data-slot={slot}
      role={role}
      className={cn(
        'mx-auto flex max-w-prose flex-col items-center text-center',
        pad[size],
        className,
      )}
    >
      {illustration ? (
        <div
          aria-hidden="true"
          data-slot="status-illustration"
          className={cn('w-full', illustrationBox[size])}
        >
          {illustration}
        </div>
      ) : (
        media && (
          <div
            aria-hidden="true"
            className={cn(
              'flex items-center justify-center rounded-pill bg-background-subtle',
              iconBox[size],
              iconTone,
            )}
          >
            {media}
          </div>
        )
      )}
      <div className="flex flex-col gap-stack-xs">
        <H
          ref={headingRef}
          tabIndex={headingRef ? -1 : undefined}
          className={cn(heading[size], 'text-text-primary outline-none')}
        >
          {title}
        </H>
        {description && <p className="text-body-md text-text-secondary">{description}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center justify-center gap-inline-sm">{actions}</div>
      )}
      {footer}
    </div>
  );
}
