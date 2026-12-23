import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getDb } from '../src/db.ts';
import { cleanUp } from '../src/files.ts';
import { runJobs } from '../src/jobs.ts';
import { publicApi } from '../src/public.ts';
import { act, admin, book, booking, download, guest, line, mustAct, upload } from './client.ts';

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
  const item = { name: 'ผ้าเช็ดตัว', kind: 'asset', quantity: 10, inCheck: true };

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

  test('ของใกล้หมดเตือน และกดใช้พร้อมกันไม่ทับกัน', async () => {
    await ok('POST', '/items', { name: 'สบู่', kind: 'supply', quantity: 10, lowAt: 3 });
    const [{ id }] = await ok('GET', '/items');
    expect((await ok('GET', '/today')).low).toEqual([]);
    await Promise.all(
      Array.from({ length: 7 }, () => ok('POST', `/items/${id}/adjust`, { by: -1 })),
    );
    expect((await ok('GET', '/today')).low).toMatchObject([{ name: 'สบู่', quantity: 3 }]);
    await ok('POST', `/items/${id}/adjust`, { by: -99 });
    expect((await ok('GET', '/items'))[0].quantity).toBe(0);
    await ok('DELETE', `/items/${id}`);
    expect(await ok('GET', '/items')).toEqual([]);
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
    await ok('POST', '/water', { level: 'strong', note: 'ฝนตกบนเขา' });
    const t = await ok('GET', '/today');
    expect([t.arriving, t.tomorrow, t.unpaid, t.leaving].map((l) => l.length)).toEqual([
      1, 1, 1, 0,
    ]);
    expect(t).toMatchObject({ water: { level: 'strong' }, missingBill: false });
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

  test('คนที่เข้าใช้ มาจากประวัติ ไม่รวมระบบ', async () => {
    await book();
    at('2027-01-10T15:00:00+07:00');
    await ok('GET', '/bookings');
    expect(await ok('GET', '/people')).toMatchObject([{ actor: 'a@example.com' }]);
    expect((await admin('POST', '/bookings', booking())).status).toBe(201);
  });
});
