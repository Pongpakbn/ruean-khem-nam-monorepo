import './site.css';
import { readTheme, ThemeProvider, ThemeScript } from '@pongpakbn/themes';
import { WdsProvider } from '@pongpakbn/ui';
import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'เรือนเข็มน้ำ',
  // รูปตอนแชร์ลิงก์ต้องเป็นที่อยู่เต็มของเว็บจริง
  metadataBase: new URL(process.env.SITE_URL || 'http://localhost:3000'),
};
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f2eee5' },
    { media: '(prefers-color-scheme: dark)', color: '#1b1a17' },
  ],
};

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
      <body className="overflow-x-clip text-body-md" data-editorial="wabi">
        <div className="wabi-grain" aria-hidden="true" />
        <ThemeProvider brand={theme.brand} mode={theme.mode} contrast={theme.contrast}>
          <WdsProvider lang="th" currency="THB">
            {children}
          </WdsProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
