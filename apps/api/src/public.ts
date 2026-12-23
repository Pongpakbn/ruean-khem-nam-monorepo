import { rangeSchema, todayInThailand } from '@rkn/shared';
import { sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { publicCalendar } from './calendar.ts';
import { getDb, loadSettings } from './db.ts';
import { sendFile } from './files.ts';
import { onError, valid } from './http.ts';
import { publicSite } from './site.ts';

/** คำสั่งที่เว็บลูกค้าเรียกได้ ตอนนี้อ่านได้อย่างเดียว การจองจากเว็บเปิดใน Phase 5 */
export const publicApi = new Hono()
  .basePath('/api')
  .onError(onError)
  .get('/health', async (c) => {
    await getDb().execute(sql`select 1`);
    return c.json({ ok: true, app: 'public', today: todayInThailand() });
  })
  .get('/site', async (c) => c.json(await publicSite(getDb())))
  .get('/photos/:id', valid('param', z.object({ id: z.uuid() })), (c) =>
    sendFile(getDb(), c.req.valid('param').id, 'public, max-age=3600', true),
  )
  .get('/calendar', valid('query', rangeSchema), async (c) => {
    const db = getDb();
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
