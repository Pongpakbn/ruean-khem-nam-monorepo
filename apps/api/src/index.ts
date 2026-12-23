import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { app } from './app.ts';
import { startJobs } from './jobs.ts';

const env = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(env)) process.loadEnvFile(env);

// ผูกกับเครื่องตัวเองเท่านั้น คนนอกเข้าผ่านเว็บ ซึ่งส่งคำขอต่อมาที่นี่
serve(
  { fetch: app.fetch, hostname: '127.0.0.1', port: Number(process.env.API_PORT || 4000) },
  ({ port }) => console.log(`API พร้อมที่ http://127.0.0.1:${port}`),
);
startJobs();
