import './globals.css';
import { readTheme, ThemeProvider, ThemeScript } from '@pongpakbn/themes';
import { WdsProvider } from '@pongpakbn/ui';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { Providers } from './_components/Providers';
import { Shell } from './_components/Shell';

export const metadata: Metadata = {
  title: 'หลังบ้านเรือนเข็มน้ำ',
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const theme = readTheme((name) => jar.get(name)?.value, {
    defaultBrand: 'default',
    fixedBrand: true,
  });
  return (
    <html
      lang="th"
      data-brand={theme.brand}
      data-theme={theme.ssrMode}
      data-contrast={theme.ssrContrast}
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
      </head>
      <body className="bg-background-canvas text-text-primary">
        <ThemeProvider brand={theme.brand} mode={theme.mode} contrast={theme.contrast}>
          <WdsProvider lang="th" currency="THB">
            <Providers>
              <Shell>{children}</Shell>
            </Providers>
          </WdsProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
