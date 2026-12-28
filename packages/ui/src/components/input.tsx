'use client';
// Input — contract: docs/architecture/05 §Input. Always inside <Field> (or given an aria-label).
// The box is a wrapper so prefix/suffix adornments sit inside the border; focus ring follows the box.
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import { controlBox, useField } from './field.tsx';

const heights = { sm: 'h-control-sm', md: 'h-control-md', lg: 'h-control-lg' } as const;

export interface InputProps extends Omit<ComponentProps<'input'>, 'size' | 'prefix'> {
  size?: keyof typeof heights;
  prefix?: ReactNode;
  suffix?: ReactNode;
  invalid?: boolean;
  /** Extra ids to add to aria-describedby (merged with the Field's hint/error). */
  describedBy?: string;
}

export function Input({
  size = 'md',
  prefix,
  suffix,
  invalid,
  describedBy,
  className,
  id,
  disabled,
  required,
  ...props
}: InputProps) {
  const field = useField();
  const isInvalid = invalid ?? field?.invalid ?? false;
  const ariaDescribedBy =
    [field?.describedBy, describedBy, props['aria-describedby']].filter(Boolean).join(' ') ||
    undefined;

  return (
    <div
      data-slot="control"
      data-invalid={isInvalid}
      className={cn(controlBox, heights[size], 'px-(--wds-control-padding-inline)', className)}
    >
      {prefix && (
        <span className="flex shrink-0 items-center text-body-md text-text-secondary">
          {prefix}
        </span>
      )}
      <input
        id={id ?? field?.id}
        disabled={disabled ?? field?.disabled}
        required={required ?? field?.required}
        aria-invalid={isInvalid || undefined}
        {...props}
        aria-describedby={ariaDescribedBy}
        className="h-full min-w-0 flex-1 bg-transparent text-body-md text-inherit outline-none placeholder:text-control-placeholder disabled:cursor-not-allowed"
      />
      {suffix && (
        <span className="flex shrink-0 items-center text-body-md text-text-secondary">
          {suffix}
        </span>
      )}
    </div>
  );
}
