// EmptyState — contract: docs/architecture/05 §EmptyState. Explains why there's no content and what to
// do next. Server-component safe. Never show it while loading (use Skeleton / LoadingState).
import type { ReactNode } from 'react';
import { CheckCircleIcon, PlusIcon, SearchIcon } from '../icons/index.ts';
import { StatusPanel, type StatusSize } from './status-panel.tsx';

export interface EmptyStateProps {
  /** first-use: nothing created yet · no-results: a search/filter matched nothing · cleared: all done. */
  variant?: 'first-use' | 'no-results' | 'cleared';
  title: ReactNode;
  description?: ReactNode;
  /** Replaces the default icon. */
  icon?: ReactNode;
  /** A page-level illustration from @rkn/illustrations, shown instead of the icon. Use at the default
   *  or lg size; a small state inside a card keeps the icon. Decorative: the title says what it shows. */
  illustration?: ReactNode;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  size?: StatusSize;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

const defaults = {
  'first-use': <PlusIcon />,
  'no-results': <SearchIcon />,
  cleared: <CheckCircleIcon />,
};

export function EmptyState({
  variant = 'first-use',
  title,
  description,
  icon,
  illustration,
  primaryAction,
  secondaryAction,
  size,
  headingLevel,
  className,
}: EmptyStateProps) {
  return (
    <StatusPanel
      slot="empty-state"
      media={icon ?? defaults[variant]}
      illustration={illustration}
      title={title}
      description={description}
      actions={
        primaryAction || secondaryAction ? (
          <>
            {secondaryAction}
            {primaryAction}
          </>
        ) : undefined
      }
      size={size}
      headingLevel={headingLevel}
      className={className}
    />
  );
}
