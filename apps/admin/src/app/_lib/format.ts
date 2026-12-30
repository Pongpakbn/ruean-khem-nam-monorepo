import {
  type Activity,
  type BookingView,
  baht,
  daysBetween,
  describePeople,
  describeStay,
  EXPENSE_LABEL,
  METHOD_LABEL,
  PAYMENT_LABEL,
  type People,
  type Settings,
  STATUS_LABEL,
  shortDate,
  TEXT_SOURCE_LABEL,
  TIME_ZONE,
} from '@rkn/shared';
import { useEffect, useState } from 'react';

export { baht, describePeople, describeStay, shortDate };

const dateFormat = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('th-TH', { ...o, timeZone: 'UTC' });
  return (date: string) => f.format(new Date(`${date}T00:00:00Z`));
};
export const longDate = dateFormat({
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
export const shortMonth = dateFormat({ month: 'short' });
export const monthName = dateFormat({ month: 'long', year: 'numeric' });
/** ชื่อเดือนอย่างเดียว ใช้คู่กับช่องเลือกปี */
export const monthOnly = dateFormat({ month: 'long' });

const clock = new Intl.DateTimeFormat('th-TH', {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
export const dateTime = (ms: number) => `${clock.format(ms)} น.`;

export const nightsText = (checkIn: string, checkOut: string) =>
  `${daysBetween(checkIn, checkOut)} คืน`;

/** รวมทุกกลุ่ม unknown คือจำนวนกลุ่มที่ยังไม่ได้ใส่จำนวนคน */
export function countPeople(list: People[]) {
  const known = list.filter((p) => p.adults !== null);
  const adults = known.reduce((sum, p) => sum + (p.adults ?? 0), 0);
  const children = known.reduce((sum, p) => sum + (p.children ?? 0), 0);
  return { adults, children, total: adults + children, unknown: list.length - known.length };
}

export const phoneText = (p: string) =>
  /^0\d{9}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3, 6)}-${p.slice(6)}` : p;

/** ใส่เบอร์ที่มีลูกค้าใช้อยู่ การจองย้ายไปหาคนนั้น ส่วนข้อมูลของเขาไม่ถูกแก้ตามที่พิมพ์ */
export const customerSaved = (
  id: number,
  saved: { id: number; name: string },
): { title: string; description?: string } =>
  saved.id === id
    ? { title: 'บันทึกแล้ว' }
    : {
        title: `เบอร์นี้เป็นของ ${saved.name} ย้ายการจองไปรวมกับลูกค้าคนนี้แล้ว`,
        description: 'ชื่อ โน้ต และช่องรู้จักเราจากที่พิมพ์ไม่ได้บันทึก ถ้าต้องการแก้ให้กดแก้ข้อมูลในหน้านี้',
      };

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
    ...(b.adjustment < 0 ? [`ส่วนลด ${baht(-b.adjustment)}`] : []),
    ...(b.adjustment > 0 ? [`ค่าบริการเพิ่ม ${baht(b.adjustment)}`] : []),
    `ยอดรวม ${baht(b.total)}`,
  ];
  if (b.status !== 'pending_deposit')
    return [
      'ยืนยันการจองแล้ว',
      ...stay,
      ...(b.depositPaid > 0 ? [`รับมัดจำแล้ว ${baht(Math.min(b.depositPaid, b.paid))}`] : []),
      b.balance < 0 ? `รับเงินไว้เกิน จะคืนให้ ${baht(-b.balance)}` : `ชำระวันเข้าพัก ${baht(b.balance)}`,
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

/** ข้อความเตือนก่อนวันเข้าพัก */
export function reminderMessage(b: BookingView, s: Settings): string {
  return [
    'เรือนเข็มน้ำ แจ้งเตือนก่อนเข้าพัก',
    `ชื่อ ${b.guestName}`,
    `เข้าพัก ${longDate(b.checkIn)}`,
    `ออก ${longDate(b.checkOut)} (${nightsText(b.checkIn, b.checkOut)})`,
    describeStay(b),
    b.balance > 0 ? `ชำระวันเข้าพัก ${baht(b.balance)}` : 'ชำระครบแล้ว',
    ...(s.siteMap ? [`แผนที่ ${s.siteMap}`] : []),
    ...(s.sitePhone ? [`ติดต่อ ${s.sitePhone}`] : []),
  ].join('\n');
}

const ACTION_TEXT: Record<string, string> = {
  create: 'เพิ่มการจอง',
  edit: 'แก้ข้อมูล',
  move: 'เปลี่ยนวัน',
  expire: 'หมดเวลาโอน ปล่อยวันว่าง',
  receive_deposit: 'รับมัดจำแล้ว',
  confirm_money: 'เช็กแล้ว เงินเข้า',
  receive_late: 'รับเงินที่โอนช้า',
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
  attach_slip: 'แนบสลิป',
  remove_slip: 'เอารูปสลิปออก',
  reject_slip: 'สลิปไม่ถูก ให้โอนใหม่',
  dismiss_slip: 'ตรวจสลิปที่แนบช้าแล้ว ไม่พบเงิน',
  no_transfer: 'เช็กแล้ว ลูกค้าไม่ได้โอน',
  receive_payment: 'รับเงิน',
  pay_refund: 'คืนเงินแล้ว',
  write_off: 'ยกยอดค้าง',
  undo_write_off: 'เปิดยอดค้างที่ยกไว้',
  reduce_write_off: 'ลดยอดที่ยกไว้ให้เท่ากับที่ขาดจริง',
  void_payment: 'เอารายการเงินออก',
  edit_customer: 'แก้ข้อมูลลูกค้า',
  erase_customer: 'ลบข้อมูลลูกค้าตามที่ขอ',
  clear_text: 'ล้างข้อความในบันทึก',
  add_expense: 'ลงรายจ่าย',
  edit_expense: 'แก้รายจ่าย',
  remove_expense: 'ลบรายจ่าย',
  add_item: 'เพิ่มของ',
  edit_item: 'แก้ข้อมูลของ',
  use_item: 'ใช้ของ',
  refill_item: 'เติมของ',
  remove_item: 'เอาของออกจากรายการ',
  check_items: 'เช็กของแล้ว',
  add_repair: 'เพิ่มงานซ่อม',
  finish_repair: 'ซ่อมเสร็จ',
  remove_repair: 'ลบงานซ่อม',
  water: 'อัปเดตสภาพน้ำ',
  site_photos: 'แก้รูปบนเว็บ',
};
export const SETTING_LABEL: Record<keyof Settings, string> = {
  cabinPrice: 'บ้านพัก ต่อคืน',
  campPrice: 'กางเต็นท์ ต่อคนต่อคืน',
  extraBedPrice: 'เตียงเสริม ต่อเตียงต่อคืน',
  extraBedCount: 'จำนวนเตียงเสริมที่มี',
  commonFee: 'ค่าส่วนกลาง ต่อคืน',
  campMaxGuests: 'ลานรับได้สูงสุด',
  campPeakMinimum: 'ลานอย่างเดียว ขั้นต่ำต่อคืนวันหยุด',
  depositAmount: 'มัดจำต่อการจอง',
  holdHours: 'เวลาให้โอน',
  holdHoursSoon: 'เวลาให้โอน ถ้าเข้าพักวันนี้หรือพรุ่งนี้',
  fullRefundDays: 'คืนมัดจำเต็มเมื่อยกเลิกก่อน',
  moveWithinMonths: 'เลื่อนได้ภายใน',
  bankName: 'ธนาคาร',
  bankAccountName: 'ชื่อบัญชี',
  promptPayId: 'พร้อมเพย์สำหรับ QR',
  bankAccountNumber: 'เลขบัญชี',
  notifyMorning: 'สรุปทุกเช้า 7 โมง',
  notifyHold: 'เตือนใกล้หมดเวลาโอน',
  notifyEvening: 'รายการจอง 14 คืนข้างหน้า ทุกเย็น 6 โมง',
  webBooking: 'รับจองบนเว็บ',
  webOpenMax: 'รายการที่ยังไม่จบได้ไม่เกิน',
  siteHeadline: 'ข้อความหลัก',
  siteIntro: 'แนะนำที่พัก',
  sitePhone: 'เบอร์โทร',
  siteLine: 'ลิงก์ LINE',
  siteFacebook: 'ลิงก์ Facebook',
  siteTiktok: 'ลิงก์ TikTok',
  siteMap: 'ลิงก์แผนที่',
};
const FIELD_LABEL: Record<string, string> = {
  ...SETTING_LABEL,
  checkIn: 'วันเข้าพัก',
  checkOut: 'วันออก',
  cabin: 'บ้านพัก',
  campGuests: 'คนกางเต็นท์',
  extraBeds: 'เตียงเสริม',
  adults: 'ผู้ใหญ่',
  children: 'เด็ก',
  guestName: 'ชื่อ',
  phone: 'เบอร์',
  note: 'โน้ต',
  adjustment: 'ส่วนลด (ติดลบ) หรือค่าเพิ่ม',
  total: 'ยอดรวม',
  amount: 'ยอด',
  quantity: 'จำนวน',
  name: 'ชื่อ',
  heardFrom: 'รู้จักเราจาก',
};
const labelIn = (labels: Record<string, string>, v: unknown) =>
  typeof v === 'string' ? labels[v] : undefined;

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

export const actionTitle = (action: string) => ACTION_TEXT[action] ?? action;

export type ActivityGroup = 'การจอง' | 'สลิป' | 'การเงิน' | 'ปฏิทิน' | 'ทั่วไป';
const GROUP_ACTIONS: Record<Exclude<ActivityGroup, 'การจอง' | 'ทั่วไป'>, string[]> = {
  สลิป: ['attach_slip', 'remove_slip', 'reject_slip', 'dismiss_slip'],
  การเงิน: [
    'receive_deposit',
    'confirm_money',
    'receive_late',
    'receive_payment',
    'pay_refund',
    'write_off',
    'undo_write_off',
    'reduce_write_off',
    'void_payment',
    'add_expense',
    'edit_expense',
    'remove_expense',
  ],
  ปฏิทิน: ['close_days', 'open_days', 'set_holiday', 'remove_holiday'],
};
const BOOKING_WORK = [
  'create',
  'edit',
  'move',
  'expire',
  'waive_deposit',
  'extend_hold',
  'check_in',
  'check_out',
  'cancel',
  'no_show',
  'restore',
  'no_transfer',
];

/** หมวดของรายการในบันทึก ไว้กวาดตาหาเรื่องที่สนใจ */
export function activityGroup(action: string): ActivityGroup {
  if (BOOKING_WORK.includes(action)) return 'การจอง';
  const found = Object.entries(GROUP_ACTIONS).find(([, actions]) => actions.includes(action));
  return (found?.[0] as ActivityGroup | undefined) ?? 'ทั่วไป';
}

export function describeActivity(a: Activity): { title: string; detail: string } {
  const d = a.detail;
  const title = actionTitle(a.action);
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
  if (typeof d.count === 'number') parts.push(`จำนวน ${d.count}`);
  for (const text of [
    labelIn(EXPENSE_LABEL, d.category),
    labelIn(PAYMENT_LABEL, d.kind),
    labelIn(TEXT_SOURCE_LABEL, d.source),
  ])
    if (text) parts.push(text);
  if (typeof d.amount === 'number') parts.push(baht(d.amount));
  if (typeof d.method === 'string') parts.push(labelIn(METHOD_LABEL, d.method) ?? '');
  if (a.action === 'water' && typeof d.note === 'string' && d.note) parts.push(d.note);
  if (Array.isArray(d.issues))
    parts.push(
      d.issues.length === 0
        ? 'ของครบ'
        : d.issues
            .map((i) => `${i.name} ${i.problem === 'missing' ? 'หาย' : 'เสีย'} ${i.count}`)
            .join(', '),
    );
  if (d.by) parts.push(d.by === 'us' ? 'เราปิดเอง' : 'ลูกค้ายกเลิก');
  if (typeof d.reason === 'string' && d.reason) parts.push(d.reason);
  if (typeof d.refundDue === 'number' && d.refundDue > 0) parts.push(`คืน ${baht(d.refundDue)}`);
  if (a.action === 'restore' && typeof d.from === 'string')
    parts.push(`จาก "${STATUS_LABEL[d.from as keyof typeof STATUS_LABEL] ?? d.from}"`);
  return { title, detail: parts.join(' · ') };
}

const ACTOR_NAME: Record<string, string> = { system: 'ระบบ', web: 'ลูกค้า (เว็บ)' };
export const actorName = (actor: string) => ACTOR_NAME[actor] ?? actor.split('@')[0] ?? actor;
