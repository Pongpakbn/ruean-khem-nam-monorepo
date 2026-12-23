import { existsSync } from 'node:fs';
import { openDatabase } from '../src/local.ts';
import { migrateDatabase } from '../src/migrate.ts';
import { databaseUrl } from '../src/url.ts';

/** เปิดฐานข้อมูลและปรับตารางให้พร้อม ทำงาน แล้วปิดให้ถ้าไม่มีคำสั่งอื่นใช้อยู่ */
export async function withDatabase(work: () => Promise<unknown>) {
  if (existsSync('.env')) process.loadEnvFile('.env');
  let stop: (() => Promise<void>) | undefined;
  try {
    stop = await openDatabase();
    await migrateDatabase(databaseUrl());
    await work();
  } catch (error) {
    const { message, code } = error as Error & { code?: string };
    console.error(code === 'ECONNREFUSED' ? 'ต่อฐานข้อมูลใน DATABASE_URL ไม่ได้' : message);
    process.exitCode = 1;
  } finally {
    await stop?.();
  }
}
