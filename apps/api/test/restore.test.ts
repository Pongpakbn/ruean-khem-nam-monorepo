import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  utimes,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { backup, restore } from '@rkn/db/backup';
import { backupFolder } from '@rkn/db/backup-files';
import { ERASED_LIST, readErasedList } from '@rkn/db/erased-list';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getDb } from '../src/db.ts';
import { syncErasedList } from '../src/erased-list.ts';
import { restoreBackup } from '../src/restore.ts';
import { admin, book, mustAct, unavailable } from './client.ts';

const url = String(process.env.DATABASE_URL);
const NAME = 'สมมติ ทดสอบกู้';
const PHONE = '0810000001';
const at = (time: string) => vi.setSystemTime(new Date(`2027-01-10T${time}:00+07:00`));

let folder: string;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at('12:00');
  folder = await mkdtemp(join(tmpdir(), 'rkn-restore-'));
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(folder, { recursive: true, force: true });
});

async function ok(method: string, path: string, body?: unknown) {
  const res = await admin(method, path, body);
  if (res.status >= 300) throw new Error(JSON.stringify(res));
  return res.body;
}
const mine = (o: object = {}) => book({ guestName: NAME, phone: PHONE, note: 'แพ้ถั่ว', ...o });
const erase = (id: number, phone = PHONE, others: object[] = []) =>
  ok('POST', `/customers/${id}/erase`, { phone, others });
const cancel = (b: { id: string; version: number }) => mustAct(b, 'cancel', { by: 'guest' });
const list = join(backupFolder(), ERASED_LIST);
const readable = async (file: string) => gunzipSync(await readFile(file)).toString();
const everything = async () => readable(await backup(url, 'check', folder));
const row = async (id: number) =>
  (await getDb().execute(sql`select * from customers where id = ${id}`)).rows[0];

test('กู้ไฟล์ที่เก่ากว่าตอนลบ ข้อมูลไม่กลับมา และการจองที่ยังไม่จบในไฟล์ไม่กันวันไว้', async () => {
  const b = await mine();
  await ok('POST', '/expenses', {
    ...{ spentOn: '2027-01-05', category: 'other', amount: 90 },
    note: `ให้ ${NAME} กับน้องแดง`,
  });
  const file = await backup(url, 'rkn', folder);
  expect(await readable(file)).toContain(NAME);
  at('12:01');
  await cancel(b);
  await erase(b.customerId);
  const { rows } = await ok('GET', '/texts?q=แดง');
  for (const { source, id, stamp } of rows) await ok('POST', '/texts/clear', { source, id, stamp });
  const before = await ok('GET', '/money?month=2027-01');

  const notes = await restoreBackup(url, file);
  expect(notes).toContain(`ลบข้อมูลที่เคยลบไปแล้วซ้ำ ${1 + rows.length} รายการ`);
  const left = await everything();
  for (const secret of [NAME, 'สมมติ', PHONE, 'แพ้ถั่ว']) expect(left).not.toContain(secret);
  const after = await ok('GET', `/bookings/${b.id}`);
  expect(after).toMatchObject({ status: 'cancelled', erased: true, total: b.total });
  expect(await unavailable()).toEqual([]);
  expect((await ok('GET', '/money?month=2027-01')).report).toEqual(before.report);
  // กู้ซ้ำจากไฟล์ที่ลบซ้ำไปแล้ว ไม่ต้องลบอีก
  const again = await restoreBackup(url, await backup(url, 'again', folder));
  expect(again).toContain('ลบข้อมูลที่เคยลบไปแล้วซ้ำ 0 รายการ');
});

test('ล้างข้อความไปแล้ว กู้ไฟล์ที่ตอนนั้นยังไม่จบ ยังไม่เสร็จ หรือยังไม่ได้เอาออก ข้อความไม่กลับมา', async () => {
  const b = await mine({ note: 'มากับแดง' });
  await ok('POST', '/repairs', { title: 'ซ่อมของแดง', note: 'แดงทำตก', itemId: null });
  await ok('POST', '/items', { name: 'พัดลม', quantity: 1, note: 'แดงให้มา' });
  const file = await backup(url, 'rkn', folder);
  at('12:01');
  await mustAct(b, 'cancel', { by: 'guest', reason: 'แดงป่วย' });
  const [repair] = await ok('GET', '/repairs');
  await ok('POST', `/repairs/${repair.id}/done`, { cost: null });
  const [fan] = await ok('GET', '/items');
  await ok('DELETE', `/items/${fan.id}`);
  const { rows } = await ok('GET', '/texts?q=แดง');
  for (const { source, id, stamp } of rows) await ok('POST', '/texts/clear', { source, id, stamp });
  const late = rows.filter((r: { action: string | null }) => r.action === 'cancel').length;
  expect(late).toBe(1);

  const notes = await restoreBackup(url, file);
  expect(await everything()).not.toContain('แดง');
  // ประวัติการยกเลิกเกิดหลังสำรอง ในไฟล์จึงไม่มีให้ล้าง
  expect(notes).toContain(`ลบข้อมูลที่เคยลบไปแล้วซ้ำ ${rows.length - late} รายการ`);
  expect(notes.join()).toContain(`อีก ${late} รายการไม่พบในไฟล์นี้`);
  expect(await ok('GET', `/bookings/${b.id}`)).toMatchObject({ status: b.status, guestName: NAME });
  expect((await ok('GET', '/repairs'))[0]).toMatchObject({ doneOn: null });
  expect(await ok('GET', '/items')).toHaveLength(1);
});

test('ล้างเหตุผลปิดวันไปแล้ว กู้ไฟล์เก่า เหตุผลเดิมไม่กลับมา แม้ตอนสำรองวันนั้นยังมาไม่ถึง', async () => {
  await ok('POST', '/closures', { from: '2027-01-10', to: '2027-01-11', reason: 'แดงมาพัก' });
  const file = await backup(url, 'rkn', folder);
  vi.setSystemTime(new Date('2027-01-20T12:00:00+07:00'));
  const { rows } = await ok('GET', '/texts?q=แดง');
  expect(rows).toHaveLength(3);
  for (const { source, id, stamp } of rows) await ok('POST', '/texts/clear', { source, id, stamp });
  expect(await readErasedList(backupFolder())).toHaveLength(3);
  await restoreBackup(url, file);
  expect(await everything()).not.toContain('แดง');
  expect(await unavailable()).toEqual(['2027-01-10', '2027-01-11']);
});

test('รายการที่จดไว้ไม่มีชื่อ เบอร์ หรือข้อความ และเปิดได้เฉพาะเจ้าของเครื่อง', async () => {
  const b = await cancel(await mine());
  await erase(b.customerId);
  const text = await readFile(list, 'utf8');
  expect(text).toContain(b.id);
  expect(text).not.toMatch(/สมมติ|0810000001|แพ้ถั่ว|example\.com|ลบข้อมูลแล้ว/);
  expect(await readErasedList(backupFolder())).toHaveLength(1);
});

test('กู้แล้วเลขลูกค้าเดิมเป็นของคนใหม่ คนใหม่ไม่ถูกลบ', async () => {
  const file = await backup(url, 'rkn', folder);
  const b = await cancel(await mine());
  await erase(b.customerId);
  await restoreBackup(url, file);
  at('12:05');
  const fresh = await book({ guestName: 'คนใหม่ ใช้เลขเดิม', phone: '0820000001' });
  expect(fresh.customerId).toBe(b.customerId);
  // ทั้งตอนเปิดระบบ และตอนกู้ไฟล์ที่มีคนใหม่อยู่โดยประวัติการลบซ้ำหายไป
  await getDb().execute(sql`delete from activity_log where action = 'erase_customer'`);
  const later = await backup(url, 'later', folder);
  await syncErasedList(getDb(), Date.now());
  expect(await row(fresh.customerId)).toMatchObject({ name: 'คนใหม่ ใช้เลขเดิม', erased_at: null });
  await restoreBackup(url, later);
  expect(await row(fresh.customerId)).toMatchObject({ name: 'คนใหม่ ใช้เลขเดิม', erased_at: null });
  expect((await ok('GET', `/bookings/${fresh.id}`)).guestName).toBe('คนใหม่ ใช้เลขเดิม');
});

describe('เบอร์เดิมมีคนอื่นใช้ต่อ', () => {
  const OLD = '0810000009';
  /** สำรองไว้ทุกช่วง: ก่อนย้ายเบอร์ หลังย้าย หลังคนใหม่มาจอง */
  async function story() {
    let a = await mine({ phone: OLD });
    const oldId = a.customerId;
    const beforeMove = await backup(url, 'one', folder);
    at('12:01');
    a = await ok('PATCH', `/bookings/${a.id}`, { version: a.version, phone: PHONE });
    const afterMove = await backup(url, 'two', folder);
    at('12:02');
    const b = await book({
      ...{ checkIn: '2027-02-01', checkOut: '2027-02-02' },
      ...{ guestName: 'บี มาใหม่', phone: OLD, note: 'บีมาค่ำ' },
    });
    const withB = await backup(url, 'three', folder);
    at('12:03');
    await cancel(a);
    return { a, b, oldId, files: { beforeMove, afterMove, withB } };
  }

  test.each(['beforeMove', 'afterMove', 'withB'] as const)(
    'เลือกว่าคนละคน กู้ไฟล์ %s แล้ว ก หาย แต่คนใหม่ที่มีในไฟล์อยู่ครบ',
    async (when) => {
      const { a, b, oldId, files } = await story();
      const keep = { id: oldId, same: false, name: 'บี มาใหม่', note: '' };
      await erase(a.customerId, PHONE, [keep]);
      await restoreBackup(url, files[when]);
      const left = await everything();
      for (const secret of [NAME, 'สมมติ', 'แพ้ถั่ว', PHONE]) expect(left).not.toContain(secret);
      expect((await ok('GET', `/bookings/${a.id}`)).erased).toBe(true);
      if (when !== 'withB') return expect(left).not.toContain(OLD);
      expect(await ok('GET', `/customers/${oldId}`)).toMatchObject({
        ...{ name: 'บี มาใหม่', phone: OLD },
        bookings: [{ id: b.id, guestName: 'บี มาใหม่', note: 'บีมาค่ำ', erased: false }],
      });
      expect(await unavailable()).toEqual(['2027-02-01']);
    },
  );

  test('การจองของ ก ยังปนอยู่กับคนใหม่ในรายชื่อเดียวกัน แยกเอาเฉพาะของ ก ออก', async () => {
    const a = await mine({ phone: OLD });
    at('12:01');
    const b = await book({
      ...{ checkIn: '2027-02-01', checkOut: '2027-02-02' },
      ...{ guestName: 'บี มาใหม่', phone: OLD, note: 'บีมาค่ำ' },
    });
    const mixed = await backup(url, 'mixed', folder);
    at('12:02');
    const moved = await ok('PATCH', `/bookings/${a.id}`, { version: a.version, phone: PHONE });
    await cancel(moved);
    const keep = { id: a.customerId, same: false, name: 'บี มาใหม่', note: '' };
    await erase(moved.customerId, PHONE, [keep]);
    await restoreBackup(url, mixed);
    expect(await everything()).not.toMatch(/สมมติ|แพ้ถั่ว/);
    expect(await ok('GET', `/customers/${b.customerId}`)).toMatchObject({
      ...{ name: 'บี มาใหม่', phone: OLD },
      bookings: [{ id: b.id, note: 'บีมาค่ำ' }],
    });
    expect(await ok('GET', `/bookings/${a.id}`)).toMatchObject({ erased: true, phone: '' });
  });

  test('เลือกว่าคนเดียวกัน กู้แล้วหายทั้งสองรายชื่อ', async () => {
    const { a, b, oldId, files } = await story();
    await cancel(b);
    await erase(a.customerId, PHONE, [{ id: oldId, same: true }]);
    await restoreBackup(url, files.withB);
    const left = await everything();
    for (const secret of [NAME, 'บี มาใหม่', OLD, PHONE, 'บีมาค่ำ']) expect(left).not.toContain(secret);
    expect(await unavailable()).toEqual([]);
  });
});

describe('ในไฟล์มีการจองของคนอื่นอยู่ในรายชื่อที่ลบ', () => {
  const C_PHONE = '0830000003';
  const FEB = { checkIn: '2027-02-01', checkOut: '2027-02-03' };
  /** ลงการจองของซีด้วยเบอร์ของเอโดยพิมพ์ผิด สำรอง แล้วแก้เบอร์ซีและลบเอ */
  async function typo(finish?: (c: { id: string; version: number }) => Promise<unknown>) {
    const a = await mine();
    const c = await book({ ...FEB, guestName: 'ซี พิมพ์ผิด', phone: PHONE, note: 'ซีมาดึก' });
    if (finish) await finish(c);
    const file = await backup(url, 'typo', folder);
    at('12:01');
    if (!finish) await ok('PATCH', `/bookings/${c.id}`, { version: c.version, phone: C_PHONE });
    await cancel(a);
    return { a, c, file };
  }
  const problems = async () => (await ok('GET', '/today')).problems;

  test('ของซีอยู่ครบและยังกันวันไว้ ของเอหาย และเตือนให้ตรวจเบอร์จนกว่าจะแก้', async () => {
    const { a, c, file } = await typo();
    await erase(a.customerId);
    const notes = await restoreBackup(url, file);
    expect(notes.join()).toContain(`ต้องตรวจเบอร์ของการจอง ${c.id}`);
    const kept = await ok('GET', `/bookings/${c.id}`);
    expect(kept).toMatchObject({
      ...{ guestName: 'ซี พิมพ์ผิด', note: 'ซีมาดึก', status: c.status, erased: false },
      ...{ phone: '', ...FEB },
    });
    expect(kept.customerId).not.toBe(a.customerId);
    expect(await unavailable()).toEqual(['2027-02-01', '2027-02-02']);
    const left = await everything();
    for (const secret of [NAME, 'สมมติ', PHONE, 'แพ้ถั่ว']) expect(left).not.toContain(secret);

    expect(await problems()).toMatchObject([{ key: 'phone' }]);
    // งานทุกชั่วโมงต้องไม่ทำให้คำเตือนหายไปเอง
    await (await syncErasedList(getDb(), Date.now())).sent;
    expect((await problems())[0].message).toContain(c.id);
    await ok('PATCH', `/bookings/${c.id}`, { version: kept.version, phone: C_PHONE });
    expect(await problems()).toEqual([]);
  });

  test('ฐานข้อมูลถูกกู้ด้วยวิธีอื่น ลบซ้ำตอนเปิดระบบแล้วเตือนบนแดชบอร์ดเหมือนกัน', async () => {
    const { a, c, file } = await typo();
    await erase(a.customerId);
    await restore(url, file);
    await (await syncErasedList(getDb(), Date.now())).sent;
    expect(await ok('GET', `/bookings/${a.id}`)).toMatchObject({ erased: true });
    expect(await ok('GET', `/bookings/${c.id}`)).toMatchObject({ status: c.status, erased: false });
    expect((await problems())[0].message).toContain(c.id);
  });

  test('ที่จริงเป็นของคนที่ลบ ใส่เบอร์ในหน้าลูกค้าแล้วลบได้', async () => {
    const { a, c, file } = await typo(cancel);
    // การจองนี้ไม่อยู่ในรายการที่จดไว้ เหมือนลงไว้หลังแยกไปใช้ฐานข้อมูลอีกชุด
    await erase(a.customerId);
    const saved = JSON.parse(await readFile(list, 'utf8'));
    const { detail } = saved.entries[0];
    detail.bookings = detail.bookings.filter((b: { id: string }) => b.id !== c.id);
    await writeFile(list, JSON.stringify(saved));
    await getDb().execute(sql`delete from activity_log where action = 'erase_customer'`);

    expect((await restoreBackup(url, file)).join()).toContain(c.id);
    const { customerId } = await ok('GET', `/bookings/${c.id}`);
    const customer = { name: 'ซี พิมพ์ผิด', note: '', heardFrom: null };
    await ok('PUT', `/customers/${customerId}`, { ...customer, phone: PHONE });
    expect(await problems()).toEqual([]);
    await erase(customerId);
    expect(await everything()).not.toMatch(/ซี พิมพ์ผิด|ซีมาดึก|0810000001/);
  });

  test('ใส่เบอร์ที่มีลูกค้าใช้อยู่แล้ว การจองย้ายไปอยู่กับลูกค้าคนนั้น', async () => {
    const c0 = await book({
      ...{ checkIn: '2027-03-01', checkOut: '2027-03-02' },
      ...{ guestName: 'ซี ตัวจริง', phone: C_PHONE },
    });
    const { a, c, file } = await typo();
    await erase(a.customerId);
    await restoreBackup(url, file);
    const { customerId } = await ok('GET', `/bookings/${c.id}`);
    const typed = { name: 'ซี พิมพ์ผิด', phone: C_PHONE, note: '', heardFrom: null };
    const merged = await ok('PUT', `/customers/${customerId}`, typed);
    expect(merged).toMatchObject({ id: c0.customerId, name: 'ซี ตัวจริง' });
    expect(merged.bookings.map((b: { id: string }) => b.id).sort()).toEqual([c.id, c0.id].sort());
    expect(await problems()).toEqual([]);
  });
});

describe('ใส่เบอร์ให้รายชื่อที่ยังไม่รู้เบอร์', () => {
  const OWNER = '0830000003';
  const form = { name: 'ซี พิมพ์ผิด', phone: OWNER, note: '', heardFrom: null };
  /** การจองที่แยกออกมาตอนลบซ้ำ ช่องเบอร์เป็นคำแทน */
  async function unknown(o: object = {}) {
    const c = await book({ guestName: 'ซี พิมพ์ผิด', phone: '0840000004', ...o });
    await getDb().execute(sql`update customers
      set phone = 'unknown-1234567890' where id = ${c.customerId}`);
    return c;
  }
  const FEB = { checkIn: '2027-02-01', checkOut: '2027-02-02' };

  test('พร้อมกับที่อีกคนลบเจ้าของเบอร์ การจองต้องไม่ไปอยู่กับรายชื่อที่ลบแล้ว', async () => {
    for (let i = 0; i < 10; i++) {
      const day = String(i + 10);
      const owner = await cancel(await book({ guestName: 'เจ้าของ เบอร์', phone: OWNER, ...FEB }));
      const c = await unknown({ checkIn: `2027-03-${day}`, checkOut: `2027-03-${i + 11}` });
      const [erased, saved] = await Promise.all([
        admin('POST', `/customers/${owner.customerId}/erase`, { phone: OWNER, others: [] }),
        admin('PUT', `/customers/${c.customerId}`, form),
      ]);
      const after = await ok('GET', `/bookings/${c.id}`);
      expect(after, `รอบ ${i}`).toMatchObject({ erased: false, guestName: 'ซี พิมพ์ผิด' });
      if (saved.status !== 200) {
        expect(saved).toMatchObject({ status: 409, body: { error: { code: 'stale' } } });
        expect(after).toMatchObject({ phone: '', customerId: c.customerId });
      }
      // ย้ายไปก่อน การจองที่ยังไม่จบทำให้ลบเจ้าของเบอร์ไม่ได้
      if (erased.status !== 200) expect(after.customerId).toBe(owner.customerId);
      await getDb().execute(sql`truncate activity_log, nights, bookings, customers cascade`);
    }
  });

  test('เจ้าของเบอร์เปลี่ยนเบอร์ไปพร้อมกัน การจองต้องไม่ไปอยู่กับคนที่ไม่ได้ใช้เบอร์นั้นแล้ว', async () => {
    for (let i = 0; i < 10; i++) {
      const owner = await book({ guestName: 'เจ้าของ เบอร์', phone: OWNER, ...FEB });
      const c = await unknown();
      const [, saved] = await Promise.all([
        ok('PUT', `/customers/${owner.customerId}`, { ...form, phone: '0850000005' }),
        admin('PUT', `/customers/${c.customerId}`, form),
      ]);
      // ย้ายก่อนแล้วเจ้าของค่อยเปลี่ยนเบอร์ การจองตามเจ้าของไปได้ แต่ถ้าเปลี่ยนก่อนต้องไม่ย้าย
      const { rows } = await getDb().execute(sql`select action from activity_log
        where action in ('edit', 'edit_customer') order by id`);
      const movedLate = rows[0]?.action === 'edit_customer' && rows[1]?.action === 'edit';
      expect(movedLate, `รอบ ${i}`).toBe(false);
      expect([200, 409]).toContain(saved.status);
      await getDb().execute(sql`truncate activity_log, nights, bookings, customers cascade`);
    }
  });

  test('สองคนใส่คนละเบอร์พร้อมกัน สำเร็จคนเดียว อีกคนรู้ว่าข้อมูลเพิ่งเปลี่ยน', async () => {
    for (const other of ['0850000005', '0860000006']) {
      const owner = await book({ guestName: 'เจ้าของ เบอร์', phone: OWNER, ...FEB });
      if (other === '0850000005')
        await book({ phone: other, checkIn: '2027-02-05', checkOut: '2027-02-06' });
      const c = await unknown();
      const results = await Promise.all(
        [OWNER, other].map((phone) =>
          admin('PUT', `/customers/${c.customerId}`, { ...form, phone }),
        ),
      );
      expect(results.map((r) => r.status).sort(), other).toEqual([200, 409]);
      const won = results[0]?.status === 200 ? OWNER : other;
      expect((await ok('GET', `/bookings/${c.id}`)).phone).toBe(won);
      expect((await ok('GET', `/customers/${owner.customerId}`)).phone).toBe(OWNER);
      await getDb().execute(sql`truncate activity_log, nights, bookings, customers cascade`);
    }
  });

  test('ค้นด้วยตัวเลข ไม่เจอรายชื่อที่ยังไม่รู้เบอร์ แต่ค้นชื่อเจอ', async () => {
    const c = await unknown();
    const other = await book({ guestName: 'เจ้าของ เบอร์', phone: '0831234567', ...FEB });
    const found = async (path: string, q: string) =>
      (await ok('GET', `${path}${encodeURIComponent(q)}`)).map((r: { id: unknown }) => r.id);
    expect(await found('/customers?q=', '234567')).toEqual([other.customerId]);
    expect(await found('/bookings?when=upcoming&q=', '234567')).toEqual([other.id]);
    expect(await found('/customers?q=', 'พิมพ์ผิด')).toEqual([c.customerId]);
    expect(await found('/bookings?when=upcoming&q=', 'พิมพ์ผิด')).toEqual([c.id]);
  });
});

describe('รายการหาย เสีย หรือลบซ้ำไม่สำเร็จ ต้องไม่ผ่านไปเงียบ ๆ', () => {
  async function erasedOnce() {
    const b = await cancel(await mine());
    const file = await backup(url, 'rkn', folder);
    at('12:01');
    await erase(b.customerId);
    return { b, file };
  }
  /** เครื่องใหม่ ยังไม่มีประวัติการลบในฐานข้อมูล */
  const forget = () =>
    getDb().execute(sql`delete from activity_log where action = 'erase_customer'`);

  test('ไม่มีรายการเลย ไม่กู้จนกว่าจะสั่งยืนยัน', async () => {
    const { b, file } = await erasedOnce();
    await rm(list);
    await forget();
    const before = await everything();
    await expect(restoreBackup(url, file)).rejects.toThrow('ไม่พบรายการลบข้อมูลลูกค้า');
    expect(await everything()).toBe(before);
    const notes = await restoreBackup(url, file, true);
    expect(notes.join()).toContain('กู้โดยไม่มีรายการลบที่ครบ');
    expect((await ok('GET', `/bookings/${b.id}`)).guestName).toBe(NAME);
  });

  test('ไฟล์หายแต่เครื่องเดิมยังอยู่ ใช้ที่จดไว้ในฐานข้อมูล บอกคนที่กู้ และสร้างไฟล์ใหม่', async () => {
    const { b, file } = await erasedOnce();
    await rm(list);
    expect((await restoreBackup(url, file)).join()).toContain(`ไม่พบไฟล์ ${ERASED_LIST}`);
    expect((await ok('GET', `/bookings/${b.id}`)).erased).toBe(true);
    expect(await readErasedList(backupFolder())).toHaveLength(1);
  });

  test('ไฟล์เสีย ไม่กู้ และไม่ทับไฟล์ที่เสีย', async () => {
    const { file } = await erasedOnce();
    const whole = await readFile(list, 'utf8');
    for (const bad of ['', whole.slice(0, -9), '{"version":2,"entries":[]}', '[]']) {
      await writeFile(list, bad);
      await expect(restoreBackup(url, file), bad).rejects.toThrow('อ่านไม่ได้');
      expect(await readFile(list, 'utf8')).toBe(bad);
    }
    const notes = await restoreBackup(url, file, true);
    expect(notes.join()).toContain('ไฟล์รายการที่เสียย้ายไปที่');
    expect(await readErasedList(backupFolder())).toHaveLength(1);
    expect((await readdir(backupFolder())).some((f) => f.includes('.damaged-'))).toBe(true);
  });

  test('ไฟล์สำรองมีการลบที่รายการไม่มี แปลว่าเอารายการผิดชุดมา', async () => {
    await erasedOnce();
    const file = await backup(url, 'after', folder);
    await writeFile(list, '{"version":1,"entries":[]}');
    await forget();
    await expect(restoreBackup(url, file)).rejects.toThrow('ไม่ครบ');
  });

  test('ลบซ้ำไม่สำเร็จ ถือว่ากู้ไม่สำเร็จ ข้อมูลเดิมยังอยู่', async () => {
    const b = await mine();
    const file = await backup(url, 'rkn', folder);
    at('12:01');
    await cancel(b);
    await erase(b.customerId);
    await forget();
    const saved = JSON.parse(await readFile(list, 'utf8'));
    // เวลาที่เกินกว่าปฏิทินจะรับได้ อ่านไฟล์ผ่าน แต่พังตอนคืนวันของการจองที่ยังไม่จบ
    saved.entries[0].at = Number.MAX_SAFE_INTEGER;
    saved.entries[0].detail.bookings[0].status = 'checked_out';
    await writeFile(list, JSON.stringify(saved));
    const before = await everything();
    await expect(restoreBackup(url, file)).rejects.toThrow('กู้ไม่สำเร็จ ข้อมูลเดิมยังอยู่ครบ');
    expect(await everything()).toBe(before);
  });

  test('จดลงไฟล์ไม่ได้ บอกคนที่กดลบและขึ้นเตือนบนแดชบอร์ด แก้แล้วเตือนหาย', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await mkdir(backupFolder(), { recursive: true });
    await writeFile(list, 'เสีย');
    const b = await cancel(await mine());
    expect(await erase(b.customerId)).toEqual({ ok: true, listed: false });
    const problems = async () => (await ok('GET', '/today')).problems;
    expect(await problems()).toMatchObject([{ key: 'erase' }]);
    await syncErasedList(getDb(), Date.now());
    expect(await problems()).toHaveLength(1);
    await rm(list);
    await (await syncErasedList(getDb(), Date.now())).sent;
    expect(await problems()).toEqual([]);
    expect(await readErasedList(backupFolder())).toHaveLength(1);
  });

  test('ฐานข้อมูลถูกกู้ด้วยวิธีอื่น เปิดระบบแล้วลบซ้ำให้เอง', async () => {
    const { b } = await erasedOnce();
    // ทำให้เหมือนก่อนลบ
    await forget();
    await getDb().execute(sql`update customers
      set name = ${NAME}, phone = ${PHONE}, erased_at = null where id = ${b.customerId}`);
    await syncErasedList(getDb(), Date.now());
    expect(await everything()).not.toContain(NAME);
  });
});

describe('กู้ขณะที่ API ยังเปิดอยู่', () => {
  /** ฐานข้อมูลที่กำลังเตรียมเกิดขึ้นแล้ว แปลว่าอ่านรายการลบไปแล้วและยังไม่สลับ */
  const preparing = () =>
    vi.waitFor(
      async () => {
        const { rowCount } = await getDb().execute(
          sql`select 1 from pg_database where datname = current_database() || '_restore'`,
        );
        expect(rowCount).toBe(1);
      },
      { timeout: 10_000, interval: 5 },
    );

  test('มีคนลบลูกค้าหรือล้างข้อความกลางทาง ถ้าระบบบอกว่าสำเร็จ ข้อมูลต้องไม่กลับมา', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const b = await cancel(await mine());
    await ok('POST', '/expenses', {
      ...{ spentOn: '2027-01-05', category: 'other', amount: 90, note: 'ให้น้องแดง' },
    });
    const { rows } = await ok('GET', '/texts?q=แดง');
    const { source, id, stamp } = rows[0];
    const file = await backup(url, 'rkn', folder);
    await mkdir(backupFolder(), { recursive: true });
    await writeFile(list, '{"version":1,"entries":[]}');

    const restoring = restoreBackup(url, file);
    await preparing();
    const [erased, cleared] = await Promise.all([
      admin('POST', `/customers/${b.customerId}/erase`, { phone: PHONE, others: [] }),
      admin('POST', '/texts/clear', { source, id, stamp }),
    ]);
    await restoring;
    expect((await ok('GET', `/bookings/${b.id}`)).erased).toBe(erased.status === 200);
    expect((await ok('GET', '/texts?q=แดง')).rows).toHaveLength(cleared.status === 200 ? 0 : 1);
    // กู้เสร็จแล้วลบได้ตามปกติ
    if (erased.status !== 200) await erase(b.customerId);
    expect(await everything()).not.toContain(NAME);
  });
});

/** rclone จำลอง ปลายทางเป็นโฟลเดอร์ในเครื่อง ชื่อ away: */
async function fakeRclone() {
  const away = join(folder, 'away');
  const bin = join(folder, 'bin');
  await mkdir(bin);
  await writeFile(
    join(bin, 'rclone'),
    `#!/bin/sh
away='${away}'
path() { case "$1" in away:*) echo "$away/\${1#away:}";; *) echo "$1";; esac; }
case "$1" in
  lsf) [ -d "$away" ] || exit 3; ls "$away";;
  copyto) mkdir -p "$away"; cp "$(path "$2")" "$(path "$3")";;
  *) exit 1;;
esac
`,
  );
  await chmod(join(bin, 'rclone'), 0o755);
  vi.stubEnv('PATH', `${bin}${delimiter}${process.env.PATH}`);
  vi.stubEnv('BACKUP_REMOTE', 'away:');
  return away;
}

describe.skipIf(process.platform === 'win32')('สำเนานอกบ้าน', () => {
  test('ลบแล้วส่งรายการออกไป เครื่องใหม่กู้จากไฟล์กับรายการนั้นได้', async () => {
    const away = await fakeRclone();
    const b = await cancel(await mine());
    const file = await backup(url, 'daily', folder);
    at('12:01');
    await erase(b.customerId);
    await (await syncErasedList(getDb(), Date.now())).sent;
    await vi.waitFor(async () => expect(await readErasedList(away)).toHaveLength(1));

    // เครื่องใหม่: ฐานข้อมูลว่าง ไม่มีโฟลเดอร์สำรองเดิม มีแค่ไฟล์ที่ดึงกลับมา
    vi.stubEnv('BACKUP_REMOTE', '');
    await rm(backupFolder(), { recursive: true });
    await getDb().execute(sql`truncate activity_log, nights, bookings, customers cascade`);
    await writeFile(join(folder, ERASED_LIST), await readFile(join(away, ERASED_LIST)));
    await restoreBackup(url, file);
    expect((await ok('GET', `/bookings/${b.id}`)).erased).toBe(true);
    expect(await readErasedList(backupFolder())).toHaveLength(1);
  });

  test('ของนอกบ้านมีรายการที่เครื่องนี้ไม่มี ต้องรวมกัน ไม่ใช่ส่งทับ', async () => {
    const away = await fakeRclone();
    const first = await cancel(await mine());
    await erase(first.customerId);
    await vi.waitFor(async () => expect(await readErasedList(away)).toHaveLength(1));
    await rm(backupFolder(), { recursive: true });
    await getDb().execute(sql`truncate activity_log, nights, bookings, customers cascade`);

    const second = await cancel(await mine());
    await erase(second.customerId);
    await vi.waitFor(async () => expect(await readErasedList(away)).toHaveLength(2));
    await vi.waitFor(async () => expect(await readErasedList(backupFolder())).toHaveLength(2));
  });

  test('รายการในเครื่องเก่ากว่าของนอกบ้าน ดึงมารวมก่อนกู้ และบอกวันที่ของรายการล่าสุด', async () => {
    const away = await fakeRclone();
    const first = await cancel(await mine());
    await erase(first.customerId);
    const old = await readFile(list);
    at('12:01');
    const second = await cancel(await mine());
    const file = await backup(url, 'rkn', folder);
    at('12:02');
    await erase(second.customerId);
    await vi.waitFor(async () => expect(await readErasedList(away)).toHaveLength(2));
    // เครื่องใหม่ที่เอารายการเก่ามา
    await getDb().execute(sql`truncate activity_log, nights, bookings, customers cascade`);
    await writeFile(list, old);
    const notes = await restoreBackup(url, file);
    expect(await everything()).not.toContain(NAME);
    expect(notes.join()).toMatch(/รายการลบล่าสุดที่มีคือ 10 ม\.ค\. 2570 12:02/);
    expect(await readErasedList(backupFolder())).toHaveLength(2);
  });

  test('ดึงของนอกบ้านไม่ได้ กู้ต่อแต่เตือนชัดว่ารายการอาจไม่ครบ', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const b = await cancel(await mine());
    const file = await backup(url, 'rkn', folder);
    await erase(b.customerId);
    vi.stubEnv('BACKUP_REMOTE', 'away:');
    vi.stubEnv('PATH', '');
    const notes = await restoreBackup(url, file);
    expect(notes.join()).toMatch(/เตือน.*ดึงรายการลบจากนอกบ้านไม่ได้/);
    expect((await ok('GET', `/bookings/${b.id}`)).erased).toBe(true);
  });

  test('ไฟดับระหว่างส่ง ไฟล์ในเครื่องครบแล้วแต่ของนอกบ้านยังไม่มี รอบถัดไปต้องส่งให้', async () => {
    const b = await cancel(await mine());
    await erase(b.customerId);
    expect(await readErasedList(backupFolder())).toHaveLength(1);
    const away = await fakeRclone();
    await (await syncErasedList(getDb(), Date.now())).sent;
    expect(await readErasedList(away)).toHaveLength(1);
    // ครบแล้วไม่ส่งทับทุกชั่วโมง
    await rm(list);
    await getDb().execute(sql`truncate activity_log, nights, bookings, customers cascade`);
    await utimes(join(away, ERASED_LIST), 1, 1);
    await (await syncErasedList(getDb(), Date.now())).sent;
    expect((await stat(join(away, ERASED_LIST))).mtimeMs).toBe(1000);
  });

  test.each([false, true])(
    'กู้ตอนดึงของนอกบ้านไม่ได้ (ในเครื่องไม่มีรายการเลย: %s) ต่อได้แล้วลบซ้ำให้เอง',
    async (empty) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const path = process.env.PATH;
      const away = await fakeRclone();
      const first = await cancel(await mine({ guestName: 'คนแรก ลบก่อน', phone: '0810000002' }));
      const second = await cancel(await mine());
      const file = await backup(url, 'rkn', folder);
      await erase(first.customerId, '0810000002');
      const old = await readFile(list);
      at('12:01');
      await erase(second.customerId);
      await vi.waitFor(async () => expect(await readErasedList(away)).toHaveLength(2));
      // เครื่องใหม่ที่มีแค่รายการเก่าหรือไม่มีเลย
      await getDb().execute(sql`truncate activity_log, nights, bookings, customers cascade`);
      if (empty) await rm(list);
      else await writeFile(list, old);
      const working = process.env.PATH;
      vi.stubEnv('PATH', '');
      await restoreBackup(url, file, empty);
      expect(await everything()).toContain(NAME);
      vi.stubEnv('PATH', working ?? path);
      await (await syncErasedList(getDb(), Date.now())).sent;
      expect(await everything()).not.toContain(NAME);
      expect(await readErasedList(backupFolder())).toHaveLength(2);
    },
  );

  test('ส่งไม่ได้ขึ้นเตือน และลองใหม่จนสำเร็จ', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const path = process.env.PATH;
    vi.stubEnv('BACKUP_REMOTE', 'away:');
    vi.stubEnv('PATH', '');
    const b = await cancel(await mine());
    expect(await erase(b.customerId)).toEqual({ ok: true, listed: true });
    const problems = async () => (await ok('GET', '/today')).problems;
    await vi.waitFor(async () => expect(await problems()).toMatchObject([{ key: 'erase' }]));
    vi.stubEnv('PATH', path);
    const away = await fakeRclone();
    await (await syncErasedList(getDb(), Date.now())).sent;
    expect(await problems()).toEqual([]);
    expect(await readErasedList(away)).toHaveLength(1);
  });
});
