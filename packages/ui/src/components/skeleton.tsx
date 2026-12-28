// Skeleton — contract: docs/architecture/05 §Skeleton. Placeholder for content whose layout is known.
// Always aria-hidden: the loading container announces state (aria-busy + LoadingState/role="status").
// Text lines are sized with the `lh` unit, so Thai (line-height 1.75) gets taller lines automatically.
// Shimmer only under motion-safe. Server-component safe.
import type { ReactNode } from 'react';
import { cn } from '../lib/cn.ts';

export interface SkeletonProps {
  shape?: 'text' | 'rect' | 'circle';
  /** text: number of lines (last one shorter). */
  lines?: number;
  /** Typography role to match line height, e.g. "text-body-md" (default) or "text-heading-lg". */
  textClass?: string;
  /** When false, renders children instead. */
  loading?: boolean;
  children?: ReactNode;
  className?: string;
}

const block = 'bg-background-subtle motion-safe:wds-anim-shimmer';

export function Skeleton({
  shape = 'text',
  lines = 1,
  textClass = 'text-body-md',
  loading = true,
  children,
  className,
}: SkeletonProps) {
  if (!loading) return <>{children}</>;

  if (shape === 'text') {
    return (
      <div
        aria-hidden="true"
        data-slot="skeleton"
        className={cn('flex w-full flex-col', textClass, className)}
      >
        {Array.from({ length: lines }, (_, i) => (
          <span key={i} className="flex h-[1lh] items-center">
            <span
              className={cn(
                block,
                'h-[0.7em] rounded-control-sm',
                i === lines - 1 && lines > 1 ? 'w-3/5' : 'w-full',
              )}
            />
          </span>
        ))}
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(
        block,
        shape === 'circle'
          ? 'size-control-md rounded-pill'
          : 'h-control-lg w-full rounded-container-sm',
        className,
      )}
    />
  );
}
