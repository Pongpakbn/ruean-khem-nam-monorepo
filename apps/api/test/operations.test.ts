import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getDb } from '../src/db.ts';
import { cleanUp } from '../src/files.ts';
import { runJobs } from '../src/jobs.ts';
import { publicApi } from '../src/public.ts';
import {
  act,
  admin,
  book,
  booking,
  download,
  guest,
  line,
  mustAct,
  unavailable,
  upload,
} from './client.ts';

const at = (iso: string) => vi.setSystemTime(new Date(iso));
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

/** เรียกแล้วต้องสำเร็จ */
async function ok(method: string, path: string, body?: unknown) {
  const res = await admin(method, path, body);
  if (res.status >= 300) throw new Error(JSON.stringify(res));
  return res.body;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at('2027-01-10T12:00:00+07:00');
  line.sent = [];
  line.status = 200;
  line.broken = '';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const confirmed = async (o: object = {}) => mustAct(await book(o), 'receive_deposit');
const checkedOut = async (o: object = {}) => {
  let b = await confirmed(o);
  at(`${b.checkIn}T14:00:00+07:00`);
  b = await mustAct(b, 'check_in');
  at(`${b.checkOut}T11:00:00+07:00`);
  return mustAct(b, 'check_out');
};

describe('เงิน', () => {
  test('มัดจำ เก็บส่วนที่เหลือตอนเข้าพัก แล้วไม่มียอดค้าง', async () => {
    let b = await confirmed();
    expect(b.payments).toMatchObject([
      { kind: 'deposit', method: 'transfer', amount: 500, paidOn: '2027-01-10' },
    ]);
    at('2027-01-20T14:00:00+07:00');
    const over = await act(b, 'check_in', { payment: { amount: 501, method: 'cash' } });
    expect(over).toMatchObject({ status: 400, body: { error: { field: 'amount' } } });
    b = await mustAct(b, 'check_in', { payment: { amount: 500, method: 'cash' } });
    expect(b).toMatchObject({ status: 'checked_in', paid: 1000, balance: 0, depositPaid: 500 });
    expect((await act(b, 'receive_payment', { kind: 'balance', amount: 1 })).status).toBe(400);
    // ค่าเสียหายเก็บได้ และไม่ไปลดยอดค่าที่พัก
    b = await mustAct(b, 'receive_payment', { kind: 'damage', amount: 200, method: 'cash' });
    expect(b).toMatchObject({ paid: 1000, balance: 0 });
    const { report, payments } = await ok('GET', '/money?month=2027-01');
    expect(report).toMatchObject({
      income: 1200,
      byMethod: { transfer: 500, cash: 700 },
      byStay: { cabin: 1000, damage: 200 },
      nightsStayed: 1,
    });
    expect(payments).toHaveLength(3);
  });

  test('กดรับเงินซ้ำพร้อมกัน เงินเข้าครั้งเดียว', async () => {
    const b = await confirmed();
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        act(b, 'receive_payment', { kind: 'balance', amount: 100, method: 'cash' }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
    expect((await ok('GET', `/bookings/${b.id}`)).paid).toBe(600);
  });

  describe('ยกยอดค้าง', () => {
    const load = (b: { id: string }) => ok('GET', `/bookings/${b.id}`);
    const money = async () => (await ok('GET', '/money?month=2027-01')) as object;

    test('ปิดยอดได้โดยไม่นับเป็นรายรับ จดคนกดและยอด แล้วหายจากเรื่องที่ต้องทำ', async () => {
      let b = await checkedOut();
      expect(b).toMatchObject({ balance: 500, writtenOff: 0 });
      expect(b.actions).toContain('write_off');
      const before = await money();
      b = await mustAct(b, 'write_off', { amount: 500 });
      expect(b).toMatchObject({ balance: 0, writtenOff: 500, paid: 500, total: 1000 });
      expect(b.payments).toHaveLength(1);
      expect(b.activity[0]).toMatchObject({
        ...{ actor: 'a@example.com', action: 'write_off', at: Date.now() },
        detail: { amount: 500 },
      });
      expect(await money()).toEqual(before);
      const today = await ok('GET', '/today');
      expect([today.unpaid, today.refunds]).toEqual([[], []]);
      expect(today.month.income).toBe(500);
      const customer = await ok('GET', `/customers/${b.customerId}`);
      expect(customer).toMatchObject({ spent: 500, bookings: [{ balance: 0 }] });
      // ไม่มียอดให้รับหรือยกแล้ว
      expect(b.actions).not.toContain('write_off');
      expect((await act(b, 'write_off', { amount: 500 })).status).toBe(409);
      expect((await act(b, 'receive_payment', { kind: 'balance', amount: 1 })).status).toBe(400);
    });

    test('ต้องออกแล้ว มียอดค้าง ยอดตรง และล็อกอิน', async () => {
      const early = await confirmed();
      expect(early.actions).not.toContain('write_off');
      expect((await act(early, 'write_off', { amount: 500 })).status).toBe(409);
      const b = await checkedOut({ checkIn: '2027-01-22', checkOut: '2027-01-23' });
      for (const amount of [499, 501])
        expect(await act(b, 'write_off', { amount })).toMatchObject({
          ...{ status: 409, body: { error: { message: expect.stringContaining('500 บาท') } } },
        });
      for (const o of [{}, { amount: 0 }, { amount: -500 }, { amount: 500, reason: 'แดงไม่จ่าย' }])
        expect((await act(b, 'write_off', o)).status).toBe(400);
      const path = `/bookings/${b.id}/actions`;
      const body = { action: 'write_off', version: b.version, amount: 500 };
      expect((await admin('POST', path, body, 'fake')).status).toBe(401);
      expect(await load(b)).toMatchObject({ balance: 500, writtenOff: 0 });
      const paid = await mustAct(b, 'receive_payment', { kind: 'balance', amount: 500 });
      expect(paid.actions).not.toContain('write_off');
      expect((await act(paid, 'write_off', { amount: 500 })).status).toBe(409);
    });

    test('กดซ้ำหรือกดพร้อมรับเงิน สำเร็จอย่างเดียว ยอดไม่เพี้ยน', async () => {
      const b = await checkedOut();
      const results = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          i % 2
            ? act(b, 'write_off', { amount: 500 })
            : act(b, 'receive_payment', { kind: 'balance', amount: 500, method: 'cash' }),
        ),
      );
      expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409, 409]);
      const after = await load(b);
      expect(after.balance).toBe(0);
      expect(after.paid + after.writtenOff).toBe(1000);
    });

    test('เปิดหน้าค้างไว้แล้วอีกคนรับเงินไปก่อน บอกว่ารายการถูกแก้ ไม่ใช่ว่าใส่ยอดผิด', async () => {
      const b = await checkedOut();
      const cash = { kind: 'balance', amount: 500, method: 'cash' };
      await mustAct(b, 'receive_payment', cash);
      for (const late of [
        await act(b, 'receive_payment', cash),
        await act(b, 'write_off', { amount: 500 }),
      ])
        expect(late).toMatchObject({ status: 409, body: { error: { code: 'stale' } } });
    });

    test('กดผิดหรือลูกค้ากลับมาจ่าย เปิดยอดค้างอีกครั้งแล้วรับเงินตามปกติ', async () => {
      let b = await mustAct(await checkedOut(), 'write_off', { amount: 500 });
      expect(b.actions).toContain('undo_write_off');
      b = await mustAct(b, 'undo_write_off');
      expect(b).toMatchObject({ balance: 500, writtenOff: 0 });
      expect(b.activity[0]).toMatchObject({ action: 'undo_write_off', detail: { amount: 500 } });
      expect((await act(b, 'undo_write_off')).status).toBe(409);
      // จ่ายมาบางส่วน ที่เหลือยกได้
      b = await mustAct(b, 'receive_payment', { kind: 'balance', amount: 300, method: 'cash' });
      b = await mustAct(b, 'write_off', { amount: 200 });
      expect(b).toMatchObject({ balance: 0, paid: 800, writtenOff: 200 });
      // เอารายการเงินที่ลงผิดออก ยอดที่ยกไว้ไม่เปลี่ยน ส่วนที่ขาดกลับมาค้าง
      b = await mustAct(b, 'void_payment', { paymentId: b.payments.at(-1).id });
      expect(b).toMatchObject({ balance: 300, paid: 500, writtenOff: 200 });
      b = await mustAct(b, 'write_off', { amount: 300 });
      expect(b).toMatchObject({ balance: 0, writtenOff: 500 });
    });

    test('ยกยอดแล้วเอารายการคืนเงินที่ลงผิดออก ยอดที่ยกลดลง ไม่กลายเป็นต้องคืนลูกค้า', async () => {
      let b = await mustAct(await confirmed(), 'cancel', { by: 'us' });
      b = await mustAct(b, 'pay_refund', { method: 'transfer' });
      b = await mustAct(await mustAct(b, 'restore'), 'waive_deposit');
      at('2027-01-20T14:00:00+07:00');
      b = await mustAct(b, 'check_in');
      at('2027-01-21T11:00:00+07:00');
      b = await mustAct(await mustAct(b, 'check_out'), 'write_off', { amount: 1000 });
      const voided = { paymentId: b.payments.at(-1).id };
      const results = await Promise.all([1, 2, 3].map(() => act(b, 'void_payment', voided)));
      expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
      b = await load(b);
      expect(b).toMatchObject({ total: 1000, paid: 500, writtenOff: 500, balance: 0 });
      expect((await ok('GET', '/today')).refunds).toEqual([]);
      expect(b.activity.slice(0, 2)).toMatchObject([
        { action: 'void_payment', detail: { kind: 'refund', amount: 500 } },
        { action: 'reduce_write_off', detail: { amount: { from: 1000, to: 500 } } },
      ]);
      // เปิดยอดกลับแล้วเก็บได้เท่าที่ขาดจริง
      expect(await mustAct(b, 'undo_write_off')).toMatchObject({ balance: 500, writtenOff: 0 });
    });

    test('เอาค่าเสียหายออก ไม่เกี่ยวกับยอดที่ยกไว้', async () => {
      let b = await mustAct(await checkedOut(), 'write_off', { amount: 500 });
      b = await mustAct(b, 'receive_payment', { kind: 'damage', amount: 200, method: 'cash' });
      b = await mustAct(b, 'void_payment', { paymentId: b.payments.at(-1).id });
      expect(b).toMatchObject({ balance: 0, writtenOff: 500 });
      expect(b.activity[1].action).toBe('receive_payment');
    });

    test('ย้อนไปก่อนเข้าพัก ยอดที่ยกไว้กลับมาต้องเก็บ', async () => {
      let b = await confirmed({ checkOut: '2027-01-23' });
      at('2027-01-20T14:00:00+07:00');
      b = await mustAct(await mustAct(b, 'check_in'), 'check_out');
      b = await mustAct(b, 'write_off', { amount: b.balance });
      b = await mustAct(b, 'restore');
      expect(b).toMatchObject({ status: 'confirmed', writtenOff: 0, balance: b.total - 500 });
    });
  });

  test('ยกเลิกแล้วคืนเงิน และคืนซ้ำไม่ได้', async () => {
    let b = await confirmed();
    b = await mustAct(b, 'receive_payment', { kind: 'balance', amount: 300, method: 'transfer' });
    // ใกล้วันเข้าพัก มัดจำไม่คืน แต่ส่วนที่จ่ายเกินมัดจำต้องคืน
    at('2027-01-18T12:00:00+07:00');
    b = await mustAct(b, 'cancel', { by: 'guest' });
    expect(b.refundDue).toBe(300);
    expect((await ok('GET', '/today')).refunds).toHaveLength(1);
    b = await mustAct(b, 'pay_refund', { method: 'transfer' });
    expect(b).toMatchObject({ refundedOn: '2027-01-18', paid: 500 });
    expect((await act(b, 'pay_refund')).status).toBe(409);
    const today = await ok('GET', '/today');
    expect(today.refunds).toHaveLength(0);
    expect(today.month.income).toBe(500);
    // กดผิด เอาออกได้ แล้วกลับไปเป็นต้องคืนเหมือนเดิม
    b = await mustAct(b, 'void_payment', { paymentId: b.payments.at(-1).id });
    expect(b).toMatchObject({ refundedOn: null, paid: 800, refundDue: 300 });
  });

  test('ลดคืนหลังจ่ายครบ คืนส่วนเกินได้ กดผิดถอยได้ และยกเลิกทีหลังริบได้แค่ยอดมัดจำ', async () => {
    let b = await mustAct(await book({ checkOut: '2027-01-23' }), 'receive_deposit', {
      amount: 1500,
    });
    expect((await act(b, 'pay_refund')).status).toBe(409);
    b = await mustAct(b, 'receive_payment', { kind: 'balance', amount: 1500 });
    b = await ok('PATCH', `/bookings/${b.id}`, { version: b.version, checkOut: '2027-01-21' });
    expect(b).toMatchObject({ total: 1000, paid: 3000, balance: -2000, depositPaid: 1500 });
    expect((await ok('GET', '/today')).refunds).toMatchObject([{ id: b.id }]);
    b = await mustAct(b, 'pay_refund', { method: 'cash' });
    expect(b).toMatchObject({ status: 'confirmed', paid: 1000, balance: 0, refundedOn: null });
    expect(b.payments.at(-1)).toMatchObject({ kind: 'refund', amount: 2000, method: 'cash' });
    expect((await act(b, 'pay_refund')).status).toBe(409);
    expect((await ok('GET', '/today')).refunds).toEqual([]);
    b = await mustAct(b, 'void_payment', { paymentId: b.payments.at(-1).id });
    expect(b).toMatchObject({ status: 'confirmed', paid: 3000, balance: -2000 });
    b = await mustAct(b, 'pay_refund');
    // ตอนรับลงไว้ 1,500 แต่มัดจำของการจองคือ 500 จึงริบได้แค่ 500 จากเงินที่เหลือ 1,000
    at('2027-01-20T12:00:00+07:00');
    b = await mustAct(b, 'cancel', { by: 'guest' });
    expect(b).toMatchObject({ refundDue: 500 });
    // เอารายการคืนออกหลังยกเลิกไม่ได้ ต้องนำกลับมาก่อน ยอดที่ต้องคืนจึงไม่หาย
    const refund = { paymentId: b.payments.at(-1).id };
    expect((await act(b, 'void_payment', refund)).status).toBe(409);
    b = await mustAct(b, 'restore');
    expect(await mustAct(b, 'void_payment', refund)).toMatchObject({ paid: 3000, balance: -2000 });
  });

  describe('โอนหลังหมดเวลา', () => {
    const lateBooking = async () => {
      const b = await book();
      at('2027-01-10T15:00:00+07:00');
      const expired = await ok('GET', `/bookings/${b.id}`);
      expect((await act(expired, 'pay_refund')).status).toBe(409);
      expect((await act(expired, 'receive_late', { amount: 1001 })).status).toBe(400);
      return mustAct(expired, 'receive_late', { amount: 500, method: 'transfer' });
    };
    const move = (b: { id: string; version: number }, o: object) =>
      admin('PATCH', `/bookings/${b.id}`, { version: b.version, ...o });

    test('วันเดิมยังว่าง นำกลับมาแล้วเป็นจองแล้วโดยไม่ต้องโอนใหม่', async () => {
      const b = await lateBooking();
      expect(b).toMatchObject({ status: 'expired', paid: 500, depositPaid: 500, editable: true });
      expect(await unavailable()).toEqual([]);
      expect(await mustAct(b, 'restore')).toMatchObject({ status: 'confirmed', balance: 500 });
      expect(await unavailable()).toEqual(['2027-01-20']);
      expect((await ok('GET', '/today')).refunds).toEqual([]);
    });

    test('คนอื่นได้วันเดิมไปแล้ว ย้ายไปวันอื่นด้วยเงินก้อนเดิม', async () => {
      const b = await lateBooking();
      const other = await book({ phone: '0899999999' });
      expect((await act(b, 'restore')).body.error.code).toBe('night_taken');
      expect((await move(b, { note: 'x' })).status).toBe(400);
      expect((await move(b, { checkOut: '2027-01-22' })).body.error.code).toBe('night_taken');
      const moved = await move(b, { checkIn: '2027-02-01', checkOut: '2027-02-02' });
      expect(moved.body).toMatchObject({
        status: 'confirmed',
        paid: 500,
        balance: 500,
        lateMoves: 0,
        originalCheckIn: '2027-02-01',
      });
      expect(await unavailable()).toEqual(['2027-01-20', '2027-02-01']);
      expect((await ok('GET', `/bookings/${other.id}`)).status).toBe('pending_deposit');
    });

    test('คืนเงินได้ ขึ้นในวันนี้จนกว่าจะคืน กดผิดถอยได้ และคืนแล้วย้ายวันไม่ได้', async () => {
      let b = await lateBooking();
      expect((await ok('GET', '/today')).refunds).toMatchObject([{ id: b.id }]);
      expect((await upload(`/bookings/${b.id}/slips`, JPG)).body.status).toBe('expired');
      b = await mustAct(await ok('GET', `/bookings/${b.id}`), 'pay_refund', { method: 'transfer' });
      expect(b).toMatchObject({ status: 'expired', paid: 0, depositPaid: 0, editable: false });
      const today = await ok('GET', '/today');
      expect(today.refunds).toEqual([]);
      expect(today.month.income).toBe(0);
      expect((await act(b, 'pay_refund')).status).toBe(409);
      expect((await move(b, { checkIn: '2027-02-01', checkOut: '2027-02-02' })).status).toBe(409);
      b = await mustAct(b, 'void_payment', { paymentId: b.payments.at(-1).id });
      expect(b).toMatchObject({ paid: 500, depositPaid: 500, editable: true });
      b = await mustAct(b, 'void_payment', { paymentId: b.payments.at(-1).id });
      expect(b).toMatchObject({ status: 'expired', paid: 0, depositPaid: 0, payments: [] });
      expect(await mustAct(b, 'restore')).toMatchObject({ status: 'pending_deposit' });
    });

    test('ย้ายวันแล้วไม่ใช่รายการที่ระบบยืนยันเอง แม้เคยแนบสลิปเพิ่ม เงินที่ตรวจแล้วจึงไม่ถูกลบ', async () => {
      const late = await lateBooking();
      // สลิปที่ลูกค้าแนบหลังรับเงินช้า ค้างเวลาแนบไว้ที่รายการ
      await getDb().execute(sql`update bookings set slip_at = ${Date.now()} where id = ${late.id}`);
      const moved = await ok('PATCH', `/bookings/${late.id}`, {
        version: late.version,
        checkIn: '2027-02-01',
        checkOut: '2027-02-02',
      });
      expect(moved).toMatchObject({ status: 'confirmed', paid: 500, slipAt: null });
      expect(moved.actions).not.toContain('reject_slip');
      expect((await act(moved, 'reject_slip')).status).toBe(409);
    });

    test('เลยเวลาแล้วเตือนจนกว่าจะเช็ก กดไม่ได้โอนแล้วเงียบ แต่เงินเข้าทีหลังยังรับได้', async () => {
      const lapsed = async () =>
        (await ok('GET', '/today')).lapsed.map((x: { id: string }) => x.id);
      const b = await book();
      expect(await lapsed()).toEqual([]);
      expect((await act(b, 'no_transfer')).status).toBe(409);
      at('2027-01-10T15:00:00+07:00');
      expect(await lapsed()).toEqual([b.id]);
      expect(await unavailable()).toEqual([]);
      // เลยวันเข้าพักไปแล้วก็ยังต้องเช็ก ถ้าโอนมาจริงต้องคืนเงิน
      at('2027-02-10T12:00:00+07:00');
      expect(await lapsed()).toEqual([b.id]);
      const checked = await mustAct(await ok('GET', `/bookings/${b.id}`), 'no_transfer');
      expect(checked).toMatchObject({ status: 'expired', paid: 0 });
      expect(checked.activity[0]).toMatchObject({ action: 'no_transfer', actor: 'a@example.com' });
      expect(await lapsed()).toEqual([]);
      expect((await act(checked, 'no_transfer')).status).toBe(409);
      expect(await mustAct(checked, 'receive_late', { amount: 500 })).toMatchObject({ paid: 500 });
    });

    test('รับเงินที่โอนช้าหรือนำกลับมาแล้ว ไม่เตือนให้เช็กอีก', async () => {
      await lateBooking();
      expect((await ok('GET', '/today')).lapsed).toEqual([]);
      const other = await book({ phone: '0899999999' });
      at('2027-01-10T18:30:00+07:00');
      const expired = await ok('GET', `/bookings/${other.id}`);
      expect((await ok('GET', '/today')).lapsed).toMatchObject([{ id: other.id }]);
      await mustAct(expired, 'restore');
      expect((await ok('GET', '/today')).lapsed).toEqual([]);
    });

    test('กดบันทึกพร้อมกัน เงินเข้าครั้งเดียว', async () => {
      const b = await book();
      at('2027-01-10T15:00:00+07:00');
      const expired = await ok('GET', `/bookings/${b.id}`);
      const results = await Promise.all(
        Array.from({ length: 5 }, () => act(expired, 'receive_late', { amount: 500 })),
      );
      expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
      expect((await ok('GET', `/bookings/${b.id}`)).paid).toBe(500);
    });
  });

  describe('เงินเข้าหลังยกเลิก', () => {
    /** ไม่เจอเงินจึงยกเลิก แล้วมีคนอื่นได้วันนั้นไป */
    const cancelledAndResold = async () => {
      const b = await book();
      await upload(`/bookings/${b.id}/slips`, JPG);
      const cancelled = await mustAct(await ok('GET', `/bookings/${b.id}`), 'cancel', {
        by: 'us',
        reason: 'ไม่พบเงิน',
      });
      await book({ phone: '0899999999' });
      return cancelled;
    };

    test('บันทึกเงินได้แม้วันเดิมมีคนจองแล้ว แล้วคืนเงินได้', async () => {
      let b = await cancelledAndResold();
      expect((await act(b, 'receive_late', { amount: 1001 })).status).toBe(400);
      b = await mustAct(b, 'receive_late', { amount: 500 });
      expect(b).toMatchObject({ status: 'expired', paid: 500, cancelledBy: null, refundDue: null });
      expect(await unavailable()).toEqual(['2027-01-20']);
      expect((await ok('GET', '/today')).refunds).toMatchObject([{ id: b.id }]);
      b = await mustAct(b, 'pay_refund');
      expect(b).toMatchObject({ paid: 0, depositPaid: 0 });
      const today = await ok('GET', '/today');
      expect(today.refunds).toEqual([]);
      expect(today.month.income).toBe(0);
    });

    test('ย้ายไปวันอื่นด้วยเงินก้อนนั้นได้', async () => {
      const b = await mustAct(await cancelledAndResold(), 'receive_late', { amount: 500 });
      expect((await act(b, 'restore')).body.error.code).toBe('night_taken');
      const moved = await ok('PATCH', `/bookings/${b.id}`, {
        version: b.version,
        checkIn: '2027-02-01',
        checkOut: '2027-02-02',
      });
      expect(moved).toMatchObject({ status: 'confirmed', paid: 500, balance: 500 });
      expect(await unavailable()).toEqual(['2027-01-20', '2027-02-01']);
    });

    test('รายการที่รับเงินไว้ก่อนยกเลิก ใช้ทางนี้ไม่ได้ ยอดที่คืนตามกติกาจึงไม่เปลี่ยน', async () => {
      at('2027-01-17T12:00:00+07:00');
      const b = await mustAct(await confirmed(), 'cancel', { by: 'guest' });
      expect(b).toMatchObject({ paid: 500, refundDue: 0 });
      expect(b.actions).not.toContain('receive_late');
      expect((await act(b, 'receive_late', { amount: 500 })).status).toBe(409);
      expect(await ok('GET', `/bookings/${b.id}`)).toMatchObject({
        status: 'cancelled',
        paid: 500,
      });
    });
  });

  test('โอนเต็มก้อนเดียวกับโอนสองก้อน ยอดที่ต้องคืนเท่ากัน ส่วนที่เกินมัดจำคืนเสมอ', async () => {
    const oneStep = async (day: number) =>
      mustAct(
        await book({ checkIn: `2027-01-${day}`, checkOut: `2027-01-${day + 1}` }),
        'receive_deposit',
        {
          amount: 1000,
        },
      );
    const twoSteps = async (day: number) =>
      mustAct(
        await confirmed({ checkIn: `2027-01-${day}`, checkOut: `2027-01-${day + 1}` }),
        'receive_payment',
        { kind: 'balance', amount: 500 },
      );
    const early = [await oneStep(20), await twoSteps(22)];
    const late = [await oneStep(24), await twoSteps(26)];
    const us = await oneStep(28);
    const gone = [await oneStep(14), await twoSteps(16)];
    for (const b of early)
      expect(await mustAct(b, 'cancel', { by: 'guest' })).toMatchObject({ refundDue: 1000 });
    at('2027-01-17T12:00:00+07:00');
    for (const b of gone) expect(await mustAct(b, 'no_show')).toMatchObject({ refundDue: 500 });
    at('2027-01-22T12:00:00+07:00');
    for (const b of late)
      expect(await mustAct(b, 'cancel', { by: 'guest' })).toMatchObject({ refundDue: 500 });
    expect(await mustAct(us, 'cancel', { by: 'us' })).toMatchObject({ refundDue: 1000 });
  });

  test('คืนมัดจำแล้วนำการจองกลับมา ต้องมัดจำใหม่', async () => {
    let b = await mustAct(await confirmed(), 'cancel', { by: 'us', reason: 'น้ำหลาก' });
    const kept = await mustAct(b, 'restore');
    expect(kept).toMatchObject({ status: 'confirmed', depositPaid: 500 });
    b = await mustAct(kept, 'cancel', { by: 'us' });
    b = await mustAct(b, 'pay_refund');
    b = await mustAct(b, 'restore');
    expect(b).toMatchObject({ status: 'pending_deposit', depositPaid: 0, paid: 0, balance: 1000 });
    b = await mustAct(b, 'receive_deposit', { method: 'cash' });
    b = await mustAct(b, 'cancel', { by: 'guest' });
    expect(b).toMatchObject({ refundDue: 500, refundedOn: null });
  });

  test('เอารายการเงินออกได้เฉพาะรายการล่าสุด เอามัดจำออกแล้วกลับไปรอมัดจำ', async () => {
    let b = await confirmed();
    const deposit = b.payments[0].id;
    b = await mustAct(b, 'receive_payment', { kind: 'balance', amount: 500, method: 'cash' });
    expect((await act(b, 'void_payment', { paymentId: deposit })).status).toBe(409);
    b = await mustAct(b, 'void_payment', { paymentId: b.payments[1].id });
    b = await mustAct(b, 'void_payment', { paymentId: deposit });
    expect(b).toMatchObject({ status: 'pending_deposit', depositPaid: 0, paid: 0, payments: [] });
    expect(b.holdExpiresAt).toBe(Date.parse('2027-01-10T15:00:00+07:00'));
  });

  test('เลื่อนช่วงใกล้วันแล้วยกเลิกทีหลัง ไม่คืนมัดจำแม้วันใหม่อยู่ไกล', async () => {
    const b = await confirmed();
    at('2027-01-17T12:00:00+07:00');
    const moved = await ok('PATCH', `/bookings/${b.id}`, {
      version: b.version,
      checkIn: '2027-03-01',
      checkOut: '2027-03-02',
    });
    expect(moved).toMatchObject({ lateMoves: 1, policy: { refund: 0, canMove: false } });
    expect(await mustAct(moved, 'cancel', { by: 'guest' })).toMatchObject({ refundDue: 0 });
  });

  test('รายจ่าย เพิ่ม แก้ ลบ และแยกตามเดือน', async () => {
    const e = { spentOn: '2027-01-05', category: 'electricity', amount: 900 };
    await ok('POST', '/expenses', e);
    await ok('POST', '/expenses', { ...e, spentOn: '2026-12-31', category: 'water', amount: 70 });
    let m = await ok('GET', '/money?month=2027-01');
    expect(m.report).toMatchObject({ expense: 900, profit: -900 });
    expect(m.months.slice(-2)).toMatchObject([
      { month: '2026-12', expense: 70 },
      { month: '2027-01', expense: 900 },
    ]);
    const { id } = m.expenses[0];
    await ok('PUT', `/expenses/${id}`, { ...e, amount: 950 });
    await ok('DELETE', `/expenses/${id}`);
    m = await ok('GET', '/money?month=2027-01');
    expect(m.expenses).toEqual([]);
    for (const bad of [{ amount: 0 }, { category: 'x' }, { spentOn: '2027-02-30' }])
      expect((await admin('POST', '/expenses', { ...e, ...bad })).status).toBe(400);
    expect((await admin('GET', '/money?month=2027-13')).status).toBe(400);
    expect((await admin('DELETE', '/expenses/999')).status).toBe(404);
  });
});

describe('สลิปและรูป', () => {
  test('แนบสลิปแล้วหยุดนับเวลา สลิปไม่ถูกกลับไปรอมัดจำพร้อมเวลาใหม่', async () => {
    const first = await book();
    const res = await upload(`/bookings/${first.id}/slips`, JPG);
    expect(res).toMatchObject({ status: 201, body: { status: 'pending_review' } });
    at('2027-01-11T12:00:00+07:00');
    let b = await ok('GET', `/bookings/${first.id}`);
    expect(b.status).toBe('pending_review');
    const file = await download(`/files/${b.slips[0].id}`);
    expect(file.headers.get('content-type')).toBe('image/jpeg');
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(JPG);
    b = await mustAct(b, 'reject_slip');
    expect(b).toMatchObject({
      status: 'pending_deposit',
      holdExpiresAt: Date.parse('2027-01-11T15:00:00+07:00'),
    });
    await upload(`/bookings/${b.id}/slips`, JPG);
    b = await ok('GET', `/bookings/${b.id}`);
    expect(await mustAct(b, 'receive_deposit')).toMatchObject({ status: 'confirmed' });
  });

  test('ลบสลิปใบสุดท้ายตอนรอตรวจ กลับไปนับเวลาโอน วันไม่ถูกกันค้าง', async () => {
    const { id } = await book();
    await upload(`/bookings/${id}/slips`, JPG);
    const [first, second] = (await upload(`/bookings/${id}/slips`, JPG)).body.slips;
    at('2027-01-11T12:00:00+07:00');
    const one = await ok('DELETE', `/bookings/${id}/slips/${first.id}`);
    expect(one).toMatchObject({ status: 'pending_review', holdExpiresAt: null });
    expect((await admin('DELETE', `/bookings/${id}/slips/${first.id}`)).status).toBe(404);
    expect(await ok('DELETE', `/bookings/${id}/slips/${second.id}`)).toMatchObject({
      status: 'pending_deposit',
      holdExpiresAt: Date.parse('2027-01-11T15:00:00+07:00'),
      slips: [],
    });
    at('2027-01-11T15:00:00+07:00');
    expect(await ok('GET', `/bookings/${id}`)).toMatchObject({ status: 'expired' });
    // รับมัดจำแล้ว ลบสลิปไม่เปลี่ยนสถานะ
    const paid = await confirmed();
    const [slip] = (await upload(`/bookings/${paid.id}/slips`, JPG)).body.slips;
    const after = await ok('DELETE', `/bookings/${paid.id}/slips/${slip.id}`);
    expect(after).toMatchObject({ status: 'confirmed', slips: [] });
  });

  test('ไฟล์ที่ไม่ใช่รูปหรือใหญ่เกินถูกปฏิเสธ และหมดเวลาแล้วแนบไม่ได้', async () => {
    const b = await book();
    const path = `/bookings/${b.id}/slips`;
    const html = new TextEncoder().encode('<script>alert(1)</script>');
    expect((await upload(path, html)).status).toBe(400);
    expect((await upload(path, JPG, 'text/plain')).status).toBe(400);
    const big = new Uint8Array(4 * 1024 * 1024 + 1);
    big.set(JPG);
    expect((await upload(path, big)).status).toBe(400);
    at('2027-01-10T15:00:00+07:00');
    expect((await upload(path, JPG)).body.error.message).toContain('นำกลับมา');
  });

  test('รูปสลิปลบเองหลังลูกค้าออก 90 วัน รูปที่ใช้อยู่ไม่ถูกลบ', async () => {
    const b = await book();
    await upload(`/bookings/${b.id}/slips`, JPG);
    const bill = (await upload('/files?kind=bill', JPG)).body.id;
    await upload('/files?kind=bill', JPG);
    await ok('POST', '/expenses', {
      spentOn: '2027-01-05',
      category: 'water',
      amount: 70,
      fileId: bill,
    });
    const kinds = async () => {
      await cleanUp(getDb(), Date.now());
      const { rows } = await getDb().execute(sql`select kind from files order by kind`);
      return rows.map((r) => r.kind);
    };
    expect(await kinds()).toEqual(['bill', 'bill', 'slip']);
    at('2027-04-21T12:00:00+07:00');
    expect(await kinds()).toEqual(['bill', 'slip']);
    at('2027-04-22T12:00:00+07:00');
    expect(await kinds()).toEqual(['bill']);
  });

  test('คนนอกเปิดได้เฉพาะรูปที่ขึ้นเว็บ ไม่ใช่สลิปหรือบิล', async () => {
    const b = await book();
    await upload(`/bookings/${b.id}/slips`, JPG);
    const slip = (await ok('GET', `/bookings/${b.id}`)).slips[0].id;
    const photo = (await upload('/files?kind=site', JPG)).body.id;
    const open = async (id: string) => (await publicApi.request(`/api/photos/${id}`)).status;
    expect(await open(photo)).toBe(404);
    await ok('PUT', '/photos', [{ id: photo, caption: 'ลำธาร' }]);
    expect(await open(photo)).toBe(200);
    expect(await open(slip)).toBe(404);
    expect((await admin('PUT', '/photos', [{ id: slip, caption: '' }])).status).toBe(404);
    await ok('PATCH', '/settings', { siteHeadline: 'บ้านริมลำธาร', bankAccountNumber: '999' });
    const site = await guest('/site');
    expect(site.body).toMatchObject({ headline: 'บ้านริมลำธาร', photos: [{ caption: 'ลำธาร' }] });
    expect(JSON.stringify(site.body)).not.toContain('999');
    const bad = await admin('PATCH', '/settings', { siteFacebook: 'javascript:alert(1)' });
    expect(bad.status).toBe(400);
  });
});

describe('ลูกค้า', () => {
  test('นับครั้งที่มา ไม่มา และยอดที่จ่ายจริง', async () => {
    const a = await checkedOut();
    const n = await confirmed({ checkIn: '2027-01-25', checkOut: '2027-01-26' });
    at('2027-01-25T22:00:00+07:00');
    await mustAct(n, 'no_show');
    await book({ checkIn: '2027-02-10', checkOut: '2027-02-11', phone: '0899999999' });
    const list = await ok('GET', '/customers');
    expect(list).toHaveLength(2);
    expect(list[1]).toMatchObject({
      name: 'ลูกค้า ก',
      visits: 1,
      noShows: 1,
      spent: 1000,
      lastVisit: '2027-01-20',
    });
    expect(await ok('GET', '/customers?q=081-234')).toHaveLength(1);
    const c = await ok('GET', `/customers/${a.customerId}`);
    expect(c.bookings).toHaveLength(2);
    const again = await book({ checkIn: '2027-03-01', checkOut: '2027-03-02' });
    expect(again.history).toEqual({ visits: 1, noShows: 1 });
  });

  test('แก้ข้อมูลลูกค้าได้ แต่ใช้เบอร์ของคนอื่นไม่ได้', async () => {
    const b = await book();
    await book({ checkIn: '2027-02-10', checkOut: '2027-02-11', phone: '0899999999' });
    const edit = { name: 'ก ใหม่', phone: '0812345678', note: 'ชอบเงียบ', heardFrom: 'friend' };
    expect(await ok('PUT', `/customers/${b.customerId}`, edit)).toMatchObject(edit);
    const taken = await admin('PUT', `/customers/${b.customerId}`, {
      ...edit,
      phone: '0899999999',
    });
    expect(taken).toMatchObject({ status: 409, body: { error: { code: 'not_allowed' } } });
  });
});

describe('ทรัพย์สิน', () => {
  const item = { name: 'ผ้าห่ม', unitValue: 350, quantity: 10, inCheck: true };

  test('เช็กของหลังออก: หายหักจำนวน เสียเปิดงานซ่อม และเช็กซ้ำไม่ได้', async () => {
    await ok('POST', '/items', item);
    await ok('POST', '/items', { ...item, name: 'พัดลม', quantity: 2 });
    const [fan, towel] = (await ok('GET', '/items')).sort(
      (a: { quantity: number }, b: { quantity: number }) => a.quantity - b.quantity,
    );
    const b = await checkedOut();
    expect((await ok('GET', '/today')).unchecked).toMatchObject([{ id: b.id }]);
    const check = {
      issues: [
        { itemId: towel.id, problem: 'missing', quantity: 2 },
        { itemId: fan.id, problem: 'broken', quantity: 1, note: 'ใบหัก' },
      ],
    };
    const both = await Promise.all(
      [1, 2].map(() => admin('POST', `/bookings/${b.id}/check`, check)),
    );
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await ok('GET', '/items')).map((i: { quantity: number }) => i.quantity).sort()).toEqual(
      [2, 8],
    );
    const today = await ok('GET', '/today');
    expect(today).toMatchObject({ unchecked: [], repairs: [{ bookingId: b.id, note: 'ใบหัก' }] });
    expect((await ok('GET', `/bookings/${b.id}`)).check.issues).toHaveLength(2);
  });

  test('เช็กของก่อนลูกค้าออก หรือหายเกินจำนวนที่มี ไม่ได้', async () => {
    await ok('POST', '/items', item);
    const [{ id }] = await ok('GET', '/items');
    const early = await confirmed({ checkIn: '2027-01-15', checkOut: '2027-01-16' });
    expect((await admin('POST', `/bookings/${early.id}/check`, { issues: [] })).status).toBe(409);
    const b = await checkedOut();
    const many = { issues: [{ itemId: id, problem: 'missing', quantity: 11 }] };
    expect((await admin('POST', `/bookings/${b.id}/check`, many)).status).toBe(400);
  });

  test('ของใช้หมดไปที่เคยลงไว้ไม่แสดงและแก้ไม่ได้ แต่ข้อมูลยังอยู่', async () => {
    await ok('POST', '/items', item);
    const { rows } = await getDb().execute<{ id: number }>(sql`
      insert into items (name, kind, location, quantity, condition, in_check, note, created_at)
      values ('สบู่', 'supply', '', 5, 'good', false, '', 0) returning id`);
    const list = await ok('GET', '/items');
    expect(list).toMatchObject([{ name: 'ผ้าห่ม', unitValue: 350 }]);
    const { id: _, ...edit } = list[0];
    const path = `/items/${rows[0]?.id}`;
    expect((await admin('PUT', path, { ...edit, seenQuantity: 5 })).status).toBe(404);
    expect((await admin('DELETE', path)).status).toBe(404);
    expect((await admin('POST', '/items', { ...item, kind: 'supply' })).status).toBe(400);
  });

  test('แก้ข้อมูลของไม่ทับจำนวนที่เพิ่งหักจากการเช็กของ และแก้จำนวนจากยอดเก่าไม่ได้', async () => {
    await ok('POST', '/items', item);
    const [{ id, ...seen }] = await ok('GET', '/items');
    const edit = (o: object) =>
      admin('PUT', `/items/${id}`, { ...seen, seenQuantity: seen.quantity, ...o });
    const b = await checkedOut();
    await ok('POST', `/bookings/${b.id}/check`, {
      issues: [{ itemId: id, problem: 'missing', quantity: 4 }],
    });
    expect((await edit({ note: 'ซื้อที่ตลาด' })).status).toBe(200);
    expect(await ok('GET', '/items')).toMatchObject([{ quantity: 6, note: 'ซื้อที่ตลาด' }]);
    expect((await edit({ quantity: 12, note: 'x' })).body.error.code).toBe('stale');
    expect(await ok('GET', '/items')).toMatchObject([{ quantity: 6, note: 'ซื้อที่ตลาด' }]);
    expect((await edit({ quantity: 12, seenQuantity: 6 })).status).toBe(200);
    expect(await ok('GET', '/items')).toMatchObject([{ quantity: 12 }]);
  });

  test('ซ่อมเสร็จ ค่าซ่อมลงรายจ่ายครั้งเดียวแม้กดพร้อมกัน', async () => {
    await ok('POST', '/repairs', { title: 'ก๊อกน้ำรั่ว' });
    const [{ id }] = await ok('GET', '/repairs');
    await Promise.all([1, 2, 3].map(() => admin('POST', `/repairs/${id}/done`, { cost: 350 })));
    const m = await ok('GET', '/money?month=2027-01');
    expect(m.expenses).toMatchObject([{ category: 'repair', amount: 350, note: 'ก๊อกน้ำรั่ว' }]);
    expect(await ok('GET', '/repairs')).toMatchObject([{ doneOn: '2027-01-10', cost: 350 }]);
    expect((await admin('DELETE', `/repairs/${id}`)).status).toBe(404);
  });
});

describe('วันนี้และ LINE', () => {
  test('แยกคนเข้า คนออก ค้างจ่าย และเตือนค่าไฟ', async () => {
    await checkedOut({ checkIn: '2027-01-11', checkOut: '2027-01-12' });
    at('2027-01-12T12:00:00+07:00');
    await confirmed({ checkIn: '2027-01-12', checkOut: '2027-01-13' });
    await confirmed({ checkIn: '2027-01-13', checkOut: '2027-01-14' });
    const t = await ok('GET', '/today');
    expect([t.arriving, t.tomorrow, t.unpaid, t.leaving].map((l) => l.length)).toEqual([
      1, 1, 1, 0,
    ]);
    expect(t).toMatchObject({ missingBill: false });
    at('2027-02-20T12:00:00+07:00');
    const later = await ok('GET', '/today');
    expect(later).toMatchObject({ missingBill: true, arriving: [] });
    expect(later.overdue).toHaveLength(2);
  });

  test('LINE: สรุปเช้าส่งครั้งเดียวต่อวัน ไม่มีเบอร์ลูกค้า ส่งไม่สำเร็จลองใหม่', async () => {
    await confirmed();
    at('2027-01-20T07:05:00+07:00');
    await runJobs(Date.now());
    expect(line.sent).toEqual([]);
    vi.stubEnv('LINE_CHANNEL_ACCESS_TOKEN', 'token');
    vi.stubEnv('LINE_TO', 'U1, U2');
    line.status = 500;
    await expect(runJobs(Date.now())).rejects.toThrow('LINE');
    line.status = 200;
    await Promise.all([runJobs(Date.now()), runJobs(Date.now())]);
    expect(line.sent.map((s) => s.to)).toEqual(['U1', 'U2']);
    expect(line.sent[0]).toMatchObject({ auth: 'Bearer token' });
    expect(line.sent[0]?.text).toContain('เข้าวันนี้: ลูกค้า ก บ้านพัก เก็บ 500 บาท');
    expect(line.sent[0]?.text).not.toMatch(/08\d/);
    await ok('PATCH', '/settings', { notifyMorning: false });
    at('2027-01-21T07:05:00+07:00');
    await runJobs(Date.now());
    expect(line.sent).toHaveLength(2);
  });

  test('LINE: ผู้รับคนหนึ่งส่งไม่ได้ คนอื่นได้ครบและไม่ได้ซ้ำ', async () => {
    await confirmed();
    at('2027-01-20T09:00:00+07:00');
    await book({ checkIn: '2027-01-21', checkOut: '2027-01-22' });
    vi.stubEnv('LINE_CHANNEL_ACCESS_TOKEN', 'token');
    vi.stubEnv('LINE_TO', 'BAD,U2');
    line.broken = 'BAD';
    for (const minute of [35, 36, 37]) {
      at(`2027-01-20T09:${minute}:00+07:00`);
      await expect(runJobs(Date.now())).rejects.toThrow('LINE');
    }
    expect(line.sent.map((s) => s.to)).toEqual(['U2', 'U2']);
    expect(line.sent.map((s) => s.text).join()).toMatch(/ใกล้หมดเวลาโอน/);
    line.broken = '';
    at('2027-01-20T09:38:00+07:00');
    await runJobs(Date.now());
    expect(line.sent.map((s) => s.to)).toEqual(['U2', 'U2', 'BAD', 'BAD']);
  });

  test('LINE: เตือนใกล้หมดเวลาโอนครั้งเดียว และเงียบเมื่อรับมัดจำแล้ว', async () => {
    vi.stubEnv('LINE_CHANNEL_ACCESS_TOKEN', 'token');
    vi.stubEnv('LINE_TO', 'U1');
    const b = await book();
    at('2027-01-10T14:29:00+07:00');
    await runJobs(Date.now());
    expect(line.sent).toEqual([]);
    at('2027-01-10T14:31:00+07:00');
    await runJobs(Date.now());
    await runJobs(Date.now());
    expect(line.sent).toHaveLength(1);
    expect(line.sent[0]?.text).toContain('เหลือ 29 นาที');
    await mustAct(await mustAct(b, 'extend_hold'), 'receive_deposit');
    await runJobs(Date.parse('2027-01-10T17:20:00+07:00'));
    expect(line.sent).toHaveLength(1);
  });

  test('LINE: สรุปเช้าเตือนรายการที่เลยเวลาโอน จนกว่าจะเช็กเงิน', async () => {
    vi.stubEnv('LINE_CHANNEL_ACCESS_TOKEN', 'token');
    vi.stubEnv('LINE_TO', 'U1');
    const { id } = await book();
    at('2027-01-11T07:05:00+07:00');
    await runJobs(Date.now());
    expect(line.sent).toHaveLength(1);
    expect(line.sent[0]?.text).toContain('เลยเวลาโอน เช็กว่าเงินเข้าหรือยัง: ลูกค้า ก มัดจำ 500 บาท');
    await mustAct(await ok('GET', `/bookings/${id}`), 'no_transfer');
    at('2027-01-12T07:05:00+07:00');
    await runJobs(Date.now());
    expect(line.sent).toHaveLength(1);
  });

  test('LINE: สรุปเช้าเตือนสลิปที่ยังไม่ได้ตรวจทุกวัน จนกว่าจะตรวจ', async () => {
    vi.stubEnv('LINE_CHANNEL_ACCESS_TOKEN', 'token');
    vi.stubEnv('LINE_TO', 'U1');
    const { id } = await book();
    await upload(`/bookings/${id}/slips`, JPG);
    for (const day of [11, 12]) {
      at(`2027-01-${day}T07:05:00+07:00`);
      await runJobs(Date.now());
    }
    const summaries = line.sent.filter((s) => s.text.includes('สลิปรอตรวจ'));
    expect(summaries).toHaveLength(2);
    for (const { text } of summaries) expect(text).toContain('ลูกค้า ก มัดจำ 500 บาท');
    // วันที่สองค้างเกิน 24 ชม. แล้ว มีข้อความตามแยกอีกหนึ่ง
    expect(line.sent.filter((s) => s.text.includes('ค้างตรวจเกิน 24 ชม.'))).toHaveLength(1);
    expect(line.sent).toHaveLength(3);
    await mustAct(await ok('GET', `/bookings/${id}`), 'receive_deposit');
    at('2027-01-13T07:05:00+07:00');
    await runJobs(Date.now());
    expect(line.sent).toHaveLength(3);
  });

  test('คนที่เข้าใช้ มาจากประวัติ ไม่รวมระบบ', async () => {
    await book();
    at('2027-01-10T15:00:00+07:00');
    await ok('GET', '/bookings');
    expect(await ok('GET', '/people')).toMatchObject([{ actor: 'a@example.com' }]);
    expect((await admin('POST', '/bookings', booking())).status).toBe(201);
  });

  test('บันทึกการใช้งานเลือกดูเป็นปีหรือเดือน ตัดตามเวลาไทย', async () => {
    at('2026-12-31T23:30:00+07:00');
    await ok('PATCH', '/settings', { cabinPrice: 1100 });
    at('2027-01-01T00:30:00+07:00');
    await ok('PATCH', '/settings', { cabinPrice: 1200 });
    expect(await ok('GET', '/activity/months')).toEqual(['2027-01', '2026-12']);
    expect(await ok('GET', '/activity?year=2026')).toHaveLength(1);
    expect(await ok('GET', '/activity?year=2027')).toHaveLength(1);
    expect((await admin('GET', '/activity?year=abc')).status).toBe(400);
  });
});
