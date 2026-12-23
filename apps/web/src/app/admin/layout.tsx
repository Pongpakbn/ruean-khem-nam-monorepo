import '@fontsource/ibm-plex-sans-thai-looped/thai-400.css';
import '@fontsource/ibm-plex-sans-thai-looped/latin-400.css';
import '@fontsource/ibm-plex-sans-thai-looped/thai-600.css';
import '@fontsource/ibm-plex-sans-thai-looped/latin-600.css';
import '@fontsource/trirong/thai-500.css';
import '@fontsource/trirong/latin-500.css';
import './admin.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Nav } from './_components/Nav';
import { Providers } from './_components/Providers';

export const metadata: Metadata = {
  title: 'หลังบ้านเรือนเข็มน้ำ',
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th">
      <body>
        <Nav />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
