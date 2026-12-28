// Badge — contract: docs/architecture/05 §Badge. Non-interactive status; tone is always paired with
// text (never color alone). Server-component safe.

import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

const dotTone = {
  neutral: 'bg-text-secondary',
  brand: 'bg-action-primary-default',
  success: 'bg-feedback-success-solid',
  warning: 'bg-feedback-warning-solid',
  danger: 'bg-feedback-danger-solid',
  info: 'bg-feedback-info-solid',
  progress: 'bg-feedback-progress-solid',
} as const;

const badgeVariants = cva(
  'inline-flex items-center gap-inline-xs whitespace-nowrap border px-(--wds-badge-padding-inline) text-label-sm tabular-nums',
  {
    variants: {
      tone: {
        neutral: '',
        brand: '',
        success: '',
        warning: '',
        danger: '',
        info: '',
        progress: '',
      },
      emphasis: {
        subtle: '',
        tint: 'border-transparent',
        solid: 'border-transparent',
        outline: 'bg-transparent',
      },
      shape: { default: 'rounded-control-sm', pill: 'rounded-pill' },
      size: {
        xs: 'h-4 px-inline-xs text-label-sm',
        sm: 'h-(--wds-badge-height-sm)',
        md: 'h-(--wds-badge-height-md)',
      },
    },
    compoundVariants: [
      {
        emphasis: 'subtle',
        tone: 'neutral',
        className: 'border-border-default bg-background-subtle text-text-secondary',
      },
      {
        emphasis: 'subtle',
        tone: 'brand',
        className:
          'border-action-primary-subtle-hover bg-action-primary-subtle text-action-primary-subtle-foreground',
      },
      {
        emphasis: 'subtle',
        tone: 'success',
        className:
          'border-feedback-success-border bg-feedback-success-background text-feedback-success-foreground',
      },
      {
        emphasis: 'subtle',
        tone: 'warning',
        className:
          'border-feedback-warning-border bg-feedback-warning-background text-feedback-warning-foreground',
      },
      {
        emphasis: 'subtle',
        tone: 'danger',
        className:
          'border-feedback-danger-border bg-feedback-danger-background text-feedback-danger-foreground',
      },
      {
        emphasis: 'subtle',
        tone: 'info',
        className:
          'border-feedback-info-border bg-feedback-info-background text-feedback-info-foreground',
      },
      {
        emphasis: 'subtle',
        tone: 'progress',
        className:
          'border-feedback-progress-border bg-feedback-progress-background text-feedback-progress-foreground',
      },
      { emphasis: 'tint', tone: 'neutral', className: 'bg-background-subtle text-text-secondary' },
      {
        emphasis: 'tint',
        tone: 'brand',
        className: 'bg-action-primary-subtle text-action-primary-subtle-foreground',
      },
      {
        emphasis: 'tint',
        tone: 'success',
        className: 'bg-feedback-success-background text-feedback-success-solid',
      },
      {
        emphasis: 'tint',
        tone: 'warning',
        className: 'bg-feedback-warning-background text-feedback-warning-foreground',
      },
      {
        emphasis: 'tint',
        tone: 'danger',
        className: 'bg-feedback-danger-background text-feedback-danger-foreground',
      },
      {
        emphasis: 'tint',
        tone: 'info',
        className: 'bg-feedback-info-background text-feedback-info-solid',
      },
      {
        emphasis: 'tint',
        tone: 'progress',
        className: 'bg-feedback-progress-background text-feedback-progress-solid',
      },
      { emphasis: 'solid', tone: 'neutral', className: 'bg-surface-inverse text-text-inverse' },
      {
        emphasis: 'solid',
        tone: 'brand',
        className: 'bg-action-primary-default text-action-primary-foreground',
      },
      {
        emphasis: 'solid',
        tone: 'success',
        className: 'bg-feedback-success-solid text-feedback-success-on-solid',
      },
      {
        emphasis: 'solid',
        tone: 'warning',
        className: 'bg-feedback-warning-solid text-feedback-warning-on-solid',
      },
      {
        emphasis: 'solid',
        tone: 'danger',
        className: 'bg-feedback-danger-solid text-feedback-danger-on-solid',
      },
      {
        emphasis: 'solid',
        tone: 'info',
        className: 'bg-feedback-info-solid text-feedback-info-on-solid',
      },
      {
        emphasis: 'solid',
        tone: 'progress',
        className: 'bg-feedback-progress-solid text-feedback-progress-on-solid',
      },
      {
        emphasis: 'outline',
        tone: 'progress',
        className: 'border-feedback-progress-border text-feedback-progress-foreground',
      },
      {
        emphasis: 'outline',
        tone: 'neutral',
        className: 'border-border-default text-text-primary',
      },
      {
        emphasis: 'outline',
        tone: 'brand',
        className: 'border-action-primary-default text-action-primary-subtle-foreground',
      },
      {
        emphasis: 'outline',
        tone: 'success',
        className: 'border-feedback-success-border text-feedback-success-foreground',
      },
      {
        emphasis: 'outline',
        tone: 'warning',
        className: 'border-feedback-warning-border text-feedback-warning-foreground',
      },
      {
        emphasis: 'outline',
        tone: 'danger',
        className: 'border-feedback-danger-border text-feedback-danger-foreground',
      },
      {
        emphasis: 'outline',
        tone: 'info',
        className: 'border-feedback-info-border text-feedback-info-foreground',
      },
    ],
    defaultVariants: { tone: 'neutral', emphasis: 'subtle', size: 'md' },
  },
);

export interface BadgeProps extends ComponentProps<'span'>, VariantProps<typeof badgeVariants> {
  /** Counts above `max` render as "{max}+". */
  max?: number;
  /** Leading 6px status dot in the tone color. */
  dot?: boolean;
  /** default = crisp rounded tag; pill = fully rounded. Omitted = the badge.radius token. */
  shape?: 'default' | 'pill';
}

export function Badge({
  tone,
  emphasis,
  size,
  shape,
  dot,
  max,
  className,
  children,
  ...props
}: BadgeProps) {
  const content =
    typeof children === 'number' && max !== undefined && children > max ? `${max}+` : children;
  return (
    <span
      data-slot="badge"
      data-tone={tone ?? 'neutral'}
      className={cn(
        badgeVariants({ tone, emphasis, size, shape }),
        !shape && 'rounded-(--wds-badge-radius)',
        className,
      )}
      {...props}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cn(
            'size-1.5 shrink-0 rounded-full',
            dotTone[tone ?? 'neutral'],
            emphasis === 'solid' && 'bg-current',
          )}
        />
      )}
      {content}
    </span>
  );
}
