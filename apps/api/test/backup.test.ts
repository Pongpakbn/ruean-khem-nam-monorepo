import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';
import { backup, migrateTo, restore, upgradeDatabase } from '@rkn/db/backup';
import { removeOldBefore, whileInUse } from '@rkn/db/backup-files';
import { appliedMigration } from '@rkn/db/migrate';
import { sql } from 'drizzle-orm';
import pg from 'pg';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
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

describe('ไฟล์ก่อนอัปเดตและก่อนกู้เก็บ 14 วัน', () => {
  const now = Date.parse('2027-01-20T12:00:00Z');
  const put = (...names: string[]) =>
    Promise.all(names.map((name) => writeFile(join(folder, name), '')));
  const OLD = 'before-update-2027-01-06-11-59-59.sql.gz';

  test('ลบเฉพาะไฟล์แบบนี้ที่เกินกำหนด ไฟล์อื่นอยู่ครบ', async () => {
    const old = [OLD, 'before-restore-2020-01-01-00-00-00.sql.gz'];
    const kept = [
      'before-update-2027-01-06-12-00-00.sql.gz',
      'before-restore-2027-01-19-00-00-00.sql.gz',
      'rkn-2020-01-01-00-00-00.sql.gz',
      'daily-2020-01-01-00-00-00.sql.gz',
      'before-update-2020-01-01.sql.gz',
      'before-update-2020-99-01-00-00-00.sql.gz',
      'before-update-2020-01-01-00-00-00.sql.gz.part',
      'my-before-update-2020-01-01-00-00-00.sql.gz',
      'before-update-2020-01-01-00-00-00 (1).sql.gz',
    ];
    await put(...old, ...kept);
    const asFolder = 'before-restore-2020-01-02-00-00-00.sql.gz';
    await mkdir(join(folder, asFolder));
    expect((await removeOldBefore(folder, now)).sort()).toEqual([...old].sort());
    expect((await readdir(folder)).sort()).toEqual([...kept, asFolder].sort());
  });

  test('ไฟล์ที่กำลังใช้กู้ไม่ถูกลบ กู้เสร็จแล้วจึงลบ', async () => {
    const file = 'before-restore-2020-01-01-00-00-00.sql.gz';
    await put(file);
    await whileInUse(join(folder, file), async () => {
      expect(await removeOldBefore(folder, Date.now())).toEqual([]);
    });
    expect(await removeOldBefore(folder, Date.now())).toEqual([file]);
    expect(await readdir(folder)).toEqual([]);
  });

  test('ป้ายที่ค้างหลังเครื่องดับหายไปพร้อมไฟล์', async () => {
    const file = 'before-restore-2020-01-01-00-00-00.sql.gz';
    await put(file);
    await put(`${file}.in-use`);
    const old = new Date(Date.now() - 2 * 86_400_000);
    await utimes(join(folder, `${file}.in-use`), old, old);
    expect(await removeOldBefore(folder, Date.now())).toEqual([file]);
    expect(await readdir(folder)).toEqual([]);
  });

  test('ยังไม่มีโฟลเดอร์สำรองก็ไม่ผิด', async () => {
    expect(await removeOldBefore(join(folder, 'none'), now)).toEqual([]);
  });
});

describe('อัปเดตโปรแกรมที่ต้องปรับตาราง', () => {
  /** รุ่นก่อนเปลี่ยนมัดจำเป็นยอดเดียว รุ่นถัดไปลบค่าตั้ง depositPercent */
  const OLD = 1798021828995;
  const oldUrl = new URL(url);
  oldUrl.pathname = '/rkn_upgrade_test';
  const old = oldUrl.href;

  async function run(target: string, text: string) {
    const client = new pg.Client({ connectionString: target });
    await client.connect();
    try {
      return (await client.query(text)).rows;
    } finally {
      await client.end();
    }
  }
  const drop = () => run(url, 'drop database if exists rkn_upgrade_test with (force)');
  const percent = () => run(old, "select value from settings where key = 'depositPercent'");

  beforeEach(async () => {
    await drop();
    await run(url, 'create database rkn_upgrade_test');
  });
  afterEach(async () => {
    await drop();
  });
  const fillOld = async () => {
    await migrateTo(old, OLD);
    await run(old, "insert into settings (key, value) values ('depositPercent', '30')");
  };

  test('สำรองข้อมูลก่อนปรับตาราง และกู้ไฟล์นั้นกลับมาได้', async () => {
    await fillOld();
    const file = await upgradeDatabase(old, folder);
    expect(await percent()).toEqual([]);
    expect(gunzipSync(await readFile(String(file))).toString()).toContain('depositPercent\t30');
    // รุ่นตรงกันแล้วไม่ต้องสำรองซ้ำทุกครั้งที่เปิด
    expect(await upgradeDatabase(old, folder)).toBeNull();
    await restore(old, String(file));
    expect(await appliedMigration(old)).toBe(await appliedMigration(url));
  });

  test('กู้ไฟล์ก่อนมีการยกยอดค้าง การจองเดิมไม่เปลี่ยน และยังไม่มียอดที่ยก', async () => {
    const BEFORE_WRITE_OFF = 1798087496868;
    await migrateTo(old, BEFORE_WRITE_OFF);
    await run(
      old,
      "insert into customers (name, phone, created_at) values ('เดิม', '0810000001', 1)",
    );
    await run(
      old,
      `insert into bookings (id, customer_id, guest_name, check_in, check_out, cabin, camp_guests,
        extra_beds, status, source, rates, total, deposit, original_check_in, created_at, updated_at)
      values ('K-OLD', 1, 'เดิม', '2026-01-01', '2026-01-02', true, 0,
        0, 'checked_out', 'phone', '{}', 1000, 500, '2026-01-01', 1, 1)`,
    );
    const [{ row: before }] = await run(old, 'select to_jsonb(b) as row from bookings b');
    const file = await backup(old, 'rkn', folder);
    await run(old, 'delete from bookings');
    await restore(old, file);
    const [{ row: after }] = await run(old, 'select to_jsonb(b) as row from bookings b');
    expect(after).toEqual({ ...before, written_off: 0 });
  });

  test('ฐานข้อมูลใหม่ที่ยังว่าง สร้างตารางได้โดยไม่มีไฟล์สำรองเปล่า', async () => {
    expect(await appliedMigration(old)).toBeNull();
    expect(await upgradeDatabase(old, folder)).toBeNull();
    expect(await appliedMigration(old)).toBe(await appliedMigration(url));
    expect(await readdir(folder)).toEqual([]);
  });

  test('สำรองไม่สำเร็จ ต้องไม่ปรับตาราง', async () => {
    await fillOld();
    const notFolder = join(folder, 'file');
    await writeFile(notFolder, '');
    await expect(upgradeDatabase(old, notFolder)).rejects.toThrow();
    expect(await appliedMigration(old)).toBe(OLD);
    expect(await percent()).toEqual([{ value: 30 }]);
  });

  test('คำสั่ง pnpm db:backup สำรองอย่างเดียว ไม่ปรับตาราง', async () => {
    await fillOld();
    const script = fileURLToPath(
      new URL('../../../packages/db/scripts/backup.ts', import.meta.url),
    );
    await promisify(execFile)(process.execPath, [script], {
      cwd: folder,
      env: { ...process.env, DATABASE_URL: old, BACKUP_DIR: join(folder, 'backups') },
    });
    expect(await readdir(join(folder, 'backups'))).toHaveLength(1);
    expect(await appliedMigration(old)).toBe(OLD);
  });
});
