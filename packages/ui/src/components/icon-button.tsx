'use client';
import { cva } from 'class-variance-authority';
// IconButton — contract: docs/architecture/05 §IconButton. `label` is required (TypeScript-enforced)
// and becomes both the accessible name and the tooltip text.
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import { buttonVariants } from './button.tsx';
import { Tooltip } from './tooltip.tsx';

const square = cva('px-0', {
  variants: {
    size: {
      sm: 'size-(--wds-button-height-sm) [&_svg]:size-icon-sm!',
      md: 'size-(--wds-button-height-md) [&_svg]:size-icon-md!',
      lg: 'size-(--wds-button-height-lg) [&_svg]:size-icon-lg!',
    },
  },
  defaultVariants: { size: 'md' },
});

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children' | 'aria-label'> {
  icon: ReactNode;
  label: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  /** Show `label` as a tooltip on hover/focus. Default true. */
  tooltip?: boolean;
  /** Toggle buttons: sets aria-pressed. The label must not change when toggled. */
  pressed?: boolean;
}

export function IconButton({
  icon,
  label,
  variant = 'ghost',
  size = 'md',
  tooltip = true,
  pressed,
  className,
  type,
  ...props
}: IconButtonProps) {
  const button = (
    <button
      type={type ?? 'button'}
      data-slot="icon-button"
      aria-label={label}
      aria-pressed={pressed}
      className={cn(
        buttonVariants({ variant, size }),
        square({ size }),
        // Coarse pointers get a 44px hit area even when the visual button is smaller.
        'relative pointer-coarse:after:absolute pointer-coarse:after:-inset-(--wds-space-inset-xs) pointer-coarse:after:content-[""]',
        pressed && 'bg-interactive-selected text-interactive-selected-foreground',
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className="inline-flex">
        {icon}
      </span>
    </button>
  );
  return tooltip ? <Tooltip content={label}>{button}</Tooltip> : button;
}
