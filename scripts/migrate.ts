import { existsSync } from 'node:fs';
import { migrateDatabase } from '../src/db/migrate.ts';
import { databaseUrl } from '../src/db/url.ts';

if (existsSync('.env')) process.loadEnvFile('.env');

try {
  await migrateDatabase(databaseUrl());
  console.log('ฐานข้อมูลพร้อมใช้');
} catch (error) {
  const code = (error as { code?: string }).code;
  if (code === 'ECONNREFUSED') {
    console.error('ต่อฐานข้อมูลไม่ได้ เปิดโปรแกรม Docker แล้วรัน: docker compose up -d --wait');
    process.exit(1);
  }
  throw error;
}
