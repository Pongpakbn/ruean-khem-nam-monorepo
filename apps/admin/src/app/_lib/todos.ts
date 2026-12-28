import {
  type BookingView,
  isAutoBooked,
  isFirstWebHold,
  refundOwed,
  reviewUrgent,
  type SystemProblem,
  type TodayView,
} from '@rkn/shared';
import { baht, dateTime } from './format';
import { type Asking, nextStep } from './nextStep';

/** ปุ่มของเรื่องนั้น กดแล้วเปิดหน้าต่างของการจอง หรือไปหน้าอื่น */
type TodoAction =
  { label: string; ask: Asking; bookingId: string } | { label: string; href: string };

export interface Todo {
  key: string;
  href: string;
  /** มีเมื่อเป็นเรื่องของการจอง เปิดดูในหน้าเดิมได้ */
  bookingId?: string;
  title: string;
  detail: string;
  /** ป้ายบอกว่าเป็นเรื่องอะไร */
  tag: string;
  tone: 'warning' | 'danger' | 'info';
  action: TodoAction;
}

/** เรื่องค้างทั้งหมด เรื่องเงินมาก่อน */
export function todosOf(t: TodayView, now: number): Todo[] {
  const page = (b: BookingView) => `/bookings/${b.id}`;
  const of = (
    list: BookingView[],
    o: (b: BookingView) => Omit<Todo, 'key' | 'title' | 'href' | 'bookingId'> & { key?: string },
  ) =>
    list.map((b) => ({
      key: `${b.status}:${b.id}`,
      href: page(b),
      bookingId: b.id,
      title: b.guestName,
      ...o(b),
    }));
  const urgent = (b: BookingView) => reviewUrgent(b, now);
  const attached = (b: BookingView) => (b.slipAt === null ? '' : ` แนบ ${dateTime(b.slipAt)}`);
  const waiting = (list: BookingView[]) =>
    of(list, (b) => ({
      detail: `${nextStep(b, now)}${attached(b)}`,
      tag: b.status !== 'pending_review' ? 'รอมัดจำ' : urgent(b) ? 'ด่วน รอตรวจสลิป' : 'รอตรวจสลิป',
      tone: urgent(b) ? 'danger' : 'warning',
      action: { label: 'รับมัดจำแล้ว', ask: 'receive_deposit', bookingId: b.id },
    }));
  const moneyChecks = (list: BookingView[]) =>
    of(list, (b) => ({
      key: `money:${b.id}`,
      detail: `${nextStep(b, now)}${attached(b)}`,
      tag: urgent(b) ? 'ด่วน เช็กเงินเข้า' : 'เช็กเงินเข้า',
      tone: urgent(b) ? 'danger' : 'warning',
      action: { label: 'เงินเข้าแล้ว', ask: 'confirm_money', bookingId: b.id },
    }));
  return [
    ...waiting(t.waiting.filter(urgent)),
    ...moneyChecks(t.slipBooked.filter(urgent)),
    ...of(t.lateSlips, (b) => ({
      key: `late:${b.id}`,
      detail: `${nextStep(b, now)}${attached(b)}`,
      tag: 'แนบสลิปช้า วันไม่ว่างแล้ว',
      tone: 'danger',
      action: { label: 'เลือกทาง', href: page(b) },
    })),
    // วันกลับมาว่างแล้ว เช็กช้าคนอื่นอาจจองไปก่อน จึงขึ้นก่อนรายการที่วันยังถูกกันไว้
    ...of(t.lapsed, (b) => ({
      key: `lapsed:${b.id}`,
      detail: `${nextStep(b, now)}${b.expiredAt === null ? '' : ` หมดเวลา ${dateTime(b.expiredAt)}`}`,
      tag: 'เลยเวลาโอน',
      tone: 'warning',
      action: { label: 'เลือกทาง', href: page(b) },
    })),
    // ลูกค้าเพิ่งกดจองบนเว็บและกำลังโอนอยู่ ยังไม่มีอะไรให้ทำ
    ...waiting(t.waiting.filter((b) => !urgent(b) && !isFirstWebHold(b))),
    ...moneyChecks(t.slipBooked.filter((b) => !urgent(b))),
    // การจองที่รับเงินเกินอาจอยู่ในกลุ่มอื่นด้วย key จึงต้องไม่ซ้ำกัน
    ...of(t.refunds, (b) => ({
      key: `refund:${b.id}`,
      detail: b.status === 'expired' ? nextStep(b, now) : `คืน ${baht(refundOwed(b))}`,
      tag: 'ต้องคืนเงิน',
      tone: 'danger',
      // โอนช้ามี 3 ทางให้เลือก จึงพาไปเลือกในหน้าการจอง
      action:
        b.status === 'expired'
          ? { label: 'เลือกทาง', href: page(b) }
          : { label: 'คืนเงินแล้ว', ask: 'pay_refund', bookingId: b.id },
    })),
    ...of(t.unpaid, (b) => ({
      detail: `ขาด ${baht(b.balance)}`,
      tag: 'เก็บเงินไม่ครบ',
      tone: 'danger',
      action: { label: 'รับเงิน', ask: 'receive_payment', bookingId: b.id },
    })),
    // ยังไม่เช็กเงินกดเข้าพักหรือไม่มาไม่ได้ เรื่องเช็กเงินขึ้นอยู่แล้ว
    ...of(
      t.overdue.filter((b) => !isAutoBooked(b)),
      (b) => ({
        detail: 'เลยวันเข้าพักแล้ว กดว่ามาหรือไม่มา',
        tag: 'ยังไม่ได้กดเข้าพัก',
        tone: 'warning',
        action: { label: 'เลือก', href: page(b) },
      }),
    ),
    ...t.unchecked.map((b) => ({
      key: `check:${b.id}`,
      href: page(b),
      bookingId: b.id,
      title: b.guestName,
      detail: 'ออกแล้ว ยังไม่ได้เช็กของ',
      tag: 'เช็กของหลังออก',
      tone: 'info' as const,
      action: { label: 'เช็กของ', href: `${page(b)}/check` },
    })),
    ...(t.repairs.length > 0
      ? [
          {
            key: 'repairs',
            href: '/assets?tab=repairs',
            title: `งานซ่อมค้าง ${t.repairs.length} งาน`,
            detail: t.repairs.map((r) => r.title).join(', '),
            tag: 'ซ่อมบำรุง',
            tone: 'danger' as const,
            action: { label: 'ดูงาน', href: '/assets?tab=repairs' },
          },
        ]
      : []),
    ...(t.missingBill
      ? [
          {
            key: 'bill',
            href: '/money',
            title: 'ยังไม่ได้ลงค่าไฟ',
            detail: 'เกิน 1 เดือนแล้ว ตัวเลขกำไรจะสูงกว่าจริง',
            tag: 'ค่าไฟ',
            tone: 'info' as const,
            action: { label: 'ลงค่าไฟ', href: '/money' },
          },
        ]
      : []),
  ];
}

const PROBLEM_TITLE: Record<SystemProblem['key'], string> = {
  line: 'ส่ง LINE ไม่ได้ จะไม่มีข้อความเตือนจนกว่าจะส่งผ่าน',
  backup: 'สำรองข้อมูลไม่สำเร็จ',
  erase: 'จดรายการลบข้อมูลไม่สำเร็จ ถ้ากู้ไฟล์สำรองตอนนี้ ข้อมูลที่ลบแล้วอาจกลับมา',
  phone: 'มีการจองที่ต้องตรวจเบอร์ลูกค้า',
};

export interface SystemNotice {
  key: string;
  tone: 'warning' | 'danger';
  title: string;
  detail: string;
}

/** เรื่องของระบบที่ต้องรู้ ไม่ใช่งานของการจองรายการใดรายการหนึ่ง */
export const systemNotices = (t: TodayView): SystemNotice[] => [
  ...(t.webFull
    ? [
        {
          key: 'web-full',
          tone: 'warning' as const,
          title: 'เว็บหยุดรับจองอยู่ เพราะรายการที่ยังไม่จบเต็มเพดาน',
          detail: 'ตรวจสลิปที่ค้างอยู่ให้เสร็จ เว็บจะกลับมารับจองเอง',
        },
      ]
    : []),
  ...t.problems.map((p) => ({
    key: p.key,
    tone: 'danger' as const,
    title: PROBLEM_TITLE[p.key],
    detail: `${p.message} (ล่าสุด ${dateTime(p.at)})`,
  })),
];
