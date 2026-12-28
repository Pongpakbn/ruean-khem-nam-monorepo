'use client';
import { RadioGroup as R } from 'radix-ui';
// RadioGroup + Radio — contract: docs/architecture/05 §Radio. Choose exactly one of 2–7 visible options.
// Radix RadioGroup: one Tab stop, arrow keys move AND select. Grouped in <fieldset>/<legend>.
// variant="card" turns each option into a bordered, fully clickable card.
import { createContext, type ReactNode, use, useId } from 'react';
import { useWdsI18n } from '../i18n/provider.tsx';
import { AlertCircleIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';

const GroupContext = createContext<{ variant: 'default' | 'card'; disabled: boolean }>({
  variant: 'default',
  disabled: false,
});

export interface RadioGroupProps {
  legend: ReactNode;
  legendHidden?: boolean;
  description?: ReactNode;
  error?: ReactNode;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  orientation?: 'vertical' | 'horizontal';
  variant?: 'default' | 'card';
  required?: boolean;
  disabled?: boolean;
  name?: string;
  className?: string;
  children: ReactNode;
}

export function RadioGroup({
  legend,
  legendHidden,
  description,
  error,
  orientation = 'vertical',
  variant = 'default',
  required,
  disabled = false,
  className,
  children,
  ...props
}: RadioGroupProps) {
  const { t } = useWdsI18n();
  const id = useId();
  const legendId = `${id}-legend`;
  const descId = description ? `${id}-desc` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <fieldset
      data-slot="radio-group"
      className={cn('m-0 flex min-w-0 flex-col gap-stack-sm border-0 p-0', className)}
    >
      <legend
        id={legendId}
        className={
          legendHidden
            ? 'sr-only'
            : 'mb-stack-xs flex items-baseline gap-inline-xs p-0 text-label-md text-text-primary'
        }
      >
        {legend}
        {required && <span className="text-caption text-text-muted">({t.required})</span>}
      </legend>
      {description && (
        <p id={descId} className="text-caption text-text-secondary">
          {description}
        </p>
      )}
      <R.Root
        aria-labelledby={legendId}
        aria-describedby={[errorId, descId].filter(Boolean).join(' ') || undefined}
        aria-invalid={error ? true : undefined}
        required={required}
        disabled={disabled}
        orientation={orientation}
        className={cn(
          'flex gap-stack-sm',
          orientation === 'horizontal' ? 'flex-row flex-wrap gap-inline-lg' : 'flex-col',
          variant === 'card' && orientation === 'horizontal' && 'gap-inline-sm',
        )}
        {...props}
      >
        <GroupContext value={{ variant, disabled }}>{children}</GroupContext>
      </R.Root>
      {error && (
        <p
          id={errorId}
          className="flex items-start gap-inline-xs text-caption text-feedback-danger-foreground"
        >
          <AlertCircleIcon size="sm" className="text-feedback-danger-icon" />
          {error}
        </p>
      )}
    </fieldset>
  );
}

export interface RadioProps {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  id?: string;
}

export function Radio({ value, label, description, disabled, id }: RadioProps) {
  const { variant, disabled: groupDisabled } = use(GroupContext);
  const isDisabled = Boolean(disabled || groupDisabled);
  const auto = useId();
  const itemId = id ?? `radio-${auto}`;
  const descId = description ? `${itemId}-desc` : undefined;
  return (
    // The <label> holds only the label text (so the accessible name excludes the description); its
    // ::after stretches over the whole row/card so everything stays clickable.
    <div
      className={cn(
        'relative flex items-start gap-inline-sm pointer-coarse:min-h-touch-target',
        variant === 'card' &&
          'rounded-container-sm border border-border-default bg-surface-card p-inset-sm transition-colors duration-fast hover:bg-interactive-hover has-[[data-state=checked]]:border-control-checked has-[[data-state=checked]]:bg-interactive-selected',
      )}
    >
      <R.Item
        id={itemId}
        value={value}
        disabled={isDisabled}
        aria-describedby={descId}
        className={cn(
          'wds-focus-ring relative z-[1] mt-(--wds-space-stack-xs) flex size-icon-md shrink-0 items-center justify-center rounded-pill border-2 border-control-border bg-control-background transition-colors duration-fast',
          'hover:border-control-border-hover data-[state=checked]:border-control-checked disabled:cursor-not-allowed disabled:border-disabled-border disabled:bg-disabled-background',
        )}
      >
        <R.Indicator className="size-inline-sm rounded-pill bg-control-checked" />
      </R.Item>
      <span className="flex min-w-0 flex-col">
        <label
          htmlFor={itemId}
          className={cn(
            "cursor-pointer text-body-md text-text-primary after:absolute after:inset-0 after:content-['']",
            isDisabled && 'cursor-not-allowed text-disabled-foreground',
          )}
        >
          {label}
        </label>
        {description && (
          <span id={descId} className="text-caption text-text-secondary">
            {description}
          </span>
        )}
      </span>
    </div>
  );
}
