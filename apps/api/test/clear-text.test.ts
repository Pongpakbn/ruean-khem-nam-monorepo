import { sql } from 'drizzle-orm';
import { expect, test } from 'vitest';
import { adminApi } from '../src/admin.ts';
import { getDb } from '../src/db.ts';
import { admin, book, mustAct } from './client.ts';

type Row = { source: string; id: string; stamp: string; text: string; action: string | null };

async function ok(method: string, path: string, body?: unknown) {
  const res = await admin(method, path, body);
  if (res.status >= 300) throw new Error(JSON.stringify(res));
  return res.body;
}
const list = async (q = ''): Promise<Row[]> =>
  (await ok('GET', `/texts?q=${encodeURIComponent(q)}`)).rows;
const target = ({ source, id, stamp }: Row) => ({ source, id, stamp });
const clear = (row: Row) => admin('POST', '/texts/clear', target(row));
const only = <T>(rows: T[]): T => {
  expect(rows).toHaveLength(1);
  return rows[0] as T;
};
const spend = (note: string) =>
  ok('POST', '/expenses', { spentOn: '2027-01-05', category: 'other', amount: 90, note });

/** ข้อมูลทุกแถวของตาราง ไว้ดูว่าอะไรเปลี่ยนบ้าง */
const dump = async (table: string) =>
  (
    await getDb().execute(sql`select t::text as row from ${sql.identifier(table)} t order by 1`)
  ).rows
    .map((r) => r.row)
    .join('\n');

test('ล้างประวัติรายจ่ายทีละรายการ ยอดเงิน ชนิด และเวลาอยู่ครบ รายการอื่นไม่เปลี่ยน', async () => {
  await spend('ให้น้องแดง');
  await spend('ค่าน้ำแข็ง');
  const row = only(await list('แดง'));
  const find = async () =>
    (await ok('GET', '/activity')).find((a: { id: number }) => String(a.id) === row.id);
  const before = await find();
  expect((await clear(row)).status).toBe(200);
  expect(await find()).toEqual({
    ...before,
    detail: { category: 'other', amount: 90, reason: 'ล้างข้อความแล้ว' },
  });
  expect(await list('แดง')).toEqual([]);
  expect((await list()).map((r) => r.text)).toEqual(['ค่าน้ำแข็ง']);
  const [log] = await ok('GET', '/activity');
  expect(log).toMatchObject({ actor: 'a@example.com', action: 'clear_text', detail: target(row) });
  expect(await dump('activity_log')).not.toContain('แดง');
  // รายจ่ายจริงมีหน้าจอให้แก้อยู่แล้ว ไม่ถูกล้างตาม
  expect(await dump('expenses')).toContain('ให้น้องแดง');
});

test('โน้ตสภาพน้ำแสดงครั้งเดียว ล้างแล้วหายทั้งจากสภาพน้ำและประวัติ', async () => {
  await ok('POST', '/water', { level: 'murky', note: 'พี่แดงบอกว่าขุ่น' });
  const row = only(await list('แดง'));
  expect(row.source).toBe('water');
  expect((await clear(row)).status).toBe(200);
  expect(`${await dump('water_reports')}${await dump('activity_log')}`).not.toContain('แดง');
  expect((await ok('GET', '/today')).water).toMatchObject({ level: 'murky', note: '' });
});

test('ล้างโน้ตของการจองที่จบแล้ว งานซ่อมที่เสร็จ และของที่เอาออก แต่ที่ยังแก้ได้ไม่ขึ้น', async () => {
  const done = await mustAct(await book({ note: 'มากับแดง' }), 'cancel', {
    by: 'guest',
    reason: 'แดงป่วย',
  });
  await book({ note: 'แดงยังไม่มา', checkIn: '2027-02-01', checkOut: '2027-02-02' });
  await ok('POST', '/items', { name: 'พัดลม', quantity: 1, note: 'แดงให้มา' });
  const [fan] = await ok('GET', '/items');
  await ok('POST', '/repairs', { title: 'ซ่อมของแดง', note: 'แดงทำตก', itemId: null });
  expect((await list('แดง')).map((r) => r.source).sort()).toEqual([
    ...['activity', 'activity', 'booking'],
  ]);
  const [repair] = await ok('GET', '/repairs');
  await ok('POST', `/repairs/${repair.id}/done`, { cost: null });
  await ok('DELETE', `/items/${fan.id}`);
  const rows = await list('แดง');
  expect(new Set(rows.map((r) => r.source))).toEqual(
    new Set(['activity', 'booking', 'repair', 'item']),
  );
  for (const row of rows) expect((await clear(row)).status, row.source).toBe(200);
  expect(await list('แดง')).toEqual([]);
  expect(await ok('GET', `/bookings/${done.id}`)).toMatchObject({
    ...{ note: '', cancelReason: null, status: 'cancelled', total: done.total },
    guestName: done.guestName,
  });
  expect((await ok('GET', '/repairs'))[0]).toMatchObject({ title: 'ล้างข้อความแล้ว', note: '' });
});

test('ไม่ได้ล็อกอินดูหรือล้างไม่ได้ และรายการที่ไม่ตรงไม่ถูกล้าง', async () => {
  await spend('ให้น้องแดง');
  const row = only(await list());
  for (const [method, path] of [
    ['GET', '/texts'],
    ['POST', '/texts/clear'],
  ] as const) {
    const res = await adminApi.request(`/admin/api${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      ...(method === 'POST' ? { body: JSON.stringify(target(row)) } : {}),
    });
    expect(res.status).toBe(401);
  }
  const before = await dump('activity_log');
  // กู้ข้อมูลแล้วเลขเดิมอาจเป็นคนละรายการ จึงต้องตรงทั้งเลขและเวลา
  expect((await clear({ ...row, stamp: '1' })).status).toBe(404);
  expect((await clear({ ...row, source: 'water' })).status).toBe(404);
  for (const bad of [{ source: 'expenses' }, { id: 'K-ABC' }, { id: '1 or 1=1' }, { stamp: 'x' }])
    expect((await clear({ ...row, ...bad })).status).toBe(400);
  expect(await dump('activity_log')).toBe(before);
});
