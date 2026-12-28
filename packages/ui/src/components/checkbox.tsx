'use client';
import { Checkbox as C } from 'radix-ui';
// Checkbox — contract: docs/architecture/05 §Checkbox. Radix Checkbox (role="checkbox",
// aria-checked="mixed" for indeterminate). The whole label row is clickable; ≥44px tall on touch.
import { type ReactNode, useId, useState } from 'react';
import { CheckIcon, MinusIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';

export interface CheckboxProps {
  label: ReactNode;
  /** Keep the label for assistive tech but do not draw it, for a box inside a table row or list item that already sits beside its text. */
  labelHidden?: boolean;
  description?: ReactNode;
  checked?: boolean | 'indeterminate';
  defaultChecked?: boolean | 'indeterminate';
  onCheckedChange?: (checked: boolean | 'indeterminate') => void;
  disabled?: boolean;
  invalid?: boolean;
  required?: boolean;
  name?: string;
  value?: string;
  id?: string;
  className?: string;
}

export function Checkbox({
  label,
  labelHidden,
  description,
  invalid,
  id,
  className,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  ...props
}: CheckboxProps) {
  const auto = useId();
  const boxId = id ?? `checkbox-${auto}`;
  const descId = description && !labelHidden ? `${boxId}-desc` : undefined;
  const [innerChecked, setInnerChecked] = useState<boolean | 'indeterminate'>(
    defaultChecked ?? false,
  );
  const currentChecked = checked !== undefined ? checked : innerChecked;

  return (
    <div
      className={cn(
        'flex items-start gap-inline-sm pointer-coarse:min-h-touch-target',
        labelHidden && 'items-center',
        className,
      )}
    >
      <C.Root
        id={boxId}
        data-slot="checkbox"
        checked={checked}
        defaultChecked={defaultChecked}
        disabled={disabled}
        onCheckedChange={(v) => {
          if (checked === undefined) setInnerChecked(v);
          onCheckedChange?.(v);
        }}
        aria-invalid={invalid || undefined}
        aria-describedby={descId}
        className={cn(
          'wds-focus-ring mt-(--wds-space-inset-xs) flex size-icon-md shrink-0 items-center justify-center rounded-control-sm border-2 border-control-border bg-control-background text-control-checked-foreground transition-colors duration-fast',
          'hover:border-control-border-hover data-[state=checked]:border-control-checked data-[state=checked]:bg-control-checked',
          'data-[state=indeterminate]:border-control-checked data-[state=indeterminate]:bg-control-checked',
          'aria-invalid:border-control-border-invalid disabled:cursor-not-allowed disabled:border-disabled-border disabled:bg-disabled-background',
          labelHidden && 'mt-0',
        )}
        {...props}
      >
        <C.Indicator className="flex items-center justify-center">
          {currentChecked === 'indeterminate' ? (
            <MinusIcon size="sm" strokeWidth={2.75} />
          ) : (
            <CheckIcon size="sm" strokeWidth={2.75} />
          )}
        </C.Indicator>
      </C.Root>
      {labelHidden ? (
        <label htmlFor={boxId} className="sr-only">
          {label}
        </label>
      ) : (
        <div className="flex flex-col">
          <label
            htmlFor={boxId}
            className={cn(
              'cursor-pointer text-body-md text-text-primary',
              disabled && 'cursor-not-allowed text-disabled-foreground',
            )}
          >
            {label}
          </label>
          {description && (
            <p id={descId} className="text-caption text-text-secondary">
              {description}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
