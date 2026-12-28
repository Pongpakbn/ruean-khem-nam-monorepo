'use client';
// FileDropzone — pick one file by dropping it or clicking, instead of the browser's own
// "Choose file / No file chosen" input (which is not localized and cannot be styled).
// The real <input type="file"> stays in the DOM, visually hidden, so labels (<Label htmlFor>),
// keyboard focus, form semantics and the browser's accept filter keep working. Drops ignore the
// accept attribute, so check the file type in onFileChange when it matters.
import { useId, useRef, useState } from 'react';
import { format, useWdsI18n } from '../i18n/provider.tsx';
import { CheckCircleIcon, UploadIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';
import { useField } from './field.tsx';

export interface FileDropzoneProps {
  id?: string;
  /** Same as <input accept>, e.g. ".pdf,application/pdf". */
  accept?: string;
  /** The chosen file (controlled). */
  file: File | null;
  onFileChange: (file: File | null) => void;
  disabled?: boolean;
  invalid?: boolean;
  /** One line under the main text while empty, e.g. "PDF up to 20 MB". */
  hint?: string;
  name?: string;
  className?: string;
}

/** "820 KB" / "1.4 MB" in the active locale. */
export function formatFileSize(bytes: number, locale: string): string {
  if (bytes <= 0)
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(0)} KB`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1)
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mb)} MB`;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

export function FileDropzone({
  id,
  accept,
  file,
  onFileChange,
  disabled,
  invalid,
  hint,
  name,
  className,
}: FileDropzoneProps) {
  const field = useField();
  const { t, locale } = useWdsI18n();
  const fallbackId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = id ?? field?.id ?? fallbackId;
  const isDisabled = disabled ?? field?.disabled ?? false;
  const isInvalid = invalid ?? field?.invalid ?? false;
  const [dragging, setDragging] = useState(false);

  const zoneProps = {
    'data-slot': 'file-dropzone',
    'data-dragging': dragging || undefined,
    'data-invalid': isInvalid || undefined,
    'aria-disabled': isDisabled || undefined,
    onDragOver: (event: React.DragEvent) => {
      if (isDisabled) return;
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: (event: React.DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
    },
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      setDragging(false);
      if (isDisabled) return;
      const dropped = event.dataTransfer.files?.[0];
      if (dropped) onFileChange(dropped);
    },
    className: cn(
      'flex min-h-control-lg cursor-pointer flex-col items-center justify-center gap-stack-xs rounded-container-sm border border-dashed px-inset-md py-inset-lg text-center transition-colors duration-fast',
      'wds-focus-ring-within',
      dragging
        ? 'border-action-primary-default bg-action-primary-subtle'
        : 'border-border-default bg-background-subtle hover:bg-interactive-hover',
      isInvalid && 'border-feedback-danger-border',
      isDisabled && 'cursor-not-allowed text-disabled-foreground hover:bg-background-subtle',
      className,
    ),
  };

  const inner = (
    <>
      <input
        ref={inputRef}
        id={inputId}
        name={name}
        type="file"
        accept={accept}
        disabled={isDisabled}
        aria-invalid={isInvalid || undefined}
        aria-describedby={field?.describedBy}
        className="sr-only"
        onChange={(event) => {
          const picked = event.target.files?.[0] ?? null;
          // Clear value so picking the same file again after a reset still fires onChange.
          event.currentTarget.value = '';
          onFileChange(picked);
        }}
      />
      {file ? (
        <>
          <CheckCircleIcon size="lg" aria-hidden="true" className="text-feedback-success-icon" />
          <span className="max-w-full truncate text-label-md text-text-primary">{file.name}</span>
          <span className="text-caption text-text-secondary">
            {format(t.dropzoneReplace, { size: formatFileSize(file.size, locale) })}
          </span>
        </>
      ) : (
        <>
          <UploadIcon size="lg" aria-hidden="true" className="text-text-secondary" />
          <span
            className={cn(
              'text-label-md',
              isDisabled ? 'text-disabled-foreground' : 'text-text-primary',
            )}
          >
            {t.dropzoneIdle}
          </span>
          {hint && <span className="text-caption text-text-secondary">{hint}</span>}
        </>
      )}
    </>
  );

  // Inside <Field>, Field already renders the <label htmlFor={inputId}>; use a clickable container to avoid dual labels.
  if (field) {
    return (
      <div
        {...zoneProps}
        onClick={(event) => {
          if (event.target !== inputRef.current && !isDisabled) inputRef.current?.click();
        }}
      >
        {inner}
      </div>
    );
  }

  return (
    <label htmlFor={inputId} {...zoneProps}>
      {inner}
    </label>
  );
}
