import type { ReactNode } from 'react';
import { EditBookingPage, NewBookingPage } from './pages/BookingFormPages';
import { BookingPage } from './pages/BookingPage';
import { BookingsPage } from './pages/BookingsPage';
import { CalendarPage } from './pages/CalendarPage';
import { SettingsPage } from './pages/SettingsPage';
import { Link, useLocation } from './router';

const MENU = [
  ['/', 'ปฏิทิน', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
  ['/bookings', 'การจอง', 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5'],
  ['/settings', 'ตั้งค่า', 'M4 7h9M17 7h3M4 17h3M11 17h9M13 4.5v5M7 14.5v5'],
] as const;

function page(path: string): ReactNode {
  if (path === '/') return <CalendarPage />;
  if (path === '/bookings') return <BookingsPage />;
  if (path === '/bookings/new') return <NewBookingPage />;
  if (path === '/settings') return <SettingsPage />;
  const [, id, edit] = path.match(/^\/bookings\/([^/]+)(\/edit)?$/) ?? [];
  if (id) return edit ? <EditBookingPage id={id} /> : <BookingPage id={id} />;
  return (
    <main>
      <h1>ไม่พบหน้านี้</h1>
      <Link href="/">กลับไปปฏิทิน</Link>
    </main>
  );
}

export function App() {
  const { pathname } = useLocation();
  return (
    <>
      <nav aria-label="เมนูหลัก">
        <strong>เรือนเข็มน้ำ</strong>
        {MENU.map(([href, label, icon]) => {
          const current = href === '/' ? pathname === '/' : pathname.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={current ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={icon} />
              </svg>
              {label}
            </Link>
          );
        })}
      </nav>
      {page(pathname)}
    </>
  );
}
