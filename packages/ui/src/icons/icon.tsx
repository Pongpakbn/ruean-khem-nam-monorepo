// Icon base. Server-component safe (no hooks, no directive).
// Size comes from size.icon.* tokens via inline var() (with px fallbacks), so icons work in any app
// that loads the token CSS, with or without Tailwind scanning this package.
import type { ReactNode, Ref, SVGProps } from 'react';

export type IconSize = 'sm' | 'md' | 'lg' | 'inherit';

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children' | 'ref'> {
  /** sm 16px · md 20px · lg 24px (size.icon.* tokens) · inherit = 1em (follows font size). */
  size?: IconSize;
  /** Accessible name. Omit for decorative icons (default: aria-hidden). */
  label?: string;
  ref?: Ref<SVGSVGElement>;
}

const SIZE: Record<IconSize, string> = {
  sm: 'var(--wds-size-icon-sm, 1rem)',
  md: 'var(--wds-size-icon-md, 1.25rem)',
  lg: 'var(--wds-size-icon-lg, 1.5rem)',
  inherit: '1em',
};

const pascal = (s: string) => s.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());

export function createIcon(
  name: string,
  shapes: ReactNode,
  { directional = false }: { directional?: boolean } = {},
) {
  function Icon({ size = 'md', label, style, strokeWidth = 1.75, ...props }: IconProps) {
    const dim = SIZE[size];
    const named = Boolean(label || props['aria-label'] || props['aria-labelledby']);
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
        data-slot="icon"
        data-icon={name}
        data-directional={directional || undefined}
        role={named ? 'img' : undefined}
        aria-label={label}
        aria-hidden={named ? undefined : true}
        style={{ width: dim, height: dim, flexShrink: 0, ...style }}
        {...props}
      >
        {shapes}
      </svg>
    );
  }
  Icon.displayName = `${pascal(name)}Icon`;
  return Icon;
}
