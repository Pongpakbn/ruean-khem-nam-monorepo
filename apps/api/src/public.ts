import { todayInThailand } from '@rkn/shared';
import { Hono } from 'hono';

/** คำสั่งที่เว็บลูกค้าเรียกได้ */
export const publicApi = new Hono<{ Bindings: Env }>()
  .basePath('/api')
  .get('/health', async (c) => {
    await c.env.DB.prepare('select 1').first();
    return c.json({ ok: true, app: 'public', today: todayInThailand() });
  });

export type PublicApiType = typeof publicApi;
