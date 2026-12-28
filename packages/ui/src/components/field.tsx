'use client';
// Field — label + hint + error wiring for every text control (Input, Textarea, AmountInput).
// Contract: docs/architecture/05 §Input. The label is always rendered (visually hidden with
// labelHidden), hint and error are linked via aria-describedby, errors are text + icon + border.
import { createContext, type ReactNode, use, useId } from 'react';
import { useWdsI18n } from '../i18n/provider.tsx';
import { AlertCircleIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';

interface FieldContextValue {
  id: string;
  describedBy?: string;
  invalid: boolean;
  required: boolean;
  disabled: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

/** Controls read ids/state from the nearest Field. Outside a Field they must get an aria-label. */
export const useField = () => use(FieldContext);

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  /** Show "(optional)" instead of "(required)" — pick one convention per product. */
  markOptional?: boolean;
  disabled?: boolean;
  labelHidden?: boolean;
  /** Id for the control; generated if omitted. Useful for error-summary links (#id). */
  id?: string;
  className?: string;
  children: ReactNode;
}

export function Field({
  label,
  hint,
  error,
  required = false,
  markOptional = false,
  disabled = false,
  labelHidden = false,
  id,
  className,
  children,
}: FieldProps) {
  const { t } = useWdsI18n();
  const auto = useId();
  const controlId = id ?? `field-${auto}`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  const marker =
    required && !markOptional ? t.required : !required && markOptional ? t.optional : null;

  return (
    <div data-slot="field" className={cn('flex flex-col gap-stack-xs', className)}>
      <label
        htmlFor={controlId}
        className={cn(
          labelHidden
            ? 'sr-only'
            : 'flex items-baseline gap-inline-xs text-label-md text-text-primary',
        )}
      >
        {label}
        {marker && <span className="text-caption text-text-muted">({marker})</span>}
      </label>
      <FieldContext
        value={{ id: controlId, describedBy, invalid: Boolean(error), required, disabled }}
      >
        {children}
      </FieldContext>
      {hint && (
        <p id={hintId} className="text-caption text-text-secondary">
          {hint}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          className="flex items-start gap-inline-xs text-caption text-feedback-danger-foreground"
        >
          <AlertCircleIcon size="sm" className="text-feedback-danger-icon" />
          {error}
        </p>
      )}
    </div>
  );
}

/** Shared control-box styling (Input wrapper, Textarea). */
export const controlBox = cn(
  'flex w-full items-center gap-(--wds-control-gap) rounded-(--wds-control-radius) border border-control-border bg-control-background text-text-primary',
  'transition-colors duration-fast hover:border-control-border-hover focus-within:border-control-border-focus wds-focus-ring-within',
  'data-[invalid=true]:border-control-border-invalid',
  // Match the control itself, not any disabled descendant: a native <select>'s hidden placeholder
  // <option disabled> would otherwise make every select look disabled (found by axe in the browser).
  'has-[input:disabled,select:disabled,textarea:disabled]:cursor-not-allowed has-[input:disabled,select:disabled,textarea:disabled]:border-disabled-border has-[input:disabled,select:disabled,textarea:disabled]:bg-disabled-background has-[input:disabled,select:disabled,textarea:disabled]:text-disabled-foreground',
  // Also match when controlBox is applied directly to a control element (Textarea, Radix Select.Trigger).
  'disabled:cursor-not-allowed disabled:border-disabled-border disabled:bg-disabled-background disabled:text-disabled-foreground',
  'data-[disabled]:cursor-not-allowed data-[disabled]:border-disabled-border data-[disabled]:bg-disabled-background data-[disabled]:text-disabled-foreground',
);
