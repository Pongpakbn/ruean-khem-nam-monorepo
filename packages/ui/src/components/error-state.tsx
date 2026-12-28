'use client';
// ErrorState — contract: docs/architecture/05 §ErrorState. Region or page failure, with recovery.
// Localized defaults per kind; retry button; selectable error code for support. Injected errors get
// role="alert" (`live`); page-level errors can move focus to the heading (`autoFocus`).
import { type ReactNode, useEffect, useRef } from 'react';
import { useWdsI18n, type WdsMessages } from '../i18n/provider.tsx';
import { AlertCircleIcon, AlertTriangleIcon, LockIcon, SearchIcon } from '../icons/index.ts';
import { Button } from './button.tsx';
import { StatusPanel, type StatusSize } from './status-panel.tsx';

export type ErrorKind = 'generic' | 'offline' | 'not-found' | 'forbidden' | 'server';

const kinds: Record<
  ErrorKind,
  { icon: ReactNode; title: keyof WdsMessages; description: keyof WdsMessages }
> = {
  generic: {
    icon: <AlertCircleIcon />,
    title: 'errorGenericTitle',
    description: 'errorGenericDescription',
  },
  offline: {
    icon: <AlertTriangleIcon />,
    title: 'errorOfflineTitle',
    description: 'errorOfflineDescription',
  },
  'not-found': {
    icon: <SearchIcon />,
    title: 'errorNotFoundTitle',
    description: 'errorNotFoundDescription',
  },
  forbidden: {
    icon: <LockIcon />,
    title: 'errorForbiddenTitle',
    description: 'errorForbiddenDescription',
  },
  server: {
    icon: <AlertCircleIcon />,
    title: 'errorServerTitle',
    description: 'errorServerDescription',
  },
};

export interface ErrorStateProps {
  kind?: ErrorKind;
  /** Defaults per kind from DS strings. Never blame the user; say what to do. */
  title?: ReactNode;
  description?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  secondaryAction?: ReactNode;
  /** A page-level illustration from @rkn/illustrations, shown instead of the kind's icon (error pages,
   *  offline pages). Decorative: the title says what happened. */
  illustration?: ReactNode;
  /** Support reference, shown as selectable text (never an image). */
  errorId?: string;
  size?: StatusSize;
  headingLevel?: 2 | 3 | 4;
  /** The error appeared after load: announce it (role="alert"). */
  live?: boolean;
  /** Page-level error: move focus to the heading on mount. */
  autoFocus?: boolean;
  className?: string;
}

export function ErrorState({
  kind = 'generic',
  title,
  description,
  onRetry,
  retryLabel,
  secondaryAction,
  illustration,
  errorId,
  size,
  headingLevel,
  live = false,
  autoFocus = false,
  className,
}: ErrorStateProps) {
  const { t } = useWdsI18n();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (autoFocus) headingRef.current?.focus();
  }, [autoFocus]);
  const k = kinds[kind];

  return (
    <StatusPanel
      slot="error-state"
      role={live ? 'alert' : undefined}
      media={k.icon}
      illustration={illustration}
      iconTone={
        kind === 'forbidden' || kind === 'not-found'
          ? 'text-text-secondary'
          : 'text-feedback-danger-icon'
      }
      title={title ?? t[k.title]}
      description={description ?? t[k.description]}
      headingRef={autoFocus ? headingRef : undefined}
      actions={
        onRetry || secondaryAction ? (
          <>
            {secondaryAction}
            {onRetry && <Button onClick={onRetry}>{retryLabel ?? t.retry}</Button>}
          </>
        ) : undefined
      }
      footer={
        errorId && (
          <p className="text-caption text-text-muted">
            {t.errorCode}: <code className="select-all font-mono">{errorId}</code>
          </p>
        )
      }
      size={size}
      headingLevel={headingLevel}
      className={className}
    />
  );
}
