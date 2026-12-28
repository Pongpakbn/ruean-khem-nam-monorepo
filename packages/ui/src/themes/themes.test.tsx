import '@testing-library/jest-dom/vitest';
import { act, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cookieGetter, readTheme, themeScript } from './config.ts';
import { ThemeProvider, ThemeScope, useTheme } from './provider.tsx';
import { ThemeScript } from './theme-script.tsx';

// Controllable prefers-color-scheme.
let dark = false;
let moreContrast = false;
const listeners = new Set<() => void>();
beforeEach(() => {
  dark = false;
  moreContrast = false;
  listeners.clear();
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    get matches() {
      return query.includes('dark') ? dark : query.includes('contrast') ? moreContrast : false;
    },
    media: query,
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
  })) as unknown as typeof window.matchMedia;
  document.cookie
    .split(';')
    .forEach((c) => (document.cookie = `${c.split('=')[0]?.trim()}=; max-age=0; path=/`));
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.brand;
  delete document.documentElement.dataset.density;
  delete document.documentElement.dataset.contrast;
  document.documentElement.style.colorScheme = '';
});
afterEach(() => listeners.clear());
const setSystemDark = (v: boolean) => {
  dark = v;
  listeners.forEach((cb) => cb());
};
const setSystemMoreContrast = (v: boolean) => {
  moreContrast = v;
  listeners.forEach((cb) => cb());
};

describe('readTheme (server)', () => {
  const get = (jar: Record<string, string>) => (n: string) => jar[n];

  it('reads brand + mode, renders "system" as light for SSR', () => {
    expect(
      readTheme(get({ 'wds-brand': 'brand-b', 'wds-theme': 'dark' }), {
        defaultBrand: 'default',
        brands: ['default', 'brand-b'],
      }),
    ).toMatchObject({ brand: 'brand-b', mode: 'dark', ssrMode: 'dark' });
    expect(readTheme(get({}), { defaultBrand: 'default' })).toMatchObject({
      brand: 'default',
      mode: 'system',
      ssrMode: 'light',
    });
  });

  it('rejects unknown brands and garbage modes; fixedBrand ignores the cookie', () => {
    expect(
      readTheme(get({ 'wds-brand': 'evil', 'wds-theme': 'neon' }), {
        defaultBrand: 'default',
        brands: ['default'],
      }),
    ).toMatchObject({ brand: 'default', mode: 'system', ssrMode: 'light' });
    expect(
      readTheme(get({ 'wds-brand': 'brand-b' }), { defaultBrand: 'default', fixedBrand: true })
        .brand,
    ).toBe('default');
  });

  it('parses a raw Cookie header safely (including malformed encoding, missing =, and = in values)', () => {
    expect(cookieGetter('a=1; wds-theme=dark')('wds-theme')).toBe('dark');
    expect(cookieGetter(null)('wds-theme')).toBeUndefined();
    expect(cookieGetter('malformed; token=abc==; bad=%E0%A4%A; wds-brand=defa%75lt')('token')).toBe(
      'abc==',
    );
    expect(cookieGetter('malformed; token=abc==; bad=%E0%A4%A; wds-brand=defa%75lt')('bad')).toBe(
      '%E0%A4%A',
    );
    expect(
      cookieGetter('malformed; token=abc==; bad=%E0%A4%A; wds-brand=defa%75lt')('wds-brand'),
    ).toBe('default');
    expect(cookieGetter('malformed')('malforme')).toBeUndefined();
  });
});

describe('themeScript (no flash)', () => {
  const run = (opts?: Parameters<typeof themeScript>[0]) => new Function(themeScript(opts))();

  it('applies an explicit cookie', () => {
    document.cookie = 'wds-theme=dark; path=/';
    run();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('resolves "system" from prefers-color-scheme', () => {
    document.cookie = 'wds-theme=system; path=/';
    dark = true;
    run();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('uses defaultMode/defaultContrast when cookie value is invalid', () => {
    document.cookie = 'wds-theme=evil; path=/';
    document.cookie = 'wds-contrast=loud; path=/';
    dark = false;
    moreContrast = false;
    run({ defaultMode: 'dark', defaultContrast: 'more' });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.contrast).toBe('more');
  });

  it('escapes </script> tags and regex metacharacters in custom cookie names and decodes values', () => {
    const script = themeScript({
      cookies: { mode: '</script><script>alert(1)</script>', contrast: 'a.b+c' },
    });
    expect(script).not.toContain('</script>');
    expect(script).toContain('\\u003c/script\\u003e');

    document.cookie = 'a.b+c=more; path=/';
    document.cookie = 'axb+c=standard; path=/';
    run({ cookies: { contrast: 'a.b+c' } });
    expect(document.documentElement.dataset.contrast).toBe('more');
  });

  it('renders <ThemeScript> with nonce attribute', () => {
    const html = renderToStaticMarkup(<ThemeScript nonce="test-nonce" defaultMode="dark" />);
    expect(html).toContain('nonce="test-nonce"');
    expect(html).toContain('data-theme');
  });

  it('never throws when matchMedia is unavailable', () => {
    window.matchMedia = undefined as unknown as typeof window.matchMedia;
    expect(run).not.toThrow();
  });
});

function Controls() {
  const { mode, resolvedMode, setMode, setBrand, brand } = useTheme();
  return (
    <div>
      <p>{`${brand}:${mode}:${resolvedMode}`}</p>
      <button onClick={() => setMode('dark')}>dark</button>
      <button onClick={() => setMode('system')}>system</button>
      <button onClick={() => setBrand('default')}>default</button>
    </div>
  );
}

describe('ThemeProvider', () => {
  it('writes <html data-*> and cookies, follows the system while in "system"', () => {
    render(
      <ThemeProvider brand="default" mode="light">
        <Controls />
      </ThemeProvider>,
    );
    const html = document.documentElement;
    expect(html.dataset.brand).toBe('default');
    expect(html.dataset.theme).toBe('light');

    act(() => screen.getByText('dark').click());
    expect(html.dataset.theme).toBe('dark');
    expect(document.cookie).toContain('wds-theme=dark');

    act(() => screen.getByText('system').click());
    expect(html.dataset.theme).toBe('light');
    act(() => setSystemDark(true));
    expect(html.dataset.theme).toBe('dark');
    expect(screen.getByText('default:system:dark')).toBeInTheDocument();

    act(() => screen.getByText('default').click());
    expect(html.dataset.brand).toBe('default');
    expect(document.cookie).toContain('wds-brand=default');
  });

  it('useTheme outside a provider fails loudly', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Controls />)).toThrow(/inside <ThemeProvider>/);
  });
});

describe('density and contrast', () => {
  const get = (jar: Record<string, string>) => (n: string) => jar[n];

  it('readTheme reads them, ignores garbage, and renders "system" contrast as standard for SSR', () => {
    expect(
      readTheme(get({ 'wds-density': 'compact', 'wds-contrast': 'more' }), {
        defaultBrand: 'default',
      }),
    ).toMatchObject({ density: 'compact', contrast: 'more', ssrContrast: 'more' });
    expect(
      readTheme(get({ 'wds-density': 'tiny', 'wds-contrast': 'loud' }), {
        defaultBrand: 'default',
      }),
    ).toMatchObject({ density: 'comfortable', contrast: 'system', ssrContrast: 'standard' });
  });

  it('themeScript resolves contrast: cookie wins, "system" follows prefers-contrast', () => {
    const run = () => new Function(themeScript())();
    document.cookie = 'wds-contrast=more; path=/';
    run();
    expect(document.documentElement.dataset.contrast).toBe('more');
    document.cookie = 'wds-contrast=system; path=/';
    moreContrast = false;
    run();
    expect(document.documentElement.dataset.contrast).toBe('standard');
    moreContrast = true;
    run();
    expect(document.documentElement.dataset.contrast).toBe('more');
  });

  function Controls2() {
    const { density, setDensity, contrast, setContrast, resolvedContrast } = useTheme();
    return (
      <div>
        <p>{`${density}:${contrast}:${resolvedContrast}`}</p>
        <button onClick={() => setDensity('compact')}>compact</button>
        <button onClick={() => setContrast('more')}>more</button>
        <button onClick={() => setContrast('system')}>system</button>
      </div>
    );
  }

  it('ThemeProvider sets data-density / data-contrast, persists cookies, and follows prefers-contrast', () => {
    render(
      <ThemeProvider brand="default" mode="light">
        <Controls2 />
      </ThemeProvider>,
    );
    const html = document.documentElement;
    expect(html.dataset.density).toBe('comfortable');
    expect(html.dataset.contrast).toBe('standard');

    act(() => screen.getByText('compact').click());
    expect(html.dataset.density).toBe('compact');
    expect(document.cookie).toContain('wds-density=compact');

    act(() => screen.getByText('more').click());
    expect(html.dataset.contrast).toBe('more');
    expect(document.cookie).toContain('wds-contrast=more');

    act(() => screen.getByText('system').click());
    expect(html.dataset.contrast).toBe('standard');
    expect(screen.getByText('compact:system:standard')).toBeInTheDocument();

    act(() => setSystemMoreContrast(true));
    expect(html.dataset.contrast).toBe('more');
    expect(screen.getByText('compact:system:more')).toBeInTheDocument();
  });

  it('ThemeProvider sets colorScheme and survives missing matchMedia', () => {
    window.matchMedia = undefined as unknown as typeof window.matchMedia;
    render(
      <ThemeProvider brand="default" mode="dark">
        <Controls2 />
      </ThemeProvider>,
    );
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('ThemeScope inherits contrast and density from ThemeProvider and supports local reset', () => {
    render(
      <ThemeProvider brand="default" mode="light" density="compact" contrast="more">
        <ThemeScope mode="dark" data-testid="inherited">
          <ThemeScope density="comfortable" contrast="standard" data-testid="reset" />
        </ThemeScope>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('inherited')).toHaveAttribute('data-theme', 'dark');
    expect(screen.getByTestId('inherited')).toHaveAttribute('data-density', 'compact');
    expect(screen.getByTestId('inherited')).toHaveAttribute('data-contrast', 'more');
    expect(screen.getByTestId('reset')).toHaveAttribute('data-density', 'comfortable');
    expect(screen.getByTestId('reset')).toHaveAttribute('data-contrast', 'standard');
  });

  it('ThemeScope can set a local density and contrast', () => {
    render(
      <ThemeScope brand="default" mode="light" density="compact" contrast="more" data-testid="s" />,
    );
    expect(screen.getByTestId('s')).toHaveAttribute('data-density', 'compact');
    expect(screen.getByTestId('s')).toHaveAttribute('data-contrast', 'more');
  });
});

describe('ThemeScope', () => {
  it('always sets both attributes, inheriting brand from the provider', () => {
    render(
      <ThemeProvider brand="default" mode="light">
        <ThemeScope mode="dark" data-testid="outer">
          <ThemeScope brand="default" data-testid="inner" />
        </ThemeScope>
      </ThemeProvider>,
    );
    const outer = screen.getByTestId('outer');
    expect(outer).toHaveAttribute('data-brand', 'default');
    expect(outer).toHaveAttribute('data-theme', 'dark');
    const inner = screen.getByTestId('inner');
    expect(inner).toHaveAttribute('data-brand', 'default');
    expect(inner).toHaveAttribute('data-theme', 'dark'); // inherited from the nearest scope, not the root
  });

  it('works standalone with both props, and refuses to guess without them', () => {
    render(<ThemeScope brand="default" mode="dark" data-testid="s" />);
    expect(screen.getByTestId('s')).toHaveAttribute('data-theme', 'dark');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<ThemeScope mode="dark" />)).toThrow(/needs brand and mode/);
  });
});
