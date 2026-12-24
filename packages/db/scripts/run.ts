import { existsSync } from 'node:fs';
import { upgradeDatabase } from '../src/backup.ts';
import { openDatabase } from '../src/local.ts';
import { databaseUrl } from '../src/url.ts';

/**
 * เปิดฐานข้อมูลและปรับตารางให้พร้อม ทำงาน แล้วปิดให้ถ้าไม่มีคำสั่งอื่นใช้อยู่
 * คำสั่งสำรองและกู้ต้องใส่ upgrade: false ไม่อย่างนั้นจะได้ข้อมูลหลังปรับตาราง ไม่ใช่ข้อมูลเดิม
 */
export async function withDatabase(work: () => Promise<unknown>, { upgrade = true } = {}) {
  if (existsSync('.env')) process.loadEnvFile('.env');
  let stop: (() => Promise<void>) | undefined;
  try {
    stop = await openDatabase();
    if (upgrade) {
      const file = await upgradeDatabase(databaseUrl());
      if (file) console.log(`สำรองข้อมูลก่อนปรับตาราง: ${file}`);
    }
    await work();
  } catch (error) {
    const { message, code } = error as Error & { code?: string };
    console.error(code === 'ECONNREFUSED' ? 'ต่อฐานข้อมูลใน DATABASE_URL ไม่ได้' : message);
    process.exitCode = 1;
  } finally {
    await stop?.();
  }
}
