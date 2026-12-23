import {
  type Activity,
  type BookingView,
  daysBetween,
  type Settings,
  STATUS_LABEL,
  type Stay,
  TIME_ZONE,
} from '@rkn/shared';
import { useEffect, useState } from 'react';

const dateFormat = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('th-TH', { ...o, timeZone: 'UTC' });
  return (date: string) => f.format(new Date(`${date}T00:00:00Z`));
};
export const shortDate = dateFormat({ weekday: 'short', day: 'numeric', month: 'short' });
export const longDate = dateFormat({
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
export const monthName = dateFormat({ month: 'long', year: 'numeric' });

const clock = new Intl.DateTimeFormat('th-TH', {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
export const dateTime = (ms: number) => `${clock.format(ms)} น.`;

export const baht = (n: number) => `${n.toLocaleString('th-TH')} บาท`;
export const nightsText = (checkIn: string, checkOut: string) =>
  `${daysBetween(checkIn, checkOut)} คืน`;

export const describeStay = (s: Stay) =>
  [
    s.cabin && 'บ้านพัก',
    s.extraBeds > 0 && `เตียงเสริม ${s.extraBeds}`,
    s.campGuests > 0 && `กางเต็นท์ ${s.campGuests} คน`,
  ]
    .filter(Boolean)
    .join(' + ');

export const phoneText = (p: string) =>
  /^0\d{9}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3, 6)}-${p.slice(6)}` : p;

export function timeLeft(until: number, now: number): string {
  const m = Math.max(0, Math.ceil((until - now) / 60_000));
  return m >= 60 ? `${Math.floor(m / 60)} ชม. ${m % 60} นาที` : `${m} นาที`;
}

/** เวลาปัจจุบันที่ขยับเองทุก 20 วินาที ใช้กับเวลาโอนที่เหลือ */
export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** ข้อความให้คัดลอกไปส่งลูกค้าทาง LINE */
export function guestMessage(b: BookingView, s: Settings): string {
  const stay = [
    `เรือนเข็มน้ำ เลขที่จอง ${b.id}`,
    `ชื่อ ${b.guestName}`,
    `เข้าพัก ${longDate(b.checkIn)}`,
    `ออก ${longDate(b.checkOut)} (${nightsText(b.checkIn, b.checkOut)})`,
    describeStay(b),
    `ยอดรวม ${baht(b.total)}`,
  ];
  if (b.status !== 'pending_deposit')
    return [
      'ยืนยันการจองแล้ว',
      ...stay,
      ...(b.depositPaid > 0 ? [`รับมัดจำแล้ว ${baht(b.depositPaid)}`] : []),
      `ชำระวันเข้าพัก ${baht(b.balance)}`,
    ].join('\n');
  const bank = [s.bankName, s.bankAccountNumber, s.bankAccountName].filter(Boolean).join(' ');
  return [
    ...stay,
    '',
    `มัดจำ ${baht(b.deposit)}`,
    ...(b.holdExpiresAt ? [`โอนภายใน ${dateTime(b.holdExpiresAt)}`] : []),
    ...(bank ? [`โอนเข้าบัญชี ${bank}`] : []),
    'โอนแล้วส่งสลิปมาในแชตนี้ ถ้าเลยเวลา ระบบจะเปิดวันให้คนอื่นจอง',
    '',
    `ยกเลิกก่อนเข้าพัก ${s.fullRefundDays} วันขึ้นไป คืนมัดจำเต็ม`,
    `น้อยกว่า ${s.fullRefundDays} วัน ไม่คืนมัดจำ แต่เลื่อนได้ 1 ครั้งภายใน ${s.moveWithinMonths} เดือน`,
    'ยกเลิกในวันเข้าพักหรือไม่มา ไม่คืนมัดจำ',
    'ถ้าน้ำหลากหรือทางเราต้องปิด คืนมัดจำเต็ม',
  ].join('\n');
}

const ACTION_TEXT: Record<string, string> = {
  create: 'เพิ่มการจอง',
  edit: 'แก้ข้อมูล',
  move: 'เปลี่ยนวัน',
  expire: 'หมดเวลาโอน ปล่อยวันว่าง',
  receive_deposit: 'รับมัดจำแล้ว',
  waive_deposit: 'ยกเว้นมัดจำ',
  extend_hold: 'ต่อเวลาโอน',
  check_in: 'เข้าพักแล้ว',
  check_out: 'ออกแล้ว',
  cancel: 'ยกเลิก',
  no_show: 'ไม่มา',
  restore: 'นำกลับมา',
  close_days: 'ปิดรับจอง',
  open_days: 'เปิดรับจอง',
  set_holiday: 'ตั้งวันหยุด',
  remove_holiday: 'เอาวันหยุดออก',
  settings: 'แก้ตั้งค่า',
};
export const SETTING_LABEL: Record<keyof Settings, string> = {
  cabinPrice: 'บ้านพัก ต่อคืน',
  campPrice: 'กางเต็นท์ ต่อคนต่อคืน',
  extraBedPrice: 'เตียงเสริม ต่อเตียงต่อคืน',
  extraBedCount: 'จำนวนเตียงเสริมที่มี',
  campMaxGuests: 'ลานรับได้สูงสุด',
  campPeakMinimum: 'ลานอย่างเดียว ขั้นต่ำต่อคืนวันหยุด',
  depositPercent: 'มัดจำ คิดจากยอดรวม',
  depositMinimum: 'มัดจำขั้นต่ำ',
  holdHours: 'เวลาให้โอน',
  holdHoursSoon: 'เวลาให้โอน ถ้าเข้าพักวันนี้หรือพรุ่งนี้',
  fullRefundDays: 'คืนมัดจำเต็มเมื่อยกเลิกก่อน',
  moveWithinMonths: 'เลื่อนได้ภายใน',
  bankName: 'ธนาคาร',
  bankAccountName: 'ชื่อบัญชี',
  bankAccountNumber: 'เลขบัญชี',
};
const FIELD_LABEL: Record<string, string> = {
  ...SETTING_LABEL,
  checkIn: 'วันเข้าพัก',
  checkOut: 'วันออก',
  cabin: 'บ้านพัก',
  campGuests: 'คนกางเต็นท์',
  extraBeds: 'เตียงเสริม',
  guestName: 'ชื่อ',
  phone: 'เบอร์',
  note: 'โน้ต',
  total: 'ยอดรวม',
};

const isDateText = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
function valueText(v: unknown): string {
  if (v === null || v === '') return 'ว่าง';
  if (v === true) return 'มี';
  if (v === false) return 'ไม่มี';
  if (isDateText(v)) return shortDate(v);
  return typeof v === 'number' ? v.toLocaleString('th-TH') : String(v);
}
const isChange = (v: unknown): v is { from: unknown; to: unknown } =>
  typeof v === 'object' && v !== null && 'from' in v && 'to' in v;

export function describeActivity(a: Activity): { title: string; detail: string } {
  const d = a.detail;
  const title = ACTION_TEXT[a.action] ?? a.action;
  const changes = Object.entries(d)
    .filter(([, v]) => isChange(v))
    .map(([k, v]) => {
      const c = v as { from: unknown; to: unknown };
      return `${FIELD_LABEL[k] ?? k} ${valueText(c.from)} → ${valueText(c.to)}`;
    });
  if (changes.length > 0) return { title, detail: changes.join(', ') };
  const parts: string[] = [];
  if (isDateText(d.from) && isDateText(d.to))
    parts.push(d.from === d.to ? shortDate(d.from) : `${shortDate(d.from)} ถึง ${shortDate(d.to)}`);
  if (isDateText(d.date)) parts.push(shortDate(d.date));
  if (typeof d.name === 'string') parts.push(d.name);
  if (typeof d.amount === 'number') parts.push(baht(d.amount));
  if (d.by) parts.push(d.by === 'us' ? 'เราปิดเอง' : 'ลูกค้ายกเลิก');
  if (typeof d.reason === 'string' && d.reason) parts.push(d.reason);
  if (typeof d.refundDue === 'number' && d.refundDue > 0) parts.push(`คืน ${baht(d.refundDue)}`);
  if (a.action === 'restore' && typeof d.from === 'string')
    parts.push(`จาก "${STATUS_LABEL[d.from as keyof typeof STATUS_LABEL] ?? d.from}"`);
  return { title, detail: parts.join(' · ') };
}

export const actorName = (actor: string) =>
  actor === 'system' ? 'ระบบ' : (actor.split('@')[0] ?? actor);
