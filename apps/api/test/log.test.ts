import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { backup, restore } from '@rkn/db/backup';
import { backupFolder } from '@rkn/db/backup-files';
import { ERASED_LIST } from '@rkn/db/erased-list';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getDb } from '../src/db.ts';
import { syncErasedList } from '../src/erased-list.ts';
import { admin, book, mustAct } from './client.ts';

const url = String(process.env.DATABASE_URL);
const PHONE = '0810000001';
const SECRET = /แพ้ถั่ว|ทดสอบล็อก|0810000001/;
const file = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'rkn-log-'));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await getDb().execute('drop function if exists refuse cascade');
  await rm(folder, { recursive: true, force: true });
});

/** ไฟล์จากก่อนลบ ที่กู้แล้วลบซ้ำไม่ได้ เพราะฐานข้อมูลไม่ยอมให้แก้ประวัติ */
async function brokenBackup(): Promise<string> {
  const b = await mustAct(await book({ guestName: 'สมมติ ทดสอบล็อก', phone: PHONE }), 'cancel', {
    by: 'guest',
  });
  await admin('POST', '/expenses', {
    ...{ spentOn: '2027-01-05', category: 'other', amount: 90 },
    note: 'สมมติ ทดสอบล็อก แพ้ถั่ว',
  });
  const whole = await backup(url, 'whole', folder);
  const text = gunzipSync(await readFile(whole)).toString();
  const refuse =
    "SELECT setval('customers_id_seq', 1); create function refuse() returns trigger language plpgsql as $$ begin raise exception 'ไม่ยอมให้แก้'; end $$; create trigger refuse before update on activity_log for each row when (old.action = 'add_expense') execute function refuse();";
  const broken = join(folder, 'broken.sql.gz');
  await writeFile(broken, gzipSync(text.replace(/-- end\n$/, () => `${refuse}\n-- end\n`)));
  const erased = await admin('POST', `/customers/${b.customerId}/erase`, {
    ...{ phone: PHONE, others: [] },
  });
  expect(erased.status).toBe(200);
  return broken;
}

/** เหมือนที่ console.error พิมพ์ รวมค่าที่พ่วงมากับ error */
const printed = (value: unknown): string =>
  value instanceof Error
    ? `${value.stack} ${JSON.stringify(value)} ${printed(value.cause)}`
    : String(value);

const run = (args: string[], env: object = {}) =>
  new Promise<{ code: unknown; text: string }>((done) => {
    execFile(
      process.execPath,
      args,
      { cwd: folder, env: { ...process.env, ...env } },
      (error, out, err) => done({ code: error?.code ?? 0, text: out + err }),
    );
  });

test('ลบซ้ำตอนเปิดระบบไม่สำเร็จ log บอกสาเหตุ แต่ไม่มีชื่อ เบอร์ หรือโน้ต', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await restore(url, await brokenBackup());
  await syncErasedList(getDb(), Date.now());
  const text = log.mock.calls.flat().map(printed).join('\n');
  expect(text).toContain('ไม่ยอมให้แก้');
  expect(text).not.toMatch(SECRET);
});

test('คำสั่งกู้ไม่สำเร็จ หน้าจอบอกสาเหตุ แต่ไม่มีชื่อ เบอร์ หรือโน้ต', async () => {
  const { code, text } = await run([file('scripts/restore.ts'), await brokenBackup()]);
  expect(code).toBe(1);
  expect(text).toMatch(/กู้ไม่สำเร็จ ข้อมูลเดิมยังอยู่ครบ.*ไม่ยอมให้แก้/s);
  expect(text).not.toMatch(SECRET);
});

test('จดผลงานเบื้องหลังไม่ได้ API ไม่ดับ', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await brokenBackup();
  await rm(join(backupFolder(), ERASED_LIST));
  const db = getDb();
  await db.execute(
    "alter table system_health add constraint refuse check (key <> 'erase') not valid",
  );
  try {
    // ต้องไม่ reject เพราะหน้าลบข้อมูลไม่ได้รอ ถ้า reject แล้วไม่มีใครรับ Node.js จะปิดทั้งโปรแกรม
    await (await syncErasedList(db, Date.now())).sent;
  } finally {
    await db.execute('alter table system_health drop constraint refuse');
  }
  expect(log).toHaveBeenCalled();
});

test('error ที่ไม่มีใครรับ โปรแกรมยังปิดเหมือนเดิม แต่ไม่พิมพ์ค่าที่ส่งไปฐานข้อมูล', async () => {
  const code = `
    import { DrizzleQueryError } from 'drizzle-orm/errors';
    import { exitOnUnexpected } from '@rkn/db/errors';
    exitOnUnexpected();
    setInterval(() => {}, 1000);
    Promise.reject(new DrizzleQueryError('select $1', ['แพ้ถั่ว'], new Error('สาเหตุ')));`;
  const script = file(`test/.crash-${process.pid}.ts`);
  await writeFile(script, code);
  try {
    const { code: exit, text } = await run([script]);
    expect(exit).toBe(1);
    expect(text).toMatch(/select \$1[\s\S]*สาเหตุ/);
    expect(text).not.toMatch(SECRET);
  } finally {
    await rm(script);
  }
});
