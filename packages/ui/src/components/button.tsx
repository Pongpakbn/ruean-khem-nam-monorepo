'use client';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
// Button — contract: docs/architecture/05 §Button.
// Every visual value comes from button.* component tokens, so brands restyle buttons without code.
import { type ComponentProps, type ReactNode, useId } from 'react';
import { useWdsI18n } from '../i18n/provider.tsx';
import { cn } from '../lib/cn.ts';
import { Spinner } from './spinner.tsx';

export const buttonVariants = cva(
  [
    'wds-focus-ring inline-flex shrink-0 items-center justify-center gap-(--wds-button-gap) whitespace-nowrap select-none',
    'rounded-(--wds-button-radius) transition-colors duration-fast ease-standard',
    'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-(--wds-button-disabled-background) disabled:text-(color:--wds-button-disabled-foreground)',
    'aria-disabled:cursor-not-allowed aria-disabled:border-transparent aria-disabled:bg-(--wds-button-disabled-background) aria-disabled:text-(color:--wds-button-disabled-foreground)',
  ],
  {
    variants: {
      variant: {
        primary:
          'bg-(--wds-button-primary-background-default) text-(color:--wds-button-primary-foreground) hover:bg-(--wds-button-primary-background-hover) active:bg-(--wds-button-primary-background-pressed)',
        secondary:
          'border border-(color:--wds-button-secondary-border) bg-(--wds-button-secondary-background-default) text-(color:--wds-button-secondary-foreground) hover:bg-(--wds-button-secondary-background-hover) active:bg-(--wds-button-secondary-background-pressed)',
        ghost:
          'text-(color:--wds-button-ghost-foreground) hover:bg-(--wds-button-ghost-background-hover) active:bg-(--wds-button-ghost-background-pressed)',
        danger:
          'bg-(--wds-button-danger-background-default) text-(color:--wds-button-danger-foreground) hover:bg-(--wds-button-danger-background-hover) active:bg-(--wds-button-danger-background-pressed)',
        link: 'h-auto px-0 text-text-link underline underline-offset-2 hover:text-text-link-hover',
      },
      size: {
        xs: 'h-7 px-inline-sm text-label-sm',
        sm: 'h-(--wds-button-height-sm) px-(--wds-button-padding-inline-sm) text-label-md',
        md: 'h-(--wds-button-height-md) px-(--wds-button-padding-inline-md) text-label-lg',
        lg: 'h-(--wds-button-height-lg) px-(--wds-button-padding-inline-lg) text-label-lg',
      },
      fullWidth: { true: 'w-full' },
    },
    compoundVariants: [{ variant: 'link', className: 'h-auto px-0' }],
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  /** Render the single child (e.g. a router <Link>) with button styling. */
  asChild?: boolean;
  /** Keeps width and label, shows a spinner, sets aria-busy, announces loadingLabel politely. */
  loading?: boolean;
  loadingLabel?: string;
  iconStart?: ReactNode;
  iconEnd?: ReactNode;
}

export function Button({
  variant,
  size,
  fullWidth,
  asChild = false,
  loading = false,
  loadingLabel,
  iconStart,
  iconEnd,
  className,
  children,
  disabled,
  type,
  ...props
}: ButtonProps) {
  const { t } = useWdsI18n();
  const labelId = useId();
  const classes = cn(buttonVariants({ variant, size, fullWidth }), className);
  const isDisabled = Boolean(disabled || loading);

  if (asChild) {
    return (
      <Slot.Root
        data-slot="button"
        data-variant={variant ?? 'primary'}
        aria-busy={loading || undefined}
        aria-disabled={isDisabled || props['aria-disabled'] || undefined}
        {...(isDisabled ? { disabled: true } : {})}
        className={classes}
        {...props}
      >
        {children}
      </Slot.Root>
    );
  }

  return (
    <button
      type={type ?? 'button'}
      data-slot="button"
      data-variant={variant ?? 'primary'}
      aria-busy={loading || undefined}
      disabled={isDisabled}
      className={classes}
      {...props}
      aria-labelledby={
        loading && !props['aria-label'] && !props['aria-labelledby']
          ? labelId
          : props['aria-labelledby']
      }
    >
      {loading ? <Spinner /> : iconStart}
      {loading ? (
        <span id={labelId} className="contents">
          {children}
        </span>
      ) : (
        children
      )}
      {!loading && iconEnd}
      {loading && (
        <span role="status" className="sr-only">
          {loadingLabel ?? t.loading}
        </span>
      )}
    </button>
  );
}
