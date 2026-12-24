import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { app } from './app.ts';
import { startJobs } from './jobs.ts';

const env = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(env)) process.loadEnvFile(env);

// ปกติผูกกับเครื่องตัวเองเท่านั้น คนนอกเข้าผ่านเว็บ ซึ่งส่งคำขอต่อมาที่นี่
// ใน Docker เว็บอยู่คนละ container จึงตั้ง API_HOST เป็น 0.0.0.0 และไม่เปิดพอร์ตออกนอก Docker
const hostname = process.env.API_HOST || '127.0.0.1';
serve({ fetch: app.fetch, hostname, port: Number(process.env.API_PORT || 4000) }, ({ port }) =>
  console.log(`API พร้อมที่ http://${hostname}:${port}`),
);
startJobs();
