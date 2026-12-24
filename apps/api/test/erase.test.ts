import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { backup } from '@rkn/db/backup';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { adminApi } from '../src/admin.ts';
import { getDb } from '../src/db.ts';
import { act, admin, book, guest, mustAct, upload } from './client.ts';
import { slipImage } from './qr.ts';

const at = (iso: string) => vi.setSystemTime(new Date(iso));
const REF = 'REF0000000000001';
const NAME = 'สมมติ ทดสอบลบ';
const PHONE = '0810000001';

async function ok(method: string, path: string, body?: unknown) {
  const res = await admin(method, path, body);
  if (res.status >= 300) throw new Error(JSON.stringify(res));
  return res.body;
}
const erase = (id: number, phone = PHONE) => admin('POST', `/customers/${id}/erase`, { phone });
const mine = (o: object = {}) => book({ guestName: NAME, phone: PHONE, ...o });
const edit = async (b: { id: string; version: number }, o: object) =>
  ok('PATCH', `/bookings/${b.id}`, { version: b.version, ...o });

/** ทุกตัวอักษรในฐานข้อมูล ใช้ไฟล์สำรองเพราะมีทุกตารางเสมอ รวมตารางที่เพิ่มทีหลัง */
async function everything(): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'rkn-erase-'));
  try {
    const file = await backup(String(process.env.DATABASE_URL), 'test', folder);
    return gunzipSync(await readFile(file)).toString();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at('2027-01-10T12:00:00+07:00');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** พักจนออกแล้ว และทิ้งข้อมูลไว้ในทุกที่ที่เก็บได้ */
async function fullStay() {
  await ok('POST', '/items', { name: 'พัดลม', quantity: 2, inCheck: true });
  const [fan] = await ok('GET', '/items');
  let b = await mine({ guestName: 'ชื่อเดิม ก่อนแก้', phone: '0810000009', note: 'แพ้ถั่วลิสง' });
  // แก้เบอร์แล้วเบอร์เก่าค้างเป็นลูกค้าที่ไม่มีการจอง
  b = await edit(b, { guestName: NAME, phone: PHONE });
  await getDb().execute(sql`update bookings
    set public_token = 'SECRET-TOKEN', request_key = 'SECRET-KEY' where id = ${b.id}`);
  b = (await upload(`/bookings/${b.id}/slips`, await slipImage(REF), 'image/png')).body;
  b = await mustAct(b, 'receive_deposit');
  await ok('PUT', `/customers/${b.customerId}`, {
    name: NAME,
    phone: PHONE,
    note: 'ชอบห้องเงียบ',
    heardFrom: 'friend',
  });
  at('2027-01-20T14:00:00+07:00');
  b = await mustAct(b, 'check_in', { payment: { amount: 500, method: 'cash' } });
  at('2027-01-21T11:00:00+07:00');
  b = await mustAct(b, 'check_out');
  const issue = { itemId: fan.id, problem: 'broken', quantity: 1, note: 'น้องสมมติทำตก' };
  await ok('POST', `/bookings/${b.id}/check`, { issues: [issue] });
  return b;
}

describe('ลบข้อมูลลูกค้า', () => {
  test('ไม่เหลือชื่อ เบอร์ สลิป หรือโน้ตในตารางไหนเลย และรายรับทุกเดือนเท่าเดิม', async () => {
    const b = await fullStay();
    const cancelled = await mustAct(
      await mine({ checkIn: '2027-03-01', checkOut: '2027-03-02' }),
      'cancel',
      { by: 'guest', reason: 'ป่วยกะทันหัน' },
    );
    // พิมพ์ไว้ที่อื่นซึ่งไม่ได้ผูกกับลูกค้า
    await ok('POST', '/expenses', {
      spentOn: '2027-01-21',
      category: 'other',
      amount: 90,
      note: `ค่ารถไปรับ ${NAME} โทร 081-000 0001`,
    });
    await ok('POST', '/closures', {
      from: '2027-04-01',
      to: '2027-04-01',
      reason: 'กันไว้ให้ +66810000001',
    });
    const other = await book({
      checkIn: '2027-05-01',
      checkOut: '2027-05-02',
      phone: '0899999999',
      note: `เพื่อนของ ${NAME}`,
    });
    const secrets = [
      ...[NAME, 'สมมติ', 'ชื่อเดิม', PHONE, '0810000009', '081-000 0001', '66810000001', REF],
      ...['แพ้ถั่วลิสง', 'ชอบห้องเงียบ', 'ทำตก', 'ป่วยกะทันหัน', 'SECRET-TOKEN', 'SECRET-KEY'],
    ];
    const text = await everything();
    for (const secret of secrets) expect(text).toContain(secret);
    const money = async () => {
      const { report, months, payments } = await ok('GET', '/money?month=2027-01');
      return { report, months, payments: payments.map((p: object) => ({ ...p, guestName: '' })) };
    };
    const before = await money();
    expect(before.report.income).toBe(1000);

    expect((await erase(b.customerId)).status).toBe(200);

    const left = await everything();
    for (const secret of secrets) expect(left).not.toContain(secret);
    expect(left).toContain(`${b.id}`);
    expect(await money()).toEqual(before);
    const after = await ok('GET', `/bookings/${b.id}`);
    expect(after).toMatchObject({
      guestName: 'ลบข้อมูลแล้ว',
      phone: '',
      erased: true,
      checkIn: b.checkIn,
      checkOut: b.checkOut,
      total: b.total,
      paid: b.paid,
      payments: b.payments,
      slips: [],
      actions: [],
      editable: false,
      check: { issues: [{ name: 'พัดลม', quantity: 1, note: '' }] },
    });
    // ประวัติยังบอกได้ว่าใครทำอะไรเมื่อไร และแก้ยอดหรือวันอะไรไป
    expect(after.activity.map((a: { action: string }) => a.action)).toContain('check_in');
    expect((await ok('GET', `/bookings/${cancelled.id}`)).status).toBe('cancelled');
    const [log] = await ok('GET', '/activity');
    expect(log).toMatchObject({ action: 'erase_customer', actor: 'a@example.com' });
    // ลูกค้าคนอื่นไม่หาย เหลือแค่โน้ตที่พูดถึงคนนี้ที่ถูกแทน
    expect(await ok('GET', `/bookings/${other.id}`)).toMatchObject({
      guestName: 'ลูกค้า ก',
      phone: '0899999999',
      note: 'เพื่อนของ ลบข้อมูลแล้ว',
    });
  });

  test('ไม่ได้ล็อกอินลบไม่ได้ และเว็บลูกค้าไม่มีคำสั่งนี้', async () => {
    const b = await mustAct(await mine(), 'cancel', { by: 'guest' });
    expect(
      (await admin('POST', `/customers/${b.customerId}/erase`, { phone: PHONE }, '')).status,
    ).toBe(401);
    const direct = await adminApi.request(`/admin/api/customers/${b.customerId}/erase`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone: PHONE }),
    });
    expect(direct.status).toBe(401);
    expect(await everything()).toContain(PHONE);
  });

  test('ต้องส่งเบอร์ที่ตรงมายืนยัน และลบซ้ำไม่ได้', async () => {
    const { customerId } = await mustAct(await mine(), 'cancel', { by: 'guest' });
    expect((await admin('POST', `/customers/${customerId}/erase`, {})).status).toBe(400);
    expect((await erase(customerId, '0810000002')).body.error.field).toBe('phone');
    expect((await ok('GET', `/customers/${customerId}`)).name).toBe(NAME);
    expect((await erase(customerId, '081-000-0001')).status).toBe(200);
    expect((await erase(customerId)).status).toBe(404);
    expect((await admin('GET', `/customers/${customerId}`)).status).toBe(404);
    expect(await ok('GET', '/customers')).toEqual([]);
  });

  test('ยังลบไม่ได้ถ้ามีการจองที่ไม่จบ ยังไม่คืนเงิน หรือสลิปที่แนบช้ายังไม่ตรวจ', async () => {
    let b = await mine();
    const blocked = async (reason: string) => {
      const res = await erase(b.customerId);
      expect(res).toMatchObject({ status: 409, body: { error: { code: 'not_allowed' } } });
      expect(res.body.error.message).toContain(`${b.id} ${reason}`);
      expect((await ok('GET', `/customers/${b.customerId}`)).name).toBe(NAME);
    };
    await blocked('สถานะ "รอมัดจำ"');
    b = (await upload(`/bookings/${b.id}/slips`, await slipImage(REF), 'image/png')).body;
    await blocked('สถานะ "รอตรวจสลิป"');
    b = await mustAct(b, 'receive_deposit');
    await blocked('สถานะ "จองแล้ว"');
    b = await mustAct(b, 'cancel', { by: 'us' });
    await blocked('ยังไม่ได้คืนเงิน');
    b = await mustAct(b, 'pay_refund');
    await getDb().execute(sql`update bookings set status = 'expired', slip_at = 1`);
    await blocked('มีสลิปที่ยังไม่ได้ตรวจ');
    await getDb().execute(sql`update bookings set status = 'cancelled', slip_at = null`);
    expect((await erase(b.customerId)).status).toBe(200);
  });

  test('หมดเวลาโอนแล้วลบได้ และหลังลบแล้วแก้หรือนำกลับมาไม่ได้', async () => {
    const b = await mine();
    at('2027-01-11T12:00:00+07:00');
    expect((await erase(b.customerId)).status).toBe(200);
    const after = await ok('GET', `/bookings/${b.id}`);
    expect((await act(after, 'restore')).status).toBe(409);
    expect((await act(after, 'receive_late', { amount: 500 })).status).toBe(409);
    const change = { version: after.version, phone: PHONE };
    expect((await admin('PATCH', `/bookings/${b.id}`, change)).status).toBe(409);
    expect(
      (await upload(`/bookings/${b.id}/slips`, await slipImage(REF), 'image/png')).status,
    ).toBe(409);
    // เบอร์เดิมกลับมาจองได้เหมือนลูกค้าใหม่
    const again = await mine();
    expect(again.customerId).not.toBe(b.customerId);
    expect(again.history).toEqual({ visits: 0, noShows: 0 });
  });

  test('ประวัติเก่าที่ไม่ได้จดเลขลูกค้าไว้ก็ลบ โดยไม่แตะประวัติของคนอื่น', async () => {
    const b = await mustAct(await mine(), 'cancel', { by: 'guest' });
    const other = await book({ guestName: 'คนอื่น', phone: '0899999999' });
    const put = (id: number, name: string, phone: string, note = '') =>
      ok('PUT', `/customers/${id}`, { name, phone, note, heardFrom: null });
    await put(b.customerId, 'ชื่อกลาง', '0810000005');
    await put(b.customerId, NAME, '0810000006', 'โน้ตลับ');
    await put(b.customerId, NAME, PHONE);
    await put(other.customerId, 'คนอื่นมาก', '0899999999');
    await getDb().execute(
      sql`update activity_log set detail = (detail::jsonb - 'customerId')::json where action = 'edit_customer'`,
    );
    expect((await erase(b.customerId)).status).toBe(200);
    const left = await everything();
    for (const secret of ['ชื่อกลาง', '0810000005', '0810000006', 'โน้ตลับ'])
      expect(left).not.toContain(secret);
    expect(left).toContain('คนอื่นมาก');
  });

  test('ชื่อคำเดียวไม่ไปลบคำธรรมดาในโน้ตอื่น', async () => {
    const b = await mustAct(await mine({ guestName: 'น้ำ' }), 'cancel', { by: 'guest' });
    await ok('POST', '/water', { level: 'murky', note: 'น้ำขุ่นตั้งแต่เช้า' });
    expect((await erase(b.customerId)).status).toBe(200);
    expect((await ok('GET', '/today')).water.note).toBe('น้ำขุ่นตั้งแต่เช้า');
  });

  test('จ่ายไม่ครบแล้วลบ ไม่ค้างอยู่ในเรื่องที่ต้องตามเก็บเงิน', async () => {
    let b = await mustAct(await mine(), 'receive_deposit');
    at('2027-01-20T14:00:00+07:00');
    b = await mustAct(b, 'check_in');
    at('2027-01-21T11:00:00+07:00');
    b = await mustAct(b, 'check_out');
    expect((await ok('GET', '/today')).unpaid).toHaveLength(1);
    expect((await erase(b.customerId)).status).toBe(200);
    expect((await ok('GET', '/today')).unpaid).toEqual([]);
  });
});

test('ฐานข้อมูลขัดข้องระหว่างจอง ชื่อและเบอร์ไม่ไปอยู่ใน log', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await getDb().execute(sql`alter table bookings rename to bookings_away`);
  try {
    const res = await admin('POST', '/bookings', {
      ...{ checkIn: '2027-01-20', checkOut: '2027-01-21', cabin: true, campGuests: 0 },
      ...{ guestName: NAME, phone: PHONE },
    });
    expect(res.status).toBe(500);
  } finally {
    await getDb().execute(sql`alter table bookings_away rename to bookings`);
  }
  expect(log).toHaveBeenCalled();
  expect(JSON.stringify(log.mock.calls)).not.toMatch(new RegExp(`${NAME}|${PHONE}`));
  expect((await guest('/health')).status).toBe(200);
});
