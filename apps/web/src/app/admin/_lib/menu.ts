import {
  BedDoubleIcon,
  CalendarIcon,
  DatabaseIcon,
  GridIcon,
  ListIcon,
  SettingsIcon,
  UserIcon,
} from '@pongpakbn/icons';

export const MENU = [
  { href: '/admin', label: 'แดชบอร์ด', Icon: GridIcon },
  { href: '/admin/calendar', label: 'ปฏิทิน', Icon: CalendarIcon },
  { href: '/admin/bookings', label: 'การจอง', Icon: BedDoubleIcon },
  { href: '/admin/money', label: 'เงิน', Icon: DatabaseIcon },
  { href: '/admin/customers', label: 'ลูกค้า', Icon: UserIcon },
  { href: '/admin/assets', label: 'ทรัพย์สิน', Icon: ListIcon },
  { href: '/admin/settings', label: 'ตั้งค่า', Icon: SettingsIcon },
] as const;

/** บนมือถือเมนูล่างมีที่ 5 ช่อง ที่เหลืออยู่ในหน้าเพิ่มเติม */
export const MAIN = MENU.slice(0, 4);
export const MORE = MENU.slice(4);

export const isCurrent = (href: string, pathname: string) =>
  href === '/admin' ? pathname === href : pathname.startsWith(href);
