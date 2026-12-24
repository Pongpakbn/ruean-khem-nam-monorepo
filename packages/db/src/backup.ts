import { createReadStream, createWriteStream } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import pg from 'pg';
import { from as copyFrom, to as copyTo } from 'pg-copy-streams';
import { backupFolder } from './backup-files.ts';
import { messageOf } from './errors.ts';
import { appliedMigration, latestMigration, MIGRATIONS, migrateDatabase } from './migrate.ts';

const HEADER = '-- rkn backup v1 migration ';
const END = '-- end';

const connect = async (url: string) => {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5_000 });
  await client.connect();
  return client;
};
const quote = pg.escapeIdentifier;

/** ข้อความของไฟล์สำรอง เป็น COPY แบบเดียวกับที่ pg_dump ใช้ */
async function* dump(client: pg.Client): AsyncGenerator<Buffer | string> {
  // ทุกตารางเห็นข้อมูล ณ เวลาเดียวกัน แม้มีคนจองระหว่างสำรอง
  await client.query('begin isolation level repeatable read read only');
  const version = await client.query(
    'select max(created_at)::text as at from drizzle.__drizzle_migrations',
  );
  yield `${HEADER}${version.rows[0].at}\n`;
  const tables = await client.query<{ name: string; columns: string[] }>(
    `select c.table_name as name, array_agg(c.column_name::text order by c.ordinal_position) as columns
     from information_schema.columns c
     join information_schema.tables t using (table_schema, table_name)
     where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.is_generated = 'NEVER'
     group by 1 order by 1`,
  );
  for (const { name, columns } of tables.rows) {
    const target = `${quote(name)} (${columns.map(quote).join(', ')})`;
    yield `COPY ${target} FROM stdin;\n`;
    yield* client.query(copyTo(`copy ${target} to stdout`));
    yield '\\.\n';
  }
  const sequences = await client.query<{ name: string; value: string }>(
    `select sequencename as name, last_value::text as value from pg_sequences
     where schemaname = 'public' and last_value is not null order by 1`,
  );
  for (const { name, value } of sequences.rows)
    yield `SELECT setval(${pg.escapeLiteral(quote(name))}, ${value});\n`;
  await client.query('commit');
  yield `${END}\n`;
}

/** สำรองทั้งฐานข้อมูลเป็นไฟล์เดียว ถ้าไม่สำเร็จจะไม่มีไฟล์ค้างให้เข้าใจผิด */
export async function backup(
  url: string,
  prefix = 'rkn',
  folder = backupFolder(),
): Promise<string> {
  await mkdir(folder, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const file = join(folder, `${prefix}-${stamp}.sql.gz`);
  const part = `${file}.part`;
  const client = await connect(url);
  try {
    // ในไฟล์มีชื่อและเบอร์ลูกค้า ให้เปิดได้เฉพาะเจ้าของเครื่อง
    await pipeline(
      Readable.from(dump(client)),
      createGzip(),
      createWriteStream(part, { mode: 0o600 }),
    );
    await rename(part, file);
  } catch (cause) {
    await rm(part, { force: true });
    throw new Error('สำรองไม่สำเร็จ', { cause });
  } finally {
    await client.end();
  }
  return file;
}

/**
 * ปรับตารางเป็นรุ่นปัจจุบัน ถ้ามีข้อมูลอยู่แล้วสำรองไว้ก่อน สำรองไม่ได้ก็ไม่ปรับ
 * คืนชื่อไฟล์สำรอง หรือ null ถ้าไม่มีอะไรต้องสำรอง
 */
export async function upgradeDatabase(url: string, folder?: string): Promise<string | null> {
  const applied = await appliedMigration(url);
  const behind = applied !== null && applied < (await latestMigration());
  const file = behind ? await backup(url, 'before-update', folder) : null;
  await migrateDatabase(url);
  return file;
}

/** แบ่งทีละบรรทัดจากไบต์ ข้อความลูกค้าอาจมีอักขระที่ตัวแบ่งบรรทัดทั่วไปเข้าใจผิด */
function lines() {
  let rest: Buffer[] = [];
  return new Transform({
    readableObjectMode: true,
    transform(chunk: Buffer, _, done) {
      let start = 0;
      for (let end = chunk.indexOf(10); end >= 0; end = chunk.indexOf(10, start)) {
        this.push(Buffer.concat([...rest, chunk.subarray(start, end + 1)]));
        rest = [];
        start = end + 1;
      }
      if (start < chunk.length) rest.push(chunk.subarray(start));
      done();
    },
    flush(done) {
      done(rest.length ? new Error('ไฟล์สำรองไม่ครบ') : null);
    },
  });
}

/** ตารางของรุ่นที่สำรองไว้ แล้วค่อยปรับเป็นรุ่นปัจจุบันหลังใส่ข้อมูล */
export async function migrateTo(url: string, version: number) {
  const folder = await mkdtemp(join(tmpdir(), 'rkn-migrations-'));
  try {
    await cp(MIGRATIONS, folder, { recursive: true });
    const file = join(folder, 'meta', '_journal.json');
    const journal = JSON.parse(await readFile(file, 'utf8')) as { entries: { when: number }[] };
    if (!journal.entries.some((e) => e.when === version))
      throw new Error('ไฟล์นี้มาจากโปรแกรมคนละรุ่น อัปเดตโปรแกรมก่อนแล้วลองใหม่');
    journal.entries = journal.entries.filter((e) => e.when <= version);
    await writeFile(file, JSON.stringify(journal));
    await migrateDatabase(url, folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

async function load(url: string, file: string) {
  const input = createReadStream(file);
  const gunzip = createGunzip();
  const split = lines();
  const reading = pipeline(input, gunzip, split);
  reading.catch(() => {});
  const source = split[Symbol.asyncIterator]() as AsyncIterator<Buffer>;
  const next = async () => {
    const { value, done } = await source.next();
    if (done) throw new Error('ไฟล์สำรองไม่ครบ');
    return value;
  };
  let client: pg.Client | undefined;
  try {
    const header = (await next()).toString().trim();
    if (!header.startsWith(HEADER)) throw new Error('ไม่ใช่ไฟล์สำรองของระบบนี้');
    await migrateTo(url, Number(header.slice(HEADER.length)));
    client = await connect(url);
    await client.query('begin');
    // ใส่ทีละตารางโดยไม่ต้องเรียงตามความสัมพันธ์ ข้อมูลตรวจมาแล้วตอนบันทึก
    await client.query("set local session_replication_role = 'replica'");
    for (;;) {
      const line = (await next()).toString().trim();
      if (line === END) break;
      if (line.startsWith('SELECT setval(')) await client.query(line);
      else if (/^COPY .+ FROM stdin;$/.test(line)) {
        const rows = async function* () {
          for (let row = await next(); !row.equals(STOP); row = await next()) yield row;
        };
        await pipeline(Readable.from(rows()), client.query(copyFrom(line.slice(0, -1))));
      } else throw new Error('อ่านไฟล์สำรองไม่ได้');
    }
    await client.query('commit');
    await reading;
  } finally {
    input.destroy();
    await client?.end();
  }
}
const STOP = Buffer.from('\\.\n');

/**
 * แทนข้อมูลทั้งหมดด้วยไฟล์สำรอง เตรียมให้เสร็จในฐานข้อมูลใหม่ก่อนแล้วค่อยสลับ ผิดตรงไหนข้อมูลเดิมยังอยู่
 * prepare คืองานที่ต้องทำกับข้อมูลที่กู้มาก่อนเปิดให้ใช้ ได้ที่อยู่ของฐานข้อมูลใหม่ ทำไม่สำเร็จถือว่ากู้ไม่สำเร็จ
 */
export async function restore(
  url: string,
  file: string,
  prepare: (draft: string) => Promise<void> = async () => {},
) {
  const admin = new URL(url);
  const name = decodeURIComponent(admin.pathname.slice(1));
  admin.pathname = '/postgres';
  const draft = new URL(url);
  draft.pathname = `/${name}_restore`;
  const [now, fresh, old] = [name, `${name}_restore`, `${name}_old`].map(quote);
  const client = await connect(admin.href);
  try {
    await client.query(`drop database if exists ${fresh} with (force)`);
    await client.query(`create database ${fresh}`);
    try {
      await load(draft.href, file);
      await migrateDatabase(draft.href);
      await prepare(draft.href);
    } catch (error) {
      await client.query(`drop database if exists ${fresh} with (force)`);
      throw new Error(`กู้ไม่สำเร็จ ข้อมูลเดิมยังอยู่ครบ: ${messageOf(error)}`, {
        cause: error,
      });
    }
    await client.query(`drop database if exists ${old} with (force)`);
    await client.query(`alter database ${now} with allow_connections false`);
    try {
      await client.query(
        'select pg_terminate_backend(pid) from pg_stat_activity where datname = $1',
        [name],
      );
      await client.query(`alter database ${now} rename to ${old}`);
      await client.query(`alter database ${fresh} rename to ${now}`);
    } catch (error) {
      await client.query(`alter database ${old} rename to ${now}`).catch(() => {});
      await client.query(`alter database ${now} with allow_connections true`);
      throw new Error('สลับไม่สำเร็จ ข้อมูลเดิมยังอยู่ครบ ลองใหม่อีกครั้ง', { cause: error });
    }
    await client.query(`drop database ${old} with (force)`);
  } finally {
    await client.end();
  }
}
