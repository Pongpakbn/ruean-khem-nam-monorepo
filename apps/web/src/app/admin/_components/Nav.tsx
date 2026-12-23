'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** บนมือถือเมนูล่างมีที่ 5 ช่อง ที่เหลืออยู่ในหน้าเพิ่มเติม */
export const MENU = [
  ['/admin', 'วันนี้', 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'],
  ['/admin/calendar', 'ปฏิทิน', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
  ['/admin/bookings', 'การจอง', 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5'],
  [
    '/admin/money',
    'เงิน',
    'M3 6h18v12H3zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5M6 12h.01M18 12h.01',
  ],
  ['/admin/customers', 'ลูกค้า', 'M12 12a4 4 0 100-8 4 4 0 000 8M4 20c1-4 4-5 8-5s7 1 8 5'],
  ['/admin/assets', 'ทรัพย์สิน', 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'],
  ['/admin/settings', 'ตั้งค่า', 'M4 7h9M17 7h3M4 17h3M11 17h9M13 4.5v5M7 14.5v5'],
] as const;
export const MORE = MENU.slice(4);

export const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
);

export function Nav() {
  const pathname = usePathname();
  const isOpen = (href: string) =>
    href === '/admin' ? pathname === href : pathname.startsWith(href);
  return (
    <nav aria-label="เมนูหลัก">
      <strong>เรือนเข็มน้ำ</strong>
      {MENU.map(([href, label, icon], i) => (
        <Link
          key={href}
          href={href}
          className={i < 4 ? undefined : 'wide-only'}
          aria-current={isOpen(href) ? 'page' : undefined}
        >
          <Icon d={icon} />
          {label}
        </Link>
      ))}
      <Link
        href="/admin/more"
        className="narrow-only"
        aria-current={
          isOpen('/admin/more') || MORE.some(([href]) => isOpen(href)) ? 'page' : undefined
        }
      >
        <Icon d="M7 12a1.5 1.5 0 10-3 0 1.5 1.5 0 003 0M13.5 12a1.5 1.5 0 10-3 0 1.5 1.5 0 003 0M20 12a1.5 1.5 0 10-3 0 1.5 1.5 0 003 0" />
        เพิ่มเติม
      </Link>
    </nav>
  );
}
