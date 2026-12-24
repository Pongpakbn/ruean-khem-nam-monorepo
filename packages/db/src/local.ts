import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import { LOCAL_PORT, LOCAL_URL } from './url.ts';

const run = promisify(execFile);

/** อยู่นอกโฟลเดอร์โปรเจกต์ ลบหรือแตก zip ใหม่แล้วข้อมูลยังอยู่ */
const DATA = process.env.RKN_DATA_DIR || join(homedir(), '.ruean-khem-nam', 'postgres-18');
const LOG = `${DATA}.log`;

// ตั้งภาษาให้แน่นอน ไม่อย่างนั้น PostgreSQL บน Mac บางเครื่องไม่ยอมเริ่ม
const env = { ...process.env, LC_ALL: 'C' };

async function binaries(): Promise<{ initdb: string; pg_ctl: string }> {
  // แพ็กเกจใช้ชื่อ windows แต่ Node.js เรียกว่า win32
  const os = process.platform === 'win32' ? 'windows' : process.platform;
  const name = `@embedded-postgres/${os}-${process.arch}`;
  try {
    return await import(name);
  } catch (cause) {
    throw new Error(`ไม่พบ PostgreSQL สำหรับเครื่องนี้ (${name}) ลองรัน pnpm install ใหม่`, { cause });
  }
}

const exists = (file: string) =>
  readFile(file).then(
    () => true,
    () => false,
  );

/** สร้างที่เก็บข้อมูลครั้งแรก ทำค้างไว้ครึ่งทางแล้วจะเริ่มใหม่ ไม่ใช้ของที่ไม่ครบ */
async function create(initdb: string) {
  const part = `${DATA}.part`;
  const password = `${DATA}.pw`;
  await mkdir(dirname(DATA), { recursive: true, mode: 0o700 });
  await rm(part, { recursive: true, force: true });
  await writeFile(password, 'rkn\n', { mode: 0o600 });
  try {
    await run(
      initdb,
      [
        ['-D', part],
        ['-U', 'rkn'],
        ['--pwfile', password],
        ['--auth', 'scram-sha-256'],
        ['--encoding', 'UTF8'],
        ['--locale', 'C'],
        ['--locale-provider', 'builtin'],
        ['--builtin-locale', 'C.UTF-8'],
      ].flat(),
      { env },
    );
    await rename(part, DATA);
  } finally {
    await rm(password, { force: true });
  }
}

/** ไม่ต่อท่อ output เพราะบน Windows postgres ถือท่อนั้นต่อจาก pg_ctl แล้วจะรอค้างไม่จบ รายละเอียดอยู่ใน LOG */
async function start(pg_ctl: string, args: string[]) {
  const [code] = await once(spawn(pg_ctl, args, { env, stdio: 'ignore' }), 'exit');
  if (code !== 0) throw new Error(`pg_ctl start จบด้วยรหัส ${code}`);
}

const IN_USE = 'rkn-in-use';

/** ต่อค้างไว้ตลอดที่ใช้งาน คำสั่งอื่นจะได้รู้ว่ายังปิดฐานข้อมูลไม่ได้ */
async function hold(): Promise<pg.Client> {
  const url = new URL(LOCAL_URL);
  const name = url.pathname.slice(1);
  url.pathname = '/postgres';
  const client = new pg.Client({
    connectionString: url.href,
    connectionTimeoutMillis: 5_000,
    application_name: IN_USE,
  });
  client.on('error', () => {});
  await client.connect();
  const found = await client.query('select 1 from pg_database where datname = $1', [name]);
  if (found.rowCount === 0) await client.query(`create database ${name}`);
  return client;
}

/** เปิดฐานข้อมูลในเครื่อง ได้คำสั่งปิดกลับมา ถ้ายังมีคำสั่งอื่นใช้อยู่จะไม่ปิดฐานข้อมูลให้ */
export async function startLocal(): Promise<() => Promise<void>> {
  if (process.getuid?.() === 0)
    throw new Error('PostgreSQL ไม่ยอมรันด้วยสิทธิ์ root ให้รันโดยไม่ใส่ sudo หรือตั้ง DATABASE_URL');
  const { initdb, pg_ctl } = await binaries();
  if (!(await exists(join(DATA, 'PG_VERSION')))) await create(initdb);
  const running = await run(pg_ctl, ['status', '-D', DATA], { env }).then(
    () => true,
    () => false,
  );
  if (!running) {
    // terse: ไม่อย่างนั้น log ของ PostgreSQL จดทั้งแถวที่ผิดกฎ ซึ่งมีชื่อ เบอร์ และโน้ตของลูกค้า
    const options = `-p ${LOCAL_PORT} -c listen_addresses=127.0.0.1 -c unix_socket_directories= -c log_error_verbosity=terse`;
    await start(pg_ctl, ['start', '-w', '-s', '-D', DATA, '-l', LOG, '-o', options]).catch(
      async (cause) => {
        const log = await readFile(LOG, 'utf8').catch(() => '');
        const tail = log.trim().split('\n').slice(-6).join('\n');
        throw new Error(`เปิดฐานข้อมูลไม่ได้\n${tail}`, { cause });
      },
    );
  }
  const client = await hold();
  return async () => {
    const others = await client
      .query(
        'select 1 from pg_stat_activity where application_name = $1 and pid <> pg_backend_pid()',
        [IN_USE],
      )
      .catch(() => ({ rowCount: 1 }));
    await client.end().catch(() => {});
    if (others.rowCount === 0)
      await run(pg_ctl, ['stop', '-w', '-s', '-m', 'fast', '-D', DATA], { env });
  };
}

/** ตั้ง DATABASE_URL ไว้แปลว่ามีฐานข้อมูลอยู่แล้ว ไม่ต้องเปิดในเครื่อง */
export const openDatabase = async () => (process.env.DATABASE_URL ? async () => {} : startLocal());
