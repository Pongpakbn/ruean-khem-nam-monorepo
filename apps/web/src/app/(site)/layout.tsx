import './site.css';
import { readTheme, ThemeProvider, ThemeScript } from '@pongpakbn/themes';
import { WdsProvider } from '@pongpakbn/ui';
import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'เรือนเข็มน้ำ' };
export const viewport: Viewport = { themeColor: '#09090b' };

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  // ไม่มีปุ่มเลือกธีมในหน้านี้ ใช้ตามที่ตั้งไว้ในเครื่อง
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
      <body className="overflow-x-clip bg-background-canvas text-body-md text-text-primary">
        <ThemeProvider brand={theme.brand} mode={theme.mode} contrast={theme.contrast}>
          <WdsProvider lang="th" currency="THB">
            {children}
          </WdsProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
