import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { backup, restore } from '@rkn/db/backup';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { getDb } from '../src/db.ts';
import { admin, book, booking, mustAct, upload } from './client.ts';

const url = String(process.env.DATABASE_URL);
let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'rkn-backup-'));
});
afterEach(() => rm(folder, { recursive: true, force: true }));

/** ข้อมูลทุกแถวของทุกตาราง */
async function everything() {
  const db = getDb();
  const tables = await db.execute<{ name: string }>(
    sql`select tablename as name from pg_tables where schemaname = 'public' order by 1`,
  );
  const all: Record<string, unknown[]> = {};
  for (const { name } of tables.rows)
    all[name] = (
      await db.execute(sql`select t::text as row from ${sql.identifier(name)} t order by 1`)
    ).rows;
  return all;
}

const AWKWARD = 'ก\tข\nค\\.\n\\N "\u2028\r จบ';

async function fill() {
  const b = await book({ note: AWKWARD });
  await mustAct(b, 'receive_deposit');
  const photo = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 10, 92, 46, 10, 255]);
  const saved = await upload(`/bookings/${b.id}/slips`, photo);
  if (saved.status >= 300) throw new Error(JSON.stringify(saved));
}

test('สำรองแล้วกู้ ได้ข้อมูลเดิมครบทุกตาราง และจองต่อได้', async () => {
  await fill();
  const before = await everything();
  expect(before.bookings).toHaveLength(1);
  expect(before.payments).toHaveLength(1);
  expect(before.files).toHaveLength(1);
  const file = await backup(url, 'rkn', folder);
  // Windows ไม่มีสิทธิ์ไฟล์แบบนี้ ใช้สิทธิ์ของโฟลเดอร์แทน
  if (process.platform !== 'win32') expect((await stat(file)).mode & 0o777).toBe(0o600);

  await book({ checkIn: '2027-02-01', checkOut: '2027-02-02', phone: '0899999999' });
  expect(await everything()).not.toEqual(before);
  await restore(url, file);
  expect(await everything()).toEqual(before);
  // เลขที่รันต่อต้องไม่ซ้ำของเดิม และคืนที่จองแล้วยังกันอยู่
  await book({ checkIn: '2027-02-01', checkOut: '2027-02-02', phone: '0899999999' });
  expect((await admin('POST', '/bookings', booking({ phone: '0822222222' }))).status).toBe(409);
});

test('ไฟล์เสีย ไฟล์ไม่ครบ หรือไม่ใช่ไฟล์สำรอง ข้อมูลเดิมต้องอยู่ครบ', { timeout: 20_000 }, async () => {
  await fill();
  const file = await backup(url, 'rkn', folder);
  const packed = await readFile(file);
  const text = gunzipSync(packed);
  const before = await everything();
  const bad = {
    'cut.gz': packed.subarray(0, packed.length - 20),
    'short.gz': gzipSync(text.subarray(0, text.length - 7)),
    'other.gz': gzipSync('hello\n'),
    'plain.txt': Buffer.from('hello\n'),
    'version.gz': gzipSync(text.toString('latin1').replace(/migration \d+/, 'migration 1')),
  };
  for (const [name, data] of Object.entries(bad)) {
    const path = join(folder, name);
    await writeFile(path, data);
    await expect(restore(url, path), name).rejects.toThrow('ข้อมูลเดิมยังอยู่ครบ');
    expect(await everything(), name).toEqual(before);
  }
  const left = await getDb().execute(
    sql`select datname from pg_database where datname like 'rkn_test\_%'`,
  );
  expect(left.rows).toEqual([]);
  expect((await readdir(folder)).filter((f) => f.endsWith('.part'))).toEqual([]);
});
