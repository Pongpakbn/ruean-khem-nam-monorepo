import {
  type BookingView,
  isFirstWebHold,
  refundOwed,
  reviewUrgent,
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
  /** เรื่องที่ต้องตามเงิน */
  money?: string;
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
      money: b.status !== 'pending_review' ? 'รอมัดจำ' : urgent(b) ? 'ด่วน รอตรวจสลิป' : 'รอตรวจสลิป',
      action: { label: 'รับมัดจำแล้ว', ask: 'receive_deposit', bookingId: b.id },
    }));
  return [
    ...waiting(t.waiting.filter(urgent)),
    ...of(t.lateSlips, (b) => ({
      key: `late:${b.id}`,
      detail: `${nextStep(b, now)}${attached(b)}`,
      money: 'แนบสลิปช้า วันไม่ว่างแล้ว',
      action: { label: 'เลือกทาง', href: page(b) },
    })),
    // ลูกค้าเพิ่งกดจองบนเว็บและกำลังโอนอยู่ ยังไม่มีอะไรให้ทำ
    ...waiting(t.waiting.filter((b) => !urgent(b) && !isFirstWebHold(b))),
    // การจองที่รับเงินเกินอาจอยู่ในกลุ่มอื่นด้วย key จึงต้องไม่ซ้ำกัน
    ...of(t.refunds, (b) => ({
      key: `refund:${b.id}`,
      detail: b.status === 'expired' ? nextStep(b, now) : `คืน ${baht(refundOwed(b))}`,
      money: 'ต้องคืนเงิน',
      // โอนช้ามี 3 ทางให้เลือก จึงพาไปเลือกในหน้าการจอง
      action:
        b.status === 'expired'
          ? { label: 'เลือกทาง', href: page(b) }
          : { label: 'คืนเงินแล้ว', ask: 'pay_refund', bookingId: b.id },
    })),
    ...of(t.unpaid, (b) => ({
      detail: `ขาด ${baht(b.balance)}`,
      money: 'เก็บเงินไม่ครบ',
      action: { label: 'รับเงิน', ask: 'receive_payment', bookingId: b.id },
    })),
    ...of(t.overdue, (b) => ({
      detail: 'เลยวันเข้าพักแล้ว กดว่ามาหรือไม่มา',
      action: { label: 'เลือก', href: page(b) },
    })),
    ...t.unchecked.map((b) => ({
      key: `check:${b.id}`,
      href: page(b),
      bookingId: b.id,
      title: b.guestName,
      detail: 'ออกแล้ว ยังไม่ได้เช็กของ',
      action: { label: 'เช็กของ', href: `${page(b)}/check` },
    })),
    ...(t.repairs.length > 0
      ? [
          {
            key: 'repairs',
            href: '/assets?tab=repairs',
            title: `งานซ่อมค้าง ${t.repairs.length} งาน`,
            detail: t.repairs.map((r) => r.title).join(', '),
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
            action: { label: 'ลงค่าไฟ', href: '/money' },
          },
        ]
      : []),
  ];
}
