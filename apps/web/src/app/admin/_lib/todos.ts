import type { BookingView, TodayView } from '@rkn/shared';
import { baht } from './format';
import { nextStep } from './nextStep';

export interface Todo {
  key: string;
  href: string;
  title: string;
  detail: string;
  /** เรื่องที่ต้องตามเงิน */
  money?: string;
}

/** เรื่องค้างทั้งหมด เรื่องเงินมาก่อน */
export function todosOf(t: TodayView, now: number): Todo[] {
  const of = (list: BookingView[], o: (b: BookingView) => Omit<Todo, 'key' | 'title' | 'href'>) =>
    list.map((b) => ({
      key: `${b.status}:${b.id}`,
      href: `/admin/bookings/${b.id}`,
      title: b.guestName,
      ...o(b),
    }));
  return [
    ...of(t.waiting, (b) => ({
      detail: nextStep(b, now),
      money: b.status === 'pending_review' ? 'รอตรวจสลิป' : 'รอมัดจำ',
    })),
    ...of(t.refunds, (b) => ({ detail: `คืน ${baht(b.refundDue ?? 0)}`, money: 'ต้องคืนเงิน' })),
    ...of(t.unpaid, (b) => ({ detail: `ขาด ${baht(b.balance)}`, money: 'เก็บเงินไม่ครบ' })),
    ...of(t.overdue, () => ({ detail: 'เลยวันเข้าพักแล้ว กดว่ามาหรือไม่มา' })),
    ...t.unchecked.map((b) => ({
      key: `check:${b.id}`,
      href: `/admin/bookings/${b.id}/check`,
      title: 'เช็กของหลังลูกค้าออก',
      detail: b.guestName,
    })),
    ...(t.low.length > 0
      ? [
          {
            key: 'low',
            href: '/admin/assets',
            title: `ของใกล้หมด ${t.low.length} อย่าง`,
            detail: t.low.map((i) => `${i.name} เหลือ ${i.quantity}`).join(', '),
          },
        ]
      : []),
    ...(t.repairs.length > 0
      ? [
          {
            key: 'repairs',
            href: '/admin/assets?tab=repairs',
            title: `งานซ่อมค้าง ${t.repairs.length} งาน`,
            detail: t.repairs.map((r) => r.title).join(', '),
          },
        ]
      : []),
    ...(t.missingBill
      ? [
          {
            key: 'bill',
            href: '/admin/money',
            title: 'ยังไม่ได้ลงค่าไฟ',
            detail: 'เกิน 1 เดือนแล้ว ตัวเลขกำไรจะสูงกว่าจริง',
          },
        ]
      : []),
  ];
}

const sum = (list: BookingView[], of: (b: BookingView) => number) =>
  list.reduce((total, b) => total + of(b), 0);

/** เงินที่ต้องเก็บตอนนี้ ไม่รวมกลุ่มที่ยังไม่ถึงวันเข้าพัก และแยกเงินที่ต้องคืนออกต่างหาก */
export function moneyDue(t: TodayView) {
  const deposits = sum(t.waiting, (b) => b.deposit);
  const balances = sum([...t.arriving, ...t.staying, ...t.leaving, ...t.unpaid], (b) => b.balance);
  return {
    collect: deposits + balances,
    deposits,
    balances,
    refund: sum(t.refunds, (b) => b.refundDue ?? 0),
  };
}
