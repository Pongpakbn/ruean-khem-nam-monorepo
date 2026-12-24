import { rangeSchema, todayInThailand, webBookingSchema, webStaySchema } from '@rkn/shared';
import { sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { publicCalendar } from './calendar.ts';
import type { Context } from './context.ts';
import { getDb } from './db.ts';
import { readImage, sendFile } from './files.ts';
import { attachGuestSlip, bookedWith, bookFromWeb, quoteStay, viewBooking } from './guest.ts';
import { AppError, onError, valid } from './http.ts';
import { limitRate } from './limits.ts';
import { publicSite } from './site.ts';

/** ชื่อผู้ทำในประวัติ เมื่อลูกค้าทำเองจากเว็บ */
export const WEB_ACTOR = 'web';
const context = (): Context => ({ db: getDb(), user: WEB_ACTOR, now: Date.now() });

const maxBody = (maxSize: number, message: string) =>
  bodyLimit({
    maxSize,
    onError: () => {
      throw new AppError('invalid', message);
    },
  });
const smallBody = maxBody(16 * 1024, 'ข้อมูลยาวเกินไป');
const slipBody = maxBody(4 * 1024 * 1024, 'รูปใหญ่เกิน 4 MB');
const tokenParam = z.object({ token: z.string().regex(/^[\w-]{32}$/, 'ไม่พบการจองนี้') });

/** คำสั่งที่เว็บลูกค้าเรียกได้ ลูกค้าไม่ต้องล็อกอิน จึงเห็นและแก้ได้เฉพาะการจองที่มีลิงก์ */
export const publicApi = new Hono()
  .basePath('/api')
  .onError(onError)
  .get('/health', async (c) => {
    await getDb().execute(sql`select 1`);
    return c.json({ ok: true, app: 'public', today: todayInThailand() });
  })
  .get('/site', async (c) => c.json(await publicSite(context())))
  .get('/photos/:id', valid('param', z.object({ id: z.uuid() })), (c) =>
    sendFile(getDb(), c.req.valid('param').id, 'public, max-age=3600', true),
  )
  .get('/calendar', valid('query', rangeSchema), async (c) =>
    c.json(await publicCalendar(getDb(), Date.now(), c.req.valid('query'))),
  )
  .post('/quote', smallBody, valid('json', webStaySchema), async (c) => {
    const ctx = context();
    limitRate(c, 'quote', ctx.now);
    return c.json(await quoteStay(ctx, c.req.valid('json')));
  })
  .post('/bookings', smallBody, valid('json', webBookingSchema), async (c) => {
    const ctx = context();
    const input = c.req.valid('json');
    // ส่งซ้ำเพราะเน็ตหลุดไม่นับเป็นการจองใหม่
    const same = await bookedWith(ctx.db, input.requestKey);
    if (same) return c.json(same, 201);
    limitRate(c, 'book', ctx.now);
    return c.json(await bookFromWeb(ctx, input), 201);
  })
  .get('/bookings/:token', valid('param', tokenParam), async (c) =>
    c.json(await viewBooking(context(), c.req.valid('param').token), 200, {
      'cache-control': 'no-store',
    }),
  )
  .post('/bookings/:token/slips', slipBody, valid('param', tokenParam), async (c) => {
    // นับเวลาตั้งแต่เริ่มส่ง เน็ตช้าแล้วรูปมาถึงหลังหมดเวลาไม่ใช่ความผิดลูกค้า
    const ctx = context();
    limitRate(c, 'slip', ctx.now);
    return c.json(await attachGuestSlip(ctx, c.req.valid('param').token, await readImage(c)), 201);
  });
