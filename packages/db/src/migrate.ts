import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

export const MIGRATIONS = fileURLToPath(new URL('./migrations', import.meta.url));

/** migration ล่าสุดที่ฐานข้อมูลนี้ปรับไปแล้ว ฐานข้อมูลที่ยังไม่มีตารางเป็น null */
export async function appliedMigration(url: string): Promise<number | null> {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5_000 });
  await client.connect();
  try {
    const table = await client.query("select to_regclass('drizzle.__drizzle_migrations') as found");
    if (!table.rows[0].found) return null;
    const last = await client.query(
      'select max(created_at) as at from drizzle.__drizzle_migrations',
    );
    return last.rows[0].at === null ? null : Number(last.rows[0].at);
  } finally {
    await client.end();
  }
}

/** migration ล่าสุดของโปรแกรมรุ่นนี้ */
export async function latestMigration(): Promise<number> {
  const journal = JSON.parse(await readFile(join(MIGRATIONS, 'meta', '_journal.json'), 'utf8')) as {
    entries: { when: number }[];
  };
  return Math.max(...journal.entries.map((e) => e.when));
}

/** สร้างหรือปรับตารางให้ตรงกับไฟล์ใน migrations รันซ้ำได้ */
export async function migrateDatabase(url: string, migrationsFolder = MIGRATIONS) {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5_000 });
  await client.connect();
  try {
    await migrate(drizzle(client), { migrationsFolder });
  } finally {
    await client.end();
  }
}
