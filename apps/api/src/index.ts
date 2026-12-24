import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { describeError, exitOnUnexpected } from '@rkn/db/errors';
import { app } from './app.ts';
import { getDb } from './db.ts';
import { syncErasedList } from './erased-list.ts';
import { startJobs } from './jobs.ts';

exitOnUnexpected();
const env = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(env)) process.loadEnvFile(env);

// ฐานข้อมูลอาจถูกกู้มาด้วยวิธีอื่น ต้องลบซ้ำให้เสร็จก่อนเปิดให้ใช้งาน ทำไม่ได้ก็ยังเปิด แต่ขึ้นเตือนบนแดชบอร์ด
await syncErasedList(getDb(), Date.now()).catch((error) =>
  console.error('ตรวจรายการลบข้อมูลลูกค้าไม่สำเร็จ', describeError(error)),
);

// ปกติผูกกับเครื่องตัวเองเท่านั้น คนนอกเข้าผ่านเว็บ ซึ่งส่งคำขอต่อมาที่นี่
// ใน Docker เว็บอยู่คนละ container จึงตั้ง API_HOST เป็น 0.0.0.0 และไม่เปิดพอร์ตออกนอก Docker
const hostname = process.env.API_HOST || '127.0.0.1';
serve({ fetch: app.fetch, hostname, port: Number(process.env.API_PORT || 4000) }, ({ port }) =>
  console.log(`API พร้อมที่ http://${hostname}:${port}`),
);
startJobs();
