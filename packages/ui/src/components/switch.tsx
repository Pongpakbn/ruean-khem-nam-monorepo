'use client';
import { Switch as S } from 'radix-ui';
// Switch — contract: docs/architecture/05 §Switch. Radix Switch (role="switch"). The label names the
// setting ("Notifications"), not the action. State is shown by thumb position + track color.
import { type ReactNode, useId } from 'react';
import { cn } from '../lib/cn.ts';

export interface SwitchProps {
  label: ReactNode;
  description?: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
}

export function Switch({ label, description, id, className, ...props }: SwitchProps) {
  const auto = useId();
  const switchId = id ?? `switch-${auto}`;
  const descId = description ? `${switchId}-desc` : undefined;
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-inline-md pointer-coarse:min-h-touch-target',
        className,
      )}
    >
      <div className="flex flex-col">
        <label
          htmlFor={switchId}
          className={cn(
            'cursor-pointer text-label-md text-text-primary',
            props.disabled && 'cursor-not-allowed text-disabled-foreground',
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
      <S.Root
        id={switchId}
        data-slot="switch"
        aria-describedby={descId}
        className={cn(
          'wds-focus-ring relative inline-flex h-icon-lg w-control-lg shrink-0 items-center rounded-pill transition-colors duration-fast',
          'data-[state=checked]:bg-control-checked data-[state=unchecked]:bg-control-track',
          'disabled:cursor-not-allowed disabled:bg-disabled-background',
        )}
        {...props}
      >
        <S.Thumb
          className={cn(
            'absolute size-icon-md rounded-pill bg-control-thumb shadow-raised transition-[inset-inline-start] duration-fast ease-standard',
            'data-[state=unchecked]:start-[2px] data-[state=checked]:start-[calc(100%-var(--wds-size-icon-md)-2px)]',
          )}
        />
      </S.Root>
    </div>
  );
}
