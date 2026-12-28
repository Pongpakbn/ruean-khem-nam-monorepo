'use client';
// ThemeToggle + useResolvedTheme — contract: docs/architecture/05 §ThemeToggle. A sun/moon button that flips light and dark.
// It does not own the theme: pass `value` and `onChange` (from `useTheme()` in @rkn/themes, or your own state).
// Without `value` it reads the page's resolved theme with useResolvedTheme(), which is safe to server-render.
import { useSyncExternalStore } from 'react';
import { useWdsI18n } from '../i18n/provider.tsx';
import { MoonIcon, SunIcon } from '../icons/index.ts';
import { IconButton, type IconButtonProps } from './icon-button.tsx';

export type ResolvedTheme = 'light' | 'dark';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}
const read = (): ResolvedTheme =>
  document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';

/**
 * The theme in force on `<html data-theme>`, kept in sync when anything changes it. Renders `light` on the server and
 * during hydration, then the real value, so it never throws (`document is not defined`) and never mismatches.
 */
export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribe, read, () => 'light');
}

export interface ThemeToggleProps
  extends Omit<
    IconButtonProps,
    'icon' | 'label' | 'onClick' | 'onChange' | 'pressed' | 'children'
  > {
  /** The theme now. Default: useResolvedTheme(). */
  value?: ResolvedTheme;
  /** Called with the theme to switch to. */
  onChange?: (next: ResolvedTheme) => void;
  /** Overrides the automatic name ("Switch to dark mode" / "Switch to light mode"). */
  label?: string;
}

export function ThemeToggle({
  value,
  onChange,
  label,
  variant = 'ghost',
  ...props
}: ThemeToggleProps) {
  const { t } = useWdsI18n();
  const observed = useResolvedTheme();
  const current = value ?? observed;
  const next: ResolvedTheme = current === 'dark' ? 'light' : 'dark';
  return (
    <IconButton
      data-slot="theme-toggle"
      variant={variant}
      label={label ?? (next === 'dark' ? t.switchToDark : t.switchToLight)}
      icon={current === 'dark' ? <MoonIcon /> : <SunIcon />}
      onClick={() => onChange?.(next)}
      {...props}
    />
  );
}
