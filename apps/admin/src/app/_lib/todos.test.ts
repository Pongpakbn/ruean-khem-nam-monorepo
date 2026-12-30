import { type BookingView, DEFAULT_SETTINGS, type TodayView } from '@rkn/shared';
import { expect, test } from 'vitest';
import { reminderMessage } from './format';
import { todosOf } from './todos';

const NOW = Date.parse('2027-01-10T12:00:00+07:00');
const b = (o: Partial<BookingView>) =>
  ({
    id: 'A1',
    status: 'confirmed',
    guestName: 'ลูกค้า ก',
    checkIn: '2027-01-12',
    checkOut: '2027-01-13',
    cabin: true,
    campGuests: 0,
    extraBeds: 0,
    deposit: 500,
    paid: 500,
    balance: 500,
    refundDue: null,
    refundedOn: null,
    holdExpiresAt: null,
    source: 'phone',
    slipAt: null,
    expiredAt: null,
    createdAt: NOW,
    ...o,
  }) as BookingView;
const today = (o: Partial<TodayView>) =>
  ({
    waiting: [],
    lateSlips: [],
    lapsed: [],
    refunds: [],
    unpaid: [],
    overdue: [],
    slipBooked: [],
    unchecked: [],
    repairs: [],
    missingBill: false,
    ...o,
  }) as unknown as TodayView;

test('เรื่องที่ต้องทำมีปุ่มทำต่อได้เลย โอนช้ามีหลายทางจึงพาไปเลือกในหน้าการจอง', () => {
  const paidTwice = b({ id: 'A3', status: 'checked_out', balance: -400 });
  const list = todosOf(
    today({
      waiting: [b({ status: 'pending_review', checkIn: '2027-01-20', slipAt: NOW })],
      refunds: [b({ id: 'A2', status: 'expired', paid: 500 }), paidTwice],
      unchecked: [paidTwice],
    }),
    NOW,
  );
  expect(list.map((d) => d.action)).toEqual([
    { label: 'รับมัดจำแล้ว', ask: 'receive_deposit', bookingId: 'A1' },
    { label: 'เลือกทาง', href: '/bookings/A2' },
    { label: 'คืนเงินแล้ว', ask: 'pay_refund', bookingId: 'A3' },
    { label: 'เช็กของ', href: '/bookings/A3/check' },
  ]);
  expect(new Set(list.map((d) => d.key)).size).toBe(list.length);
});

test('สลิปที่ค้างนานหรือใกล้เข้าพักขึ้นก่อน และไม่ขึ้นรายการที่ลูกค้าเว็บกำลังโอนอยู่', () => {
  const review = { status: 'pending_review', source: 'web', checkIn: '2027-01-20' } as const;
  const list = todosOf(
    today({
      waiting: [
        b({ ...review, id: 'NEW', slipAt: NOW }),
        b({ ...review, id: 'OLD', slipAt: NOW - 25 * 3_600_000 }),
        b({ ...review, id: 'SOON', slipAt: NOW, checkIn: '2027-01-12' }),
        b({ id: 'PAYING', status: 'pending_deposit', source: 'web', holdExpiresAt: NOW + 60_000 }),
        b({ id: 'PHONE', status: 'pending_deposit', holdExpiresAt: NOW + 60_000 }),
      ],
      lateSlips: [b({ id: 'LATE', status: 'expired', paid: 0, slipAt: NOW })],
      lapsed: [b({ id: 'LAPSED', status: 'expired', paid: 0, expiredAt: NOW })],
    }),
    NOW,
  );
  expect(list.map((d) => d.bookingId)).toEqual(['OLD', 'SOON', 'LATE', 'LAPSED', 'NEW', 'PHONE']);
  expect(list[0]?.tag).toContain('ด่วน');
  expect(list[2]?.tag).toBe('แนบสลิปช้า วันไม่ว่างแล้ว');
  expect(list[3]?.detail).toContain('เช็กว่าโอนมัดจำ 500 บาท มาหรือยัง');
});

test('สลิปที่ระบบยืนยันเองขึ้นให้เช็กเงิน และไม่ขึ้นให้กดเข้าพักซ้ำ', () => {
  const auto = b({ slipAt: NOW, checkIn: '2027-01-09' });
  const list = todosOf(today({ slipBooked: [auto], overdue: [auto] }), NOW);
  expect(list.map((d) => [d.tag, d.action.label])).toEqual([['ด่วน เช็กเงินเข้า', 'เงินเข้าแล้ว']]);
});

test('ยกเลิกก่อนเช็กเงิน ให้เช็กก่อน ไม่ใช่ให้คืนเงิน', () => {
  const ended = b({ status: 'cancelled', slipAt: NOW, refundDue: 500 });
  const [todo] = todosOf(today({ slipBooked: [ended] }), NOW);
  expect(todo?.action.label).toBe('เงินเข้าแล้ว');
  expect(todo?.detail).toContain('ก่อนคืนเงิน');
});

test('ข้อความเตือนใส่แผนที่เมื่อมี', () => {
  const settings = { ...DEFAULT_SETTINGS, siteMap: 'https://maps.example.com/x' };
  const owing = reminderMessage(b({}), settings);
  expect(owing).toContain('ชำระวันเข้าพัก 500 บาท');
  expect(owing).toContain('แผนที่ https://maps.example.com/x');
  const paid = reminderMessage(b({ balance: 0 }), { ...DEFAULT_SETTINGS, siteMap: '' });
  expect(paid).toContain('ชำระครบแล้ว');
  expect(paid).not.toContain('แผนที่');
});
