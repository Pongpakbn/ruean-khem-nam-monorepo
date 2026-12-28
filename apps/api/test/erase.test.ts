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
import { promptPayText, qrImage, slipImage } from './qr.ts';

const at = (iso: string) => vi.setSystemTime(new Date(iso));
const REF = 'REF0000000000001';
const NAME = 'สมมติ ทดสอบลบ';
const PHONE = '0810000001';

async function ok(method: string, path: string, body?: unknown) {
  const res = await admin(method, path, body);
  if (res.status >= 300) throw new Error(JSON.stringify(res));
  return res.body;
}
const erase = (id: number, phone = PHONE, others: object[] = []) =>
  admin('POST', `/customers/${id}/erase`, { phone, others });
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
  await ok('PUT', `/customers/${b.customerId}`, {
    name: NAME,
    phone: PHONE,
    note: 'ชอบห้องเงียบ',
    heardFrom: 'friend',
  });
  at('2027-01-20T14:00:00+07:00');
  b = await mustAct(await ok('GET', `/bookings/${b.id}`), 'confirm_money');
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
    // QR ที่ไม่ใช่สลิป ระบบไม่ยืนยันให้เอง จึงยังรอตรวจ
    b = (await upload(`/bookings/${b.id}/slips`, await qrImage(promptPayText), 'image/png')).body;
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
    // โน้ตที่พูดถึงน้ำเฉย ๆ ใช้รายการซ่อมแทนได้ทุกหน้าจอที่ยังมีให้เขียน
    await ok('POST', '/repairs', { title: 'น้ำขุ่นตั้งแต่เช้า' });
    expect((await erase(b.customerId)).status).toBe(200);
    expect(JSON.stringify(await ok('GET', '/repairs'))).toContain('น้ำขุ่นตั้งแต่เช้า');
  });

  test('ยังจ่ายไม่ครบลบไม่ได้ บอกว่าติดรายการไหน รับเงินครบแล้วจึงลบได้', async () => {
    let b = await mustAct(await mine(), 'receive_deposit');
    at('2027-01-20T14:00:00+07:00');
    b = await mustAct(b, 'check_in');
    at('2027-01-21T11:00:00+07:00');
    b = await mustAct(b, 'check_out');
    expect((await ok('GET', '/today')).unpaid).toHaveLength(1);
    const blocked = await erase(b.customerId);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.message).toContain(`${b.id} ยังจ่ายไม่ครบ ค้าง 500 บาท`);
    expect((await ok('GET', `/customers/${b.customerId}`)).name).toBe(NAME);
    await mustAct(b, 'receive_payment', { kind: 'balance', amount: b.balance, method: 'cash' });
    expect((await erase(b.customerId)).status).toBe(200);
  });

  test('ยกยอดค้างแล้วลบได้ ยอดเงินอยู่ครบ และลบแล้วเปิดยอดกลับมาไม่ได้', async () => {
    let b = await mustAct(await mine(), 'receive_deposit');
    at('2027-01-20T14:00:00+07:00');
    b = await mustAct(b, 'check_in');
    at('2027-01-21T11:00:00+07:00');
    b = await mustAct(b, 'check_out');
    b = await mustAct(b, 'write_off', { amount: b.balance });
    expect((await erase(b.customerId)).status).toBe(200);
    const after = await ok('GET', `/bookings/${b.id}`);
    expect(after).toMatchObject({ erased: true, balance: 0, writtenOff: 500, total: 1000 });
    expect((await act(after, 'undo_write_off')).status).toBe(409);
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

const put = (id: number, o: { name: string; phone: string; note?: string }) =>
  ok('PUT', `/customers/${id}`, { note: '', heardFrom: null, ...o });
/** ทำให้เหมือนประวัติที่จดไว้ก่อนมีเลขลูกค้า */
const forgetIds = () =>
  getDb().execute(
    sql`update activity_log set detail = (detail::jsonb - 'customerId')::json where action = 'edit_customer'`,
  );
const cancelled = async (o: object) =>
  mustAct(await book({ guestName: 'เอ', phone: PHONE, ...o }), 'cancel', { by: 'guest' });
const spend = (note: string) =>
  ok('POST', '/expenses', { spentOn: '2027-01-05', category: 'other', amount: 50, note });
const OTHER = { checkIn: '2027-02-10', checkOut: '2027-02-11' };

describe('ลบให้หมดแม้เคยเปลี่ยนเบอร์หรือชื่อ', () => {
  test.each(['ใหม่', 'เก่า'])(
    'แก้โน้ตแล้วเปลี่ยนเบอร์ผ่านการจอง ประวัติแบบ%sของเบอร์เดิมหายด้วย',
    async (kind) => {
      let b = await mine({ guestName: 'เอ', phone: '0810000009' });
      const oldId = b.customerId;
      await put(oldId, { name: 'เอ', phone: '0810000009', note: 'โน้ตก่อนย้าย' });
      if (kind === 'เก่า') await forgetIds();
      b = await edit(b, { phone: PHONE });
      expect(b.customerId).not.toBe(oldId);
      await mustAct(b, 'cancel', { by: 'guest' });
      expect((await erase(b.customerId)).status).toBe(200);
      const left = await everything();
      for (const secret of ['โน้ตก่อนย้าย', '"เอ"', '0810000009', PHONE])
        expect(left).not.toContain(secret);
    },
  );

  test('เบอร์เดิมยังมีการจองของตัวเอง ถือเป็นลูกค้าอีกคน ประวัติไม่หาย', async () => {
    let b = await mine({ guestName: 'เอ', phone: '0810000009' });
    await book({ ...OTHER, guestName: 'เอ', phone: '0810000009' });
    await put(b.customerId, { name: 'เอ', phone: '0810000009', note: 'โน้ตของเบอร์เดิม' });
    b = await edit(b, { phone: PHONE });
    await mustAct(b, 'cancel', { by: 'guest' });
    const keep = [{ id: 1, same: false, name: 'เอ', note: 'โน้ตของเบอร์เดิม' }];
    expect((await erase(b.customerId, PHONE, keep)).status).toBe(200);
    const [log] = (await ok('GET', '/activity')).filter(
      (a: { action: string }) => a.action === 'edit_customer',
    );
    expect(log.detail).toMatchObject({ name: 'เอ', note: { to: 'โน้ตของเบอร์เดิม' } });
  });

  test('ประวัติเก่าที่เปลี่ยนแค่ชื่อ ไล่กลับไปถึงชื่อแรกได้', async () => {
    const b = await cancelled({ guestName: 'ชื่อแรก' });
    await put(b.customerId, { name: 'ชื่อแรก', phone: PHONE, note: 'โน้ตยุคแรก' });
    await put(b.customerId, { name: 'ชื่อสอง', phone: PHONE });
    await forgetIds();
    expect((await erase(b.customerId)).status).toBe(200);
    const left = await everything();
    for (const secret of ['ชื่อแรก', 'ชื่อสอง', 'โน้ตยุคแรก']) expect(left).not.toContain(secret);
  });

  test('ชื่อที่มีเครื่องหมายพิเศษไม่ค้างในประวัติ และประวัติยังเป็น JSON ที่อ่านได้', async () => {
    const odd = 'สมมติ "เอ\\บี" ทดสอบ';
    const b = await cancelled({ guestName: odd });
    await spend(`ซื้อของให้ ${odd} แล้ว`);
    expect((await erase(b.customerId)).status).toBe(200);
    expect(await everything()).not.toMatch(/สมมติ|เอ\\|บี/);
    const [, spent] = await ok('GET', '/activity');
    expect(spent).toMatchObject({
      action: 'add_expense',
      detail: { category: 'other', amount: 50, reason: 'ซื้อของให้ ลบข้อมูลแล้ว แล้ว' },
    });
  });
});

describe('ลบแล้วไม่กระทบข้อความของคนอื่น', () => {
  test('เบอร์เก่าที่ตอนนี้เป็นของลูกค้าอีกคนไม่ถูกแทน', async () => {
    const a = await cancelled({ guestName: NAME, phone: '0810000005' });
    await put(a.customerId, { name: NAME, phone: PHONE });
    const b = await book({ ...OTHER, guestName: 'บี', phone: '0810000005' });
    await edit(b, { phone: '0810000006' });
    await book({ checkIn: '2027-02-20', checkOut: '2027-02-21', phone: '0810000005' });
    await spend('โทรหาบี 081-000-0005 แล้ว');
    expect((await erase(a.customerId)).status).toBe(200);
    const after = await ok('GET', `/bookings/${b.id}`);
    expect(after.activity[0].detail.phone).toEqual({ from: '0810000005', to: '0810000006' });
    expect((await ok('GET', '/money?month=2027-01')).expenses[0].note).toBe(
      'โทรหาบี 081-000-0005 แล้ว',
    );
    expect(await everything()).not.toContain(PHONE);
  });

  test('ชื่อเล่นซ้ำในประวัติเก่า ไม่ลามไปเบอร์และชื่อของคนชื่อซ้ำ', async () => {
    const a = await cancelled({});
    const twin = await book({ ...OTHER, guestName: 'เอ', phone: '0820000001' });
    await put(twin.customerId, { name: 'เอ แซ่ตั้ง', phone: '0820000002' });
    await put(twin.customerId, { name: 'เอ', phone: '0820000003' });
    await put(a.customerId, { name: 'เอ', phone: PHONE, note: 'โน้ตของคนที่ลบ' });
    await forgetIds();
    await spend('เอ แซ่ตั้ง ฝากจ่าย โทร 0820000001 หรือ 0820000002');
    expect((await erase(a.customerId)).status).toBe(200);
    const left = await everything();
    expect(left).toContain('เอ แซ่ตั้ง ฝากจ่าย โทร 0820000001 หรือ 0820000002');
    const phones = (await ok('GET', '/activity')).map(
      (l: { detail: { phone?: object } }) => l.detail.phone,
    );
    expect(phones).toContainEqual({ from: '0820000002', to: '0820000003' });
    expect(left).not.toContain('โน้ตของคนที่ลบ');
  });

  test('ชื่อเป็นส่วนหนึ่งของชื่ออื่นไม่ถูกแทน ชื่อที่แยกได้ชัดยังถูกแทน', async () => {
    const b = await cancelled({ guestName: 'สมชาย ใจ' });
    const kept = ['พบสมชาย ใจดี', 'สมชาย ใจดี', 'คุณสมชาย ใจงาม', 'ถึงบ้านสมชาย ใจ'];
    const found = ['สมชาย ใจ', 'รับคุณสมชาย ใจ', '(สมชาย  ใจ)', 'ให้ สมชาย ใจ, บี'];
    for (const note of [...kept, ...found]) await spend(note);
    expect((await erase(b.customerId)).status).toBe(200);
    const notes = (await ok('GET', '/money?month=2027-01')).expenses.map(
      (e: { note: string }) => e.note,
    );
    expect(notes.reverse()).toEqual([
      ...kept,
      'ลบข้อมูลแล้ว',
      'รับคุณลบข้อมูลแล้ว',
      '(ลบข้อมูลแล้ว)',
      'ให้ ลบข้อมูลแล้ว, บี',
    ]);
  });

  test('ชื่อเต็มซ้ำกับลูกค้าอีกคน ข้อความที่พูดถึงชื่อนั้นไม่ถูกแทน', async () => {
    const b = await cancelled({ guestName: NAME });
    const twin = await book({ ...OTHER, guestName: 'บี', phone: '0820000001' });
    await edit(twin, { guestName: NAME });
    await spend(`${NAME} ฝากซื้อน้ำแข็ง`);
    expect((await erase(b.customerId)).status).toBe(200);
    const after = await ok('GET', `/bookings/${twin.id}`);
    expect(after.activity[0].detail.guestName).toEqual({ from: 'บี', to: NAME });
    expect(await everything()).toContain(`${NAME} ฝากซื้อน้ำแข็ง`);
  });

  test.each(['คุณ แดง', 'พี่ แดง', 'นาง ฟ้า', 'คุณ น้องแดง'])(
    'ชื่อเล่นที่มีคำนำหน้า "%s" ไม่นับเป็นชื่อเต็ม ข้อความถึงคนชื่อเดียวกันไม่ถูกแทน',
    async (guestName) => {
      const b = await cancelled({ guestName });
      const text = `เพื่อนฝากบอก ${guestName} โทร 0820000001`;
      const other = await book({ ...OTHER, guestName: 'แดง', phone: '0820000001', note: text });
      await ok('POST', '/closures', { from: '2027-04-01', to: '2027-04-01', reason: text });
      expect((await erase(b.customerId)).status).toBe(200);
      expect((await ok('GET', `/bookings/${other.id}`)).note).toBe(text);
      const [night] = await getDb()
        .execute(sql`select closed_reason from nights where closed_reason is not null`)
        .then((r) => r.rows);
      expect(night).toEqual({ closed_reason: text });
      expect(await everything()).not.toContain(PHONE);
    },
  );

  const TITLES = [
    'ป้า',
    'ลุง',
    'น้า',
    'เจ๊',
    'เฮีย',
    'หมอ',
    'น.ส.',
    'ด.ช.',
    'ดร.',
    'Mr.',
    'mrs',
    'Miss',
  ];
  test.each([...TITLES, 'ช่าง', 'กำนัน'])(
    'ลบ "%s แดง" แล้วข้อความถึงลูกค้าอีกคนที่ชื่อแดงไม่ถูกแทน',
    async (title) => {
      const text = `${title} แดง ฝากของไว้`;
      const other = await book({ ...OTHER, guestName: 'คุณแดง', phone: '0820000001', note: text });
      const b = await cancelled({ guestName: `${title} แดง` });
      expect((await erase(b.customerId)).status).toBe(200);
      expect((await ok('GET', `/bookings/${other.id}`)).note).toBe(text);
    },
  );

  test.each(TITLES)('"%s แดง" เป็นชื่อเล่น ไม่มีลูกค้าอีกคนก็ไม่แทน', async (title) => {
    const notes = [`${title} แดง ฝากของไว้`];
    expect(await notesAfterErasing(`${title} แดง`, notes)).toEqual(notes);
  });

  test.each(['ป้า สมชาย ใจดี', 'น.ส.สมชาย ใจดี', 'Mr. สมชาย ใจดี'])(
    'ชื่อเต็มที่กรอกว่า "%s" ยังถูกแทน',
    async (guestName) => {
      const notes = [guestName, 'สมชาย ใจดี', 'น.ส.สมชาย ใจดี'];
      const after = await notesAfterErasing(guestName, notes);
      expect(after.join()).not.toMatch(/สมชาย|ใจดี/);
    },
  );

  /** ลบลูกค้าชื่อนี้ แล้วคืนโน้ตรายจ่ายที่พิมพ์ไว้ก่อนลบ */
  async function notesAfterErasing(guestName: string, notes: string[]): Promise<string[]> {
    const b = await cancelled({ guestName });
    for (const note of notes) await spend(note);
    expect((await erase(b.customerId)).status).toBe(200);
    const { expenses } = await ok('GET', '/money?month=2027-01');
    return expenses.map((e: { note: string }) => e.note).reverse();
  }

  test.each(['คุณสมชาย ใจดี', 'คุณ สมชาย ใจดี', 'นายสมชาย  ใจดี', 'พี่สมชาย ใจดี', 'สมชาย ใจดี'])(
    'ชื่อเต็มที่กรอกว่า "%s" ถูกแทนไม่ว่าในโน้ตจะใช้คำนำหน้าไหน',
    async (guestName) => {
      const notes = ['สมชาย ใจดี', 'พี่สมชาย ใจดี', 'คุณสมชาย ใจดี', 'รับ คุณ สมชาย ใจดี'];
      expect(await notesAfterErasing(guestName, notes)).toEqual([
        'ลบข้อมูลแล้ว',
        'พี่ลบข้อมูลแล้ว',
        'คุณลบข้อมูลแล้ว',
        'รับ คุณ ลบข้อมูลแล้ว',
      ]);
    },
  );

  test.each([
    ['นางฟ้า ใจดี', 'ฟ้า ใจดี'],
    ['ฟ้า ใจดี', 'นางฟ้า ใจดี'],
    ['น้องนุช ใจดี', 'นุช ใจดี'],
    ['คุณากร ใจดี', 'ากร ใจดี'],
    ['นางสาวิตรี ใจดี', 'สาวิตรี ใจดี'],
    ['อารี ใจดี', 'รี ใจดี'],
    ['Mrinal ใจดี', 'inal ใจดี'],
  ])('ลบ "%s" แล้วไม่แตะ "%s" เพราะอาจเป็นคนละคน', async (guestName, kept) => {
    expect(await notesAfterErasing(guestName, [guestName, `คุณ${guestName}`, kept])).toEqual([
      'ลบข้อมูลแล้ว',
      'คุณลบข้อมูลแล้ว',
      kept,
    ]);
  });

  test.each([
    ['คุณสมชาย ใจดี', 'สมชาย  ใจดี'],
    ['สมชาย ใจดี', 'พี่ สมชาย ใจดี'],
    ['นางฟ้า ใจดี', 'ฟ้า ใจดี'],
    ['ฟ้า ใจดี', 'นางฟ้า ใจดี'],
  ])('ลบ "%s" แต่ลูกค้าอีกคนชื่อ "%s" ข้อความที่พูดถึงไม่ถูกแทน', async (guestName, other) => {
    await book({ ...OTHER, guestName: other, phone: '0820000001' });
    const notes = [guestName, other, `คุณ${guestName}`];
    expect(await notesAfterErasing(guestName, notes)).toEqual(notes);
  });
});

describe('เบอร์เดิมมีคนอื่นมาจองต่อ', () => {
  const OLD_PHONE = '0810000009';
  const old = (id: number, same: number[] = []) =>
    ok('GET', `/customers/${id}/old?same=${same.join(',')}`);

  /** ก จองด้วยเบอร์เดิม ย้ายไปเบอร์ใหม่ผ่านการจอง แล้วมีคนใหม่มาจองด้วยเบอร์เดิม */
  async function handedOver() {
    at('2027-01-10T12:01:00+07:00');
    let a = await mine({ phone: OLD_PHONE });
    const oldId = a.customerId;
    at('2027-01-10T12:02:00+07:00');
    await put(oldId, { name: NAME, phone: OLD_PHONE, note: 'ก แพ้ถั่ว' });
    at('2027-01-10T12:03:00+07:00');
    a = await edit(a, { phone: PHONE });
    a = await mustAct(a, 'cancel', { by: 'guest' });
    at('2027-01-10T12:04:00+07:00');
    const b = await book({ ...OTHER, guestName: 'บี มาใหม่', phone: OLD_PHONE, note: 'บีมาค่ำ' });
    expect(b.customerId).toBe(oldId);
    return { a, b, oldId };
  }
  const row = (id: number) => ok('GET', `/customers/${id}`);

  test('หน้าต่างลบได้รายชื่อเดิม พร้อมการจองและชื่อที่ควรใช้ต่อ', async () => {
    const { a, b, oldId } = await handedOver();
    expect(await old(a.customerId)).toEqual([
      {
        id: oldId,
        name: NAME,
        phone: OLD_PHONE,
        note: 'ก แพ้ถั่ว',
        bookings: [
          { id: b.id, guestName: 'บี มาใหม่', checkIn: b.checkIn, status: 'pending_deposit' },
        ],
        blocked: [`${b.id} สถานะ "รอมัดจำ" ยังไม่จบ`],
        suggested: { name: 'บี มาใหม่', note: '' },
      },
    ]);
    // คนใหม่ไม่ได้มาจากรายชื่อไหน
    expect(await old(oldId)).toEqual([]);
  });

  test('ไม่บอกว่าคนเดียวกันหรือคนละคน หรือส่งรายชื่ออื่นมา ลบไม่ได้', async () => {
    const { a, oldId } = await handedOver();
    const stranger = await book({
      ...{ checkIn: '2027-02-20', checkOut: '2027-02-21' },
      ...{ guestName: 'ไม่เกี่ยว', phone: '0820000001' },
    });
    const same = { id: oldId, same: true };
    const wrong = [
      [],
      [{ id: stranger.customerId, same: true }],
      [same, { id: stranger.customerId, same: true }],
      [{ id: a.customerId, same: true }],
      [same, same],
    ];
    const before = await everything();
    for (const others of wrong)
      expect((await erase(a.customerId, PHONE, others)).status, JSON.stringify(others)).toBe(409);
    expect((await erase(a.customerId, PHONE, [{ id: oldId }])).status).toBe(400);
    expect((await erase(a.customerId, PHONE, [{ id: oldId, same: false }])).status).toBe(400);
    expect(await everything()).toBe(before);
  });

  test('คนละคน: ของ ก หายหมด ส่วนการจอง โน้ต และประวัติของคนใหม่อยู่ครบ', async () => {
    const { a, b, oldId } = await handedOver();
    at('2027-01-10T12:05:00+07:00');
    await put(oldId, { name: NAME, phone: OLD_PHONE, note: 'บีชอบเงียบ' });
    at('2027-01-10T12:06:00+07:00');
    await put(oldId, { name: 'บี มาใหม่', phone: OLD_PHONE, note: 'บีชอบเงียบมาก' });
    at('2027-01-10T12:09:00+07:00');
    const [{ suggested }] = await old(a.customerId);
    expect(suggested).toEqual({ name: 'บี มาใหม่', note: 'บีชอบเงียบมาก' });
    const booking = await ok('GET', `/bookings/${b.id}`);
    expect(
      (await erase(a.customerId, PHONE, [{ id: oldId, same: false, ...suggested }])).status,
    ).toBe(200);

    const left = await everything();
    for (const secret of [NAME, 'สมมติ', 'ก แพ้ถั่ว', PHONE]) expect(left).not.toContain(secret);
    expect(await row(oldId)).toMatchObject({
      ...{ name: 'บี มาใหม่', phone: OLD_PHONE, note: 'บีชอบเงียบมาก' },
      bookings: [{ id: b.id, guestName: 'บี มาใหม่', note: 'บีมาค่ำ', erased: false }],
    });
    expect(await ok('GET', `/bookings/${b.id}`)).toEqual(booking);
    const edits = (await ok('GET', '/activity'))
      .filter((l: { action: string }) => l.action === 'edit_customer')
      .map((l: { detail: object }) => l.detail);
    expect(edits).toEqual([
      {
        customerId: oldId,
        name: { from: 'ลบข้อมูลแล้ว', to: 'บี มาใหม่' },
        note: { from: 'บีชอบเงียบ', to: 'บีชอบเงียบมาก' },
      },
      {
        customerId: oldId,
        name: 'ลบข้อมูลแล้ว',
        note: { from: 'ลบข้อมูลแล้ว', to: 'บีชอบเงียบ' },
      },
      { customerId: a.customerId },
    ]);
  });

  test('คนละคน: ใช้ชื่อและโน้ตที่เจ้าของกรอก แม้รายชื่อเดิมยังเป็นของ ก ทั้งหมด', async () => {
    const { a, b, oldId } = await handedOver();
    const keep = { id: oldId, same: false, name: 'คุณบี', note: '' };
    expect((await erase(a.customerId, PHONE, [keep])).status).toBe(200);
    expect(await row(oldId)).toMatchObject({ name: 'คุณบี', note: '', phone: OLD_PHONE });
    expect((await ok('GET', `/bookings/${b.id}`)).guestName).toBe('บี มาใหม่');
    expect(await everything()).not.toMatch(/สมมติ|แพ้ถั่ว/);
  });

  test('ก เคยยืมเบอร์ของคนที่เป็นลูกค้าอยู่ก่อน ชื่อ โน้ต และประวัติของเจ้าของเบอร์ไม่หาย', async () => {
    at('2027-01-10T12:01:00+07:00');
    const b = await book({ ...OTHER, guestName: 'บี เจ้าของเบอร์', phone: OLD_PHONE });
    at('2027-01-10T12:02:00+07:00');
    await put(b.customerId, { name: 'บี เจ้าของเบอร์', phone: OLD_PHONE, note: 'โน้ตของบี' });
    at('2027-01-10T12:03:00+07:00');
    const a = await mustAct(
      await edit(await mine({ phone: OLD_PHONE }), { phone: PHONE }),
      'cancel',
      {
        by: 'guest',
      },
    );
    const [{ id, suggested }] = await old(a.customerId);
    expect(suggested).toEqual({ name: 'บี เจ้าของเบอร์', note: 'โน้ตของบี' });
    const before = await row(b.customerId);
    expect((await erase(a.customerId, PHONE, [{ id, same: false, ...suggested }])).status).toBe(
      200,
    );
    expect(await row(b.customerId)).toEqual(before);
    const [log] = (await ok('GET', '/activity')).filter(
      (l: { action: string }) => l.action === 'edit_customer',
    );
    expect(log.detail).toMatchObject({ name: 'บี เจ้าของเบอร์', note: { to: 'โน้ตของบี' } });
    expect(await everything()).not.toContain(NAME);
  });

  test('ลบ ก แล้วลบคนใหม่ต่อ ข้อความอื่นไม่เพี้ยน แม้เบอร์ในประวัติถูกแทนไปแล้ว', async () => {
    const { a, b, oldId } = await handedOver();
    at('2027-01-10T12:05:00+07:00');
    await put(oldId, { name: 'บี มาใหม่', phone: '0820000002' });
    const [{ suggested }] = await old(a.customerId);
    const keep = [{ id: oldId, same: false, ...suggested }];
    expect((await erase(a.customerId, PHONE, keep)).status).toBe(200);
    expect(await everything()).not.toContain(OLD_PHONE);
    await mustAct(b, 'cancel', { by: 'guest' });
    await spend('ค่าน้ำแข็ง');
    expect((await erase(oldId, '0820000002')).status).toBe(200);
    expect((await ok('GET', '/money?month=2027-01')).expenses[0].note).toBe('ค่าน้ำแข็ง');
  });

  test('คนเดียวกัน: ลบทั้งสองรายชื่อ และติดการจองที่ยังไม่จบของรายชื่อเดิมด้วย', async () => {
    const { a, b, oldId } = await handedOver();
    const same = [{ id: oldId, same: true }];
    const blocked = await erase(a.customerId, PHONE, same);
    expect(blocked).toMatchObject({ status: 409, body: { error: { code: 'not_allowed' } } });
    expect(blocked.body.error.message).toContain(b.id);
    await mustAct(b, 'cancel', { by: 'guest' });
    expect((await erase(a.customerId, PHONE, same)).status).toBe(200);
    const left = await everything();
    for (const secret of [NAME, 'แพ้ถั่ว', PHONE, OLD_PHONE, 'บี มาใหม่', 'บีมาค่ำ'])
      expect(left).not.toContain(secret);
    expect((await admin('GET', `/customers/${oldId}`)).status).toBe(404);
  });

  test('ย้ายเบอร์มาหลายทอด เลือกว่ารายชื่อกลางเป็นคนเดียวกันแล้วจึงถามรายชื่อก่อนหน้า', async () => {
    const night = (day: string) => ({ checkIn: `2027-02-${day}1`, checkOut: `2027-02-${day}2` });
    const first = await mine({ ...night('0'), phone: '0810000001' });
    const second = await edit(first, { phone: '0810000002' });
    await mine({ ...night('1'), phone: '0810000001' });
    const third = await edit(await mine({ ...night('2'), phone: '0810000002' }), {
      phone: '0810000003',
    });
    const ids = async (same: number[] = []) =>
      (await old(third.customerId, same)).map((o: { id: number }) => o.id);
    expect(await ids()).toEqual([second.customerId]);
    expect(await ids([first.customerId])).toEqual([second.customerId]);
    expect(await ids([second.customerId])).toEqual([second.customerId, first.customerId]);
    const answer = [{ id: second.customerId, same: true }];
    expect((await erase(third.customerId, '0810000003', answer)).body.error.code).toBe('stale');
  });

  test.each(['ใหม่', 'เก่า'])('รายชื่อเดิมเปลี่ยนเบอร์ไปแล้ว ประวัติแบบ%sยังหาเจอ', async (kind) => {
    const { a, oldId } = await handedOver();
    at('2027-01-10T12:05:00+07:00');
    await put(oldId, { name: 'บี มาใหม่', phone: '0820000002' });
    if (kind === 'เก่า') {
      await forgetIds();
      await getDb().execute(sql`update activity_log
          set detail = (detail::jsonb - 'fromCustomer')::json where action = 'edit'`);
    }
    at('2027-01-10T12:06:00+07:00');
    // คนที่ได้เบอร์นี้ไปทีหลังไม่เกี่ยวกับ ก
    await book({ checkIn: '2027-02-20', checkOut: '2027-02-21', phone: OLD_PHONE });
    expect((await old(a.customerId)).map((o: { id: number }) => o.id)).toEqual([oldId]);
  });
});

test('ชื่อเต็มและเบอร์ที่พิมพ์ไว้ในเช็กของของคนอื่น ชื่อของ ที่เก็บ วันหยุด และคำใต้รูป หายด้วย', async () => {
  await ok('POST', '/items', {
    ...{ name: `ที่นอนของ ${NAME}`, location: `ห้อง ${NAME}`, quantity: 2, inCheck: true },
  });
  const [bed] = await ok('GET', '/items');
  await ok('PUT', '/holidays', { date: '2027-04-01', name: `งานของ ${NAME}` });
  const { id } = (await upload('/files?kind=site', await slipImage(REF), 'image/png')).body;
  await getDb().execute(sql`insert into site_photos (file_id, caption, position)
    values (${id}, ${`ถ่ายโดย ${NAME}`}, 0)`);
  let other = await book({ ...OTHER, guestName: 'บี คนอื่น', phone: '0899999999' });
  other = await mustAct(other, 'receive_deposit');
  at('2027-02-10T14:00:00+07:00');
  other = await mustAct(other, 'check_in', { payment: { amount: 500, method: 'cash' } });
  at('2027-02-11T11:00:00+07:00');
  other = await mustAct(other, 'check_out');
  const note = `"${NAME}" ยืมไป\\ โทร 081-000 0001`;
  await ok('POST', `/bookings/${other.id}/check`, {
    issues: [{ itemId: bed.id, problem: 'broken', quantity: 1, note }],
  });
  const mineToo = await cancelled({
    guestName: NAME,
    checkIn: '2027-03-01',
    checkOut: '2027-03-02',
  });
  expect((await erase(mineToo.customerId)).status).toBe(200);
  const left = await everything();
  for (const secret of [NAME, '081-000 0001']) expect(left).not.toContain(secret);
  const { check } = await ok('GET', `/bookings/${other.id}`);
  expect(check.issues).toEqual([
    {
      ...{ itemId: bed.id, problem: 'broken', quantity: 1 },
      ...{ name: 'ที่นอนของ ลบข้อมูลแล้ว', note: '"ลบข้อมูลแล้ว" ยืมไป\\ โทร ลบข้อมูลแล้ว' },
    },
  ]);
});

describe('เช็กของหลังลบข้อมูลลูกค้า', () => {
  async function leftStay() {
    await ok('POST', '/items', { name: 'พัดลม', quantity: 9, inCheck: true });
    const [fan] = await ok('GET', '/items');
    let b = await mustAct(await mine(), 'receive_deposit');
    at('2027-01-20T14:00:00+07:00');
    b = await mustAct(b, 'check_in', { payment: { amount: 500, method: 'cash' } });
    at('2027-01-21T11:00:00+07:00');
    b = await mustAct(b, 'check_out');
    const note = `${NAME} ทำตก โทร ${PHONE}`;
    const check = () =>
      admin('POST', `/bookings/${b.id}/check`, {
        issues: [{ itemId: fan.id, problem: 'broken', quantity: 1, note }],
      });
    return { b, check };
  }

  test('ฟอร์มที่เปิดค้างไว้บันทึกไม่ได้ และไม่อยู่ในรายการที่ต้องเช็ก', async () => {
    const { b, check } = await leftStay();
    expect((await ok('GET', '/today')).unchecked).toHaveLength(1);
    expect((await erase(b.customerId)).status).toBe(200);
    expect(await check()).toMatchObject({
      status: 409,
      body: { error: { message: 'รายการนี้ลบข้อมูลลูกค้าไปแล้ว แก้ไม่ได้' } },
    });
    expect((await ok('GET', '/today')).unchecked).toEqual([]);
    expect(await ok('GET', '/repairs')).toEqual([]);
    expect(await everything()).not.toMatch(new RegExp(`${NAME}|${PHONE}`));
  });

  test('กดลบกับบันทึกเช็กของพร้อมกัน ไม่ว่าใครถึงก่อนก็ไม่เหลือชื่อหรือเบอร์', async () => {
    const { b, check } = await leftStay();
    const [erased] = await Promise.all([erase(b.customerId), check(), check(), check()]);
    expect(erased.status).toBe(200);
    expect(await everything()).not.toMatch(new RegExp(`${NAME}|${PHONE}`));
  });
});
