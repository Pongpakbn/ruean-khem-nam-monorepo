'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const MENU = [
  ['/admin', 'ปฏิทิน', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
  ['/admin/bookings', 'การจอง', 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5'],
  ['/admin/settings', 'ตั้งค่า', 'M4 7h9M17 7h3M4 17h3M11 17h9M13 4.5v5M7 14.5v5'],
] as const;

export function Nav() {
  const pathname = usePathname();
  return (
    <nav aria-label="เมนูหลัก">
      <strong>เรือนเข็มน้ำ</strong>
      {MENU.map(([href, label, icon]) => {
        const current = href === '/admin' ? pathname === href : pathname.startsWith(href);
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
  );
}
