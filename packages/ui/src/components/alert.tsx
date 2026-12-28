// Alert — contract: docs/architecture/05 §Alert. Static alerts are plain content; pass role="alert"
// (danger/warning) or role="status" only when the alert is injected after load. Server-component safe.
import type { ComponentProps, ReactNode } from 'react';
import { AlertCircleIcon, AlertTriangleIcon, CheckCircleIcon, InfoIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';

const tone: Record<AlertTone, string> = {
  info: 'border-feedback-info-border bg-feedback-info-background text-feedback-info-foreground',
  success:
    'border-feedback-success-border bg-feedback-success-background text-feedback-success-foreground',
  warning:
    'border-feedback-warning-border bg-feedback-warning-background text-feedback-warning-foreground',
  danger:
    'border-feedback-danger-border bg-feedback-danger-background text-feedback-danger-foreground',
};
const outlineTone = 'border-border-default bg-surface-card text-text-primary';
const iconTone: Record<AlertTone, string> = {
  info: 'text-feedback-info-icon',
  success: 'text-feedback-success-icon',
  warning: 'text-feedback-warning-icon',
  danger: 'text-feedback-danger-icon',
};
const icons: Record<AlertTone, typeof InfoIcon> = {
  info: InfoIcon,
  success: CheckCircleIcon,
  warning: AlertTriangleIcon,
  danger: AlertCircleIcon,
};

export interface AlertProps extends Omit<ComponentProps<'div'>, 'title'> {
  tone?: AlertTone;
  /** subtle = tinted feedback surface; outline = card surface with a hairline border, semantic icon only. */
  variant?: 'subtle' | 'outline';
  title: ReactNode;
  action?: ReactNode;
}

export function Alert({
  tone: t = 'info',
  variant = 'subtle',
  title,
  action,
  className,
  children,
  ...props
}: AlertProps) {
  const Icon = icons[t];
  return (
    <div
      data-slot="alert"
      data-tone={t}
      className={cn(
        'wds-focus-ring flex gap-inline-sm rounded-container-sm border p-inset-sm',
        variant === 'outline' ? outlineTone : tone[t],
        className,
      )}
      {...props}
    >
      <Icon className={iconTone[t]} />
      <div className="flex min-w-0 flex-1 flex-col gap-stack-xs">
        <p className="text-label-md">{title}</p>
        {children && <div className="text-body-sm">{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}
