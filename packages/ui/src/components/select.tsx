'use client';
import { Select as S } from 'radix-ui';
// Select — contract: docs/architecture/05 §Select. Pick one option from a short, known list (≤ ~15);
// longer or searchable lists → Combobox (Phase 3). Radix Select by default; `native` renders a real
// <select> (best on touch devices: OS picker, Thai input, screen readers).
import type { ReactNode } from 'react';
import { useWdsI18n } from '../i18n/provider.tsx';
import { CheckIcon, ChevronDownIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';
import { controlBox, useField } from './field.tsx';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}
export interface SelectOptionGroup {
  label: string;
  options: SelectOption[];
}

const heights = { sm: 'h-control-sm', md: 'h-control-md', lg: 'h-control-lg' } as const;

export interface SelectProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  /** Flat options or groups. Alternatively pass SelectItem/SelectGroup children. */
  options?: (SelectOption | SelectOptionGroup)[];
  children?: ReactNode;
  size?: keyof typeof heights;
  invalid?: boolean;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  className?: string;
  'aria-label'?: string;
  /** Render a native <select>. Recommended for mobile-first forms. */
  native?: boolean;
}

const isGroup = (o: SelectOption | SelectOptionGroup): o is SelectOptionGroup => 'options' in o;

export function Select({
  value,
  defaultValue,
  onValueChange,
  placeholder,
  options,
  children,
  size = 'md',
  invalid,
  disabled,
  required,
  name,
  id,
  className,
  native = false,
  ...aria
}: SelectProps) {
  const field = useField();
  const { t } = useWdsI18n();
  const isInvalid = invalid ?? field?.invalid ?? false;
  const common = {
    id: id ?? field?.id,
    'aria-describedby': field?.describedBy,
    'aria-invalid': isInvalid || undefined,
    'aria-label': aria['aria-label'],
  };
  const isDisabled = disabled ?? field?.disabled;
  const isRequired = required ?? field?.required;

  if (native) {
    return (
      <div
        data-slot="control"
        data-invalid={isInvalid}
        className={cn(controlBox, heights[size], 'relative', className)}
      >
        <select
          {...common}
          name={name}
          value={value}
          defaultValue={value === undefined ? (defaultValue ?? '') : undefined}
          disabled={isDisabled}
          required={isRequired}
          onChange={(e) => onValueChange?.(e.target.value)}
          className="h-full w-full appearance-none bg-transparent ps-inline-md pe-inset-xl text-body-md text-inherit outline-none"
        >
          <option value="" disabled hidden>
            {placeholder ?? t.selectPlaceholder}
          </option>
          {options?.map((o) =>
            isGroup(o) ? (
              <optgroup key={o.label} label={o.label}>
                {o.options.map((x) => (
                  <option key={x.value} value={x.value} disabled={x.disabled}>
                    {x.label}
                  </option>
                ))}
              </optgroup>
            ) : (
              <option key={o.value} value={o.value} disabled={o.disabled}>
                {o.label}
              </option>
            ),
          )}
        </select>
        <ChevronDownIcon
          size="sm"
          className="pointer-events-none absolute end-inline-md text-text-secondary"
        />
      </div>
    );
  }

  return (
    <S.Root
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      disabled={isDisabled}
      required={isRequired}
      name={name}
    >
      <S.Trigger
        {...common}
        data-slot="control"
        data-invalid={isInvalid}
        className={cn(
          controlBox,
          'wds-focus-ring justify-between px-inline-md text-start text-body-md data-[placeholder]:text-control-placeholder disabled:data-[placeholder]:text-disabled-foreground',
          heights[size],
          className,
        )}
      >
        <span className="min-w-0 truncate">
          <S.Value placeholder={placeholder ?? t.selectPlaceholder} />
        </span>
        <S.Icon asChild>
          <ChevronDownIcon size="sm" className="text-text-secondary" />
        </S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content
          data-slot="select-content"
          position="popper"
          sideOffset={4}
          collisionPadding={8}
          className="wds-anim-pop z-dropdown max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-container-sm border border-border-subtle bg-surface-overlay text-text-primary shadow-overlay"
        >
          <S.Viewport className="p-inset-xs">
            {options?.map((o) =>
              isGroup(o) ? (
                <SelectGroup key={o.label} label={o.label}>
                  {o.options.map((x) => (
                    <SelectItem key={x.value} value={x.value} disabled={x.disabled}>
                      {x.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ) : (
                <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
                  {o.label}
                </SelectItem>
              ),
            )}
            {children}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}

export function SelectItem({
  value,
  disabled,
  children,
  className,
}: {
  value: string;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <S.Item
      value={value}
      disabled={disabled}
      className={cn(
        'relative flex min-h-control-sm cursor-default select-none items-center rounded-control-sm py-inset-xs ps-inline-md pe-inset-xl text-body-md outline-none pointer-coarse:min-h-touch-target',
        'data-[highlighted]:bg-interactive-hover data-[state=checked]:bg-interactive-selected data-[disabled]:text-disabled-foreground',
        className,
      )}
    >
      <S.ItemText>{children}</S.ItemText>
      <S.ItemIndicator className="absolute end-inline-sm inline-flex">
        <CheckIcon size="sm" />
      </S.ItemIndicator>
    </S.Item>
  );
}

export function SelectGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <S.Group>
      <S.Label className="px-inline-md pb-inset-xs pt-inset-sm text-label-sm text-text-secondary">
        {label}
      </S.Label>
      {children}
    </S.Group>
  );
}

export function SelectSeparator() {
  return <S.Separator className="my-stack-xs h-px bg-border-subtle" />;
}
