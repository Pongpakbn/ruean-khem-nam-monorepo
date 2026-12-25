import {
  BedDoubleIcon,
  CalendarIcon,
  DatabaseIcon,
  GridIcon,
  HistoryIcon,
  ListIcon,
  SettingsIcon,
  UserIcon,
} from '@pongpakbn/icons';

const MENU = [
  { href: '/', label: 'แดชบอร์ด', hint: 'งานค้างและคนเข้าออก', Icon: GridIcon },
  { href: '/calendar', label: 'ปฏิทิน', hint: 'วันว่างทั้งเดือน', Icon: CalendarIcon },
  { href: '/bookings', label: 'การจอง', hint: 'รายการจองทั้งหมด', Icon: BedDoubleIcon },
  { href: '/money', label: 'การเงิน', hint: 'เงินเข้า เงินออก', Icon: DatabaseIcon },
  { href: '/customers', label: 'ลูกค้า', hint: 'รายชื่อ ประวัติการมาพัก และขาประจำ', Icon: UserIcon },
  { href: '/assets', label: 'ทรัพย์สินและงานซ่อม', hint: 'รายการของและงานซ่อมค้าง', Icon: ListIcon },
  { href: '/history', label: 'บันทึกการใช้งาน', hint: 'ใครแก้อะไรเมื่อไร', Icon: HistoryIcon },
  { href: '/settings', label: 'ตั้งค่า', hint: 'ราคา บัญชีรับโอน LINE และเว็บลูกค้า', Icon: SettingsIcon },
] as const;

export type MenuHref = (typeof MENU)[number]['href'];

/** กลุ่มในเมนูซ้าย */
export const MENU_GROUPS = [
  { label: 'งานประจำวัน', items: MENU.slice(0, 3) },
  { label: 'บริหารจัดการ', items: MENU.slice(3, 6) },
  { label: 'ระบบ', items: MENU.slice(6) },
];

/** บนมือถือเมนูล่างมีที่ 5 ช่อง ที่เหลืออยู่ในหน้าเพิ่มเติม */
export const MAIN = MENU.slice(0, 4);
export const MORE = MENU.slice(4);

export const isCurrent = (href: string, pathname: string) =>
  href === '/' ? pathname === href : pathname.startsWith(href);
