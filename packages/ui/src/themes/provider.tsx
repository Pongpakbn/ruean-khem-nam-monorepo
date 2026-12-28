'use client';
// Runtime theming: one provider per app, nested scopes anywhere.
// State lives on <html data-brand data-theme> (instant, no React re-render needed for CSS) and in
// cookies (so the next server render matches; no flash).
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  type ContrastPreference,
  type CookieNames,
  DEFAULT_COOKIES,
  type Density,
  type ModePreference,
  type ResolvedContrast,
  type ResolvedMode,
  writeCookie,
} from './config.ts';

const DARK_QUERY = '(prefers-color-scheme: dark)';
const CONTRAST_QUERY = '(prefers-contrast: more)';

function matchMediaSafe(query: string): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(query);
}

function subscribeSystem(onChange: () => void) {
  const mq = matchMediaSafe(DARK_QUERY);
  if (!mq) return () => {};
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}
const systemSnapshot = () => matchMediaSafe(DARK_QUERY)?.matches ?? false;
const serverSnapshot = () => false;
function subscribeContrast(onChange: () => void) {
  const mq = matchMediaSafe(CONTRAST_QUERY);
  if (!mq) return () => {};
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}
const contrastSnapshot = () => matchMediaSafe(CONTRAST_QUERY)?.matches ?? false;

export interface ThemeContextValue {
  brand: string;
  setBrand: (brand: string) => void;
  /** User preference: light | dark | system. */
  mode: ModePreference;
  setMode: (mode: ModePreference) => void;
  /** What is painted right now. */
  resolvedMode: ResolvedMode;
  /** comfortable (default) or compact: sets data-density on <html>. */
  density: Density;
  setDensity: (density: Density) => void;
  /** standard | more | system (follow prefers-contrast). */
  contrast: ContrastPreference;
  setContrast: (contrast: ContrastPreference) => void;
  /** What is applied right now: sets data-contrast on <html>. */
  resolvedContrast: ResolvedContrast;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
/** Nearest theme scope (provider root or a nested ThemeScope). */
const ScopeContext = createContext<{
  brand: string;
  mode: ResolvedMode;
  density: Density;
  contrast: ResolvedContrast;
} | null>(null);

export interface ThemeProviderProps {
  /** Usually fixed per app and rendered by the server (see readTheme). */
  brand: string;
  /** Initial preference, normally from readTheme on the server. Default "system". */
  mode?: ModePreference;
  /** Initial density, normally from readTheme. Default comfortable. */
  density?: Density;
  /** Initial contrast preference, normally from readTheme. Default system. */
  contrast?: ContrastPreference;
  cookies?: Partial<CookieNames>;
  children: ReactNode;
}

export function ThemeProvider({
  brand: initialBrand,
  mode: initialMode = 'system',
  density: initialDensity = 'comfortable',
  contrast: initialContrast = 'system',
  cookies,
  children,
}: ThemeProviderProps) {
  const names = { ...DEFAULT_COOKIES, ...cookies };
  const [brand, setBrandState] = useState(initialBrand);
  const [mode, setModeState] = useState<ModePreference>(initialMode);
  const systemDark = useSyncExternalStore(subscribeSystem, systemSnapshot, serverSnapshot);
  const resolvedMode: ResolvedMode = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;
  const [density, setDensityState] = useState<Density>(initialDensity);
  const [contrast, setContrastState] = useState<ContrastPreference>(initialContrast);
  const systemMore = useSyncExternalStore(subscribeContrast, contrastSnapshot, serverSnapshot);
  const resolvedContrast: ResolvedContrast =
    contrast === 'system' ? (systemMore ? 'more' : 'standard') : contrast;

  useEffect(() => {
    document.documentElement.dataset.brand = brand;
  }, [brand]);
  useEffect(() => {
    document.documentElement.dataset.theme = resolvedMode;
    document.documentElement.style.colorScheme = resolvedMode;
  }, [resolvedMode]);

  useEffect(() => {
    document.documentElement.dataset.density = density;
  }, [density]);
  useEffect(() => {
    document.documentElement.dataset.contrast = resolvedContrast;
  }, [resolvedContrast]);

  const setBrand = useCallback(
    (b: string) => {
      setBrandState(b);
      writeCookie(names.brand, b);
    },
    [names.brand],
  );
  const setMode = useCallback(
    (m: ModePreference) => {
      setModeState(m);
      writeCookie(names.mode, m);
    },
    [names.mode],
  );

  const setDensity = useCallback(
    (d: Density) => {
      setDensityState(d);
      writeCookie(names.density, d);
    },
    [names.density],
  );
  const setContrast = useCallback(
    (c: ContrastPreference) => {
      setContrastState(c);
      writeCookie(names.contrast, c);
    },
    [names.contrast],
  );

  const value = useMemo(
    () => ({
      brand,
      setBrand,
      mode,
      setMode,
      resolvedMode,
      density,
      setDensity,
      contrast,
      setContrast,
      resolvedContrast,
    }),
    [
      brand,
      setBrand,
      mode,
      setMode,
      resolvedMode,
      density,
      setDensity,
      contrast,
      setContrast,
      resolvedContrast,
    ],
  );
  const scope = useMemo(
    () => ({ brand, mode: resolvedMode, density, contrast: resolvedContrast }),
    [brand, resolvedMode, density, resolvedContrast],
  );
  return (
    <ThemeContext value={value}>
      <ScopeContext value={scope}>{children}</ScopeContext>
    </ThemeContext>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = use(ThemeContext);
  if (!ctx) throw new Error('useTheme() must be used inside <ThemeProvider>.');
  return ctx;
}

export interface ThemeScopeProps extends ComponentProps<'div'> {
  /** Defaults to the enclosing scope's brand. */
  brand?: string;
  /** Defaults to the enclosing scope's resolved mode. */
  mode?: ResolvedMode;
  /** Local density for this region (e.g. a compact data grid in a comfortable page). */
  density?: Density;
  /** Local increased-contrast region. */
  contrast?: ResolvedContrast;
}

/**
 * A nested theme region (an inverse hero, a dark sidebar in a light app).
 * Always writes BOTH data-brand and data-theme: the token CSS selects on the pair
 * (docs/architecture/04 §4.2), so a half-set scope would silently show the wrong theme.
 */
export function ThemeScope({
  brand,
  mode,
  density,
  contrast,
  children,
  ...props
}: ThemeScopeProps) {
  const parent = use(ScopeContext);
  const b = brand ?? parent?.brand;
  const m = mode ?? parent?.mode;
  if (!b || !m)
    throw new Error(
      '<ThemeScope> needs brand and mode, or an enclosing <ThemeProvider>/<ThemeScope> to inherit from.',
    );
  const d = density ?? parent?.density;
  const c = contrast ?? parent?.contrast;
  const nextScope = useMemo(
    () => ({ brand: b, mode: m, density: d ?? 'comfortable', contrast: c ?? 'standard' }),
    [b, m, d, c],
  );
  return (
    <div data-brand={b} data-theme={m} data-density={d} data-contrast={c} {...props}>
      <ScopeContext value={nextScope}>{children}</ScopeContext>
    </div>
  );
}
