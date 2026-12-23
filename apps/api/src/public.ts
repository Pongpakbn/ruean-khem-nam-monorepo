import { rangeSchema, todayInThailand } from '@rkn/shared';
import { Hono } from 'hono';
import { publicCalendar } from './calendar';
import { connect, loadSettings } from './db';
import { onError, valid } from './http';

/** คำสั่งที่เว็บลูกค้าเรียกได้ ตอนนี้อ่านได้อย่างเดียว การจองจากเว็บเปิดใน Phase 5 */
export const publicApi = new Hono<{ Bindings: Env }>()
  .basePath('/api')
  .onError(onError)
  .get('/health', async (c) => {
    await c.env.DB.prepare('select 1').first();
    return c.json({ ok: true, app: 'public', today: todayInThailand() });
  })
  .get('/calendar', valid('query', rangeSchema), async (c) => {
    const db = connect(c.env);
    const [calendar, s] = await Promise.all([
      publicCalendar(db, Date.now(), c.req.valid('query')),
      loadSettings(db),
    ]);
    // เลือกส่งทีละค่า ไม่ส่งทั้งก้อน เพราะในตั้งค่ามีเลขบัญชี
    return c.json({
      ...calendar,
      prices: {
        cabinPrice: s.cabinPrice,
        campPrice: s.campPrice,
        extraBedPrice: s.extraBedPrice,
        campPeakMinimum: s.campPeakMinimum,
        depositPercent: s.depositPercent,
        depositMinimum: s.depositMinimum,
      },
      campMaxGuests: s.campMaxGuests,
    });
  });

export type PublicApiType = typeof publicApi;
