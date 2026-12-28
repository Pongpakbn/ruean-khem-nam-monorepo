'use client';
// Textarea — contract: docs/architecture/05 §Textarea. With maxLength + showCount, the visible counter
// is linked via aria-describedby, and a polite live region speaks only at 80%, 90% and 100%.
import { type ComponentProps, useEffect, useId, useRef, useState } from 'react';
import { format, useWdsI18n } from '../i18n/provider.tsx';
import { cn } from '../lib/cn.ts';
import { controlBox, useField } from './field.tsx';

export interface TextareaProps extends ComponentProps<'textarea'> {
  showCount?: boolean;
  invalid?: boolean;
}

const THRESHOLDS = [0.8, 0.9, 1];

export function Textarea({
  showCount = false,
  maxLength,
  invalid,
  rows = 3,
  className,
  id,
  value,
  defaultValue,
  onChange,
  disabled,
  required,
  ...props
}: TextareaProps) {
  const field = useField();
  const { t } = useWdsI18n();
  const countId = useId();
  const [inner, setInner] = useState(String(defaultValue ?? ''));
  const text = value !== undefined ? String(value) : inner;
  const isInvalid = invalid ?? field?.invalid ?? false;
  const counting = showCount && maxLength !== undefined;
  const crossed = counting
    ? THRESHOLDS.filter((th) => text.length >= Math.ceil(maxLength * th)).length
    : 0;

  // Speak only when crossing a higher threshold (80%, 90%, 100%), not on every subsequent keystroke.
  const prevCrossed = useRef(crossed);
  const [liveMessage, setLiveMessage] = useState('');
  useEffect(() => {
    if (counting && crossed > prevCrossed.current) {
      setLiveMessage(format(t.characterLimit, { remaining: Math.max(0, maxLength - text.length) }));
    } else if (!counting || crossed === 0) {
      setLiveMessage('');
    }
    prevCrossed.current = crossed;
  }, [counting, crossed, maxLength, text.length, t.characterLimit]);

  const ariaDescribedBy =
    [field?.describedBy, counting ? countId : undefined, props['aria-describedby']]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <div className="flex flex-col gap-stack-xs">
      <textarea
        id={id ?? field?.id}
        rows={rows}
        maxLength={maxLength}
        value={value}
        defaultValue={value === undefined ? defaultValue : undefined}
        disabled={disabled ?? field?.disabled}
        required={required ?? field?.required}
        aria-invalid={isInvalid || undefined}
        onChange={(e) => {
          if (value === undefined) setInner(e.target.value);
          onChange?.(e);
        }}
        data-slot="control"
        data-invalid={isInvalid}
        className={cn(
          controlBox,
          'wds-focus-ring min-h-control-lg resize-y px-inline-md py-inset-xs text-body-md placeholder:text-control-placeholder',
          className,
        )}
        {...props}
        aria-describedby={ariaDescribedBy}
      />
      {counting && (
        <>
          <p id={countId} className="self-end text-caption text-text-secondary tabular-nums">
            {format(t.characterCount, { count: text.length, max: maxLength })}
          </p>
          <span aria-live="polite" className="sr-only">
            {liveMessage}
          </span>
        </>
      )}
    </div>
  );
}
