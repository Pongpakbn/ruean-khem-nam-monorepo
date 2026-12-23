import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { migrateDatabase } from '../src/db/migrate';

/** สร้างฐานข้อมูลสำหรับเทสต์ใหม่ทุกครั้ง แยกจากฐานข้อมูลที่ใช้งาน */
export default async function setup(project: TestProject) {
  const url = new URL(String(project.config.env.DATABASE_URL));
  const name = url.pathname.slice(1);
  // เทสต์ลบข้อมูลทุกตาราง กันพลาดไปโดนฐานข้อมูลจริง
  if (!/^\w+_test$/.test(name)) throw new Error('ชื่อฐานข้อมูลสำหรับเทสต์ต้องลงท้ายด้วย _test');
  const root = new URL(url);
  root.pathname = '/postgres';
  const client = new pg.Client({ connectionString: root.href });
  await client.connect().catch((error) => {
    throw new Error('ต่อฐานข้อมูลไม่ได้ รัน docker compose up -d --wait ก่อน', { cause: error });
  });
  await client.query(`drop database if exists ${name} with (force)`);
  await client.query(`create database ${name}`);
  await client.end();
  await migrateDatabase(url.href);
}
