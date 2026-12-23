import type { BookingView, TodayView } from '@rkn/shared';
import { expect, test } from 'vitest';
import { moneyDue } from './todos';

const b = (o: Partial<BookingView>) =>
  ({ deposit: 0, balance: 0, refundDue: null, ...o }) as BookingView;

test('เงินที่ต้องเก็บนับมัดจำที่รอกับยอดที่ถึงกำหนด ไม่หักเงินที่ต้องคืน', () => {
  const today = {
    waiting: [b({ deposit: 900, balance: 1800 })],
    arriving: [b({ balance: 800 })],
    tomorrow: [b({ balance: 5000 })],
    staying: [b({ balance: 0 })],
    leaving: [b({ balance: 200 })],
    overdue: [b({ balance: 700 })],
    unpaid: [b({ balance: 300 })],
    refunds: [b({ refundDue: 500 })],
  } as unknown as TodayView;
  expect(moneyDue(today)).toEqual({ collect: 2200, deposits: 900, balances: 1300, refund: 500 });
});
