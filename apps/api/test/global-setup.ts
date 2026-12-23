import { startLocal } from '@rkn/db/local';
import { migrateDatabase } from '@rkn/db/migrate';
import pg from 'pg';
import type { TestProject } from 'vitest/node';

/** สร้างฐานข้อมูลสำหรับเทสต์ใหม่ทุกครั้ง แยกจากฐานข้อมูลที่ใช้งาน */
export default async function setup(project: TestProject) {
  const url = new URL(String(project.config.env.DATABASE_URL));
  const name = url.pathname.slice(1);
  // เทสต์ลบข้อมูลทุกตาราง กันพลาดไปโดนฐานข้อมูลจริง
  if (!/^\w+_test$/.test(name)) throw new Error('ชื่อฐานข้อมูลสำหรับเทสต์ต้องลงท้ายด้วย _test');
  const stop = process.env.TEST_DATABASE_URL ? undefined : await startLocal();
  const root = new URL(url);
  root.pathname = '/postgres';
  const client = new pg.Client({ connectionString: root.href });
  await client.connect();
  await client.query(`drop database if exists ${name} with (force)`);
  await client.query(`create database ${name}`);
  await client.end();
  await migrateDatabase(url.href);
  return stop;
}
