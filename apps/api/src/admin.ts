import { todayInThailand } from '@rkn/shared';
import { Hono } from 'hono';

/** คำสั่งของหลังบ้าน การตรวจล็อกอิน Cloudflare Access จะเพิ่มก่อนมีข้อมูลลูกค้าจริง */
export const adminApi = new Hono<{ Bindings: Env }>().basePath('/api').get('/health', async (c) => {
  await c.env.DB.prepare('select 1').first();
  return c.json({ ok: true, app: 'admin', today: todayInThailand() });
});

export type AdminApiType = typeof adminApi;
