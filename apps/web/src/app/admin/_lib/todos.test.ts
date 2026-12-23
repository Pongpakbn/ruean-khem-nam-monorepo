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
    ...o,
  }) as BookingView;
const today = (o: Partial<TodayView>) =>
  ({
    waiting: [],
    refunds: [],
    unpaid: [],
    overdue: [],
    unchecked: [],
    repairs: [],
    missingBill: false,
    ...o,
  }) as unknown as TodayView;

test('เรื่องที่ต้องทำมีปุ่มทำต่อได้เลย โอนช้ามีหลายทางจึงพาไปเลือกในหน้าการจอง', () => {
  const paidTwice = b({ id: 'A3', status: 'checked_out', balance: -400 });
  const list = todosOf(
    today({
      waiting: [b({ status: 'pending_review' })],
      refunds: [b({ id: 'A2', status: 'expired', paid: 500 }), paidTwice],
      unchecked: [paidTwice],
    }),
    NOW,
  );
  expect(list.map((d) => d.action)).toEqual([
    { label: 'รับมัดจำแล้ว', ask: 'receive_deposit', bookingId: 'A1' },
    { label: 'เลือกทาง', href: '/admin/bookings/A2' },
    { label: 'คืนเงินแล้ว', ask: 'pay_refund', bookingId: 'A3' },
    { label: 'เช็กของ', href: '/admin/bookings/A3/check' },
  ]);
  expect(new Set(list.map((d) => d.key)).size).toBe(list.length);
});

test('ข้อความเตือนใส่แผนที่เมื่อมี และไม่ส่งสภาพน้ำที่เก่าเกิน 1 วัน', () => {
  const settings = { ...DEFAULT_SETTINGS, siteMap: 'https://maps.example.com/x' };
  const water = (hours: number) => ({
    level: 'clear' as const,
    note: '',
    actor: 'a@example.com',
    at: NOW - hours * 3_600_000,
  });
  const fresh = reminderMessage(b({}), settings, water(2), NOW);
  expect(fresh).toContain('ชำระวันเข้าพัก 500 บาท');
  expect(fresh).toContain('สภาพน้ำ น้ำใส เล่นได้');
  expect(fresh).toContain('แผนที่ https://maps.example.com/x');
  const old = reminderMessage(
    b({ balance: 0 }),
    { ...DEFAULT_SETTINGS, siteMap: '' },
    water(25),
    NOW,
  );
  expect(old).toContain('ชำระครบแล้ว');
  expect(old).not.toMatch(/สภาพน้ำ|แผนที่/);
});
