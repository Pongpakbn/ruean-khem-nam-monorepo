import { activityLog, bookings, files, holidays, settings, sitePhotos } from '@rkn/db/schema';
import {
  addMonths,
  bookingActionSchema,
  bookingFilterSchema,
  checkSchema,
  clearTextSchema,
  closureSchema,
  customerEditSchema,
  dateSchema,
  editBookingSchema,
  eraseCustomerSchema,
  expenseSchema,
  holidaySchema,
  itemEditSchema,
  itemSchema,
  missingForWeb,
  monthSchema,
  newBookingSchema,
  rangeSchema,
  repairDoneSchema,
  repairSchema,
  type Settings,
  settingsUpdateSchema,
  todayInThailand,
} from '@rkn/shared';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  lt,
  lte,
  max,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import {
  addItem,
  addRepair,
  archiveItem,
  checkStay,
  editItem,
  finishRepair,
  listItems,
  listRepairs,
  removeRepair,
} from './assets.ts';
import { type AdminEnv, requireUser } from './auth.ts';
import {
  actOnBooking,
  attachSlip,
  createBooking,
  editBooking,
  fillExtraBedPrice,
  getBooking,
  present,
  removeSlip,
  selectBookings,
} from './bookings.ts';
import { adminCalendar, closeDays, listHolidays, openDays } from './calendar.ts';
import { clearText, listTexts } from './clear-text.ts';
import { context } from './context.ts';
import { editCustomer, getCustomer, listCustomers } from './customers.ts';
import { expireHolds, getDb, loadSettings, logActivity, runBatch } from './db.ts';
import { eraseCustomer, oldCustomers } from './erase.ts';
import { syncErasedList } from './erased-list.ts';
import { readImage, saveFile, sendFile } from './files.ts';
import { botCheckState } from './guest.ts';
import { AppError, onError, valid } from './http.ts';
import { lineQuota, lineReady, sendLine } from './line.ts';
import { addExpense, editExpense, getMoney, removeExpense } from './money.ts';
import { WEB_ACTOR } from './public.ts';
import { listPhotos } from './site.ts';
import { getToday } from './today.ts';
import { shownPhone } from './unknown-phone.ts';

const listSchema = bookingFilterSchema.extend({
  when: z.enum(['upcoming', 'past']).default('upcoming'),
});
const idParam = z.object({ id: z.coerce.number().int().min(1) });
/** เลขรายชื่อที่เลือกว่าเป็นคนเดียวกัน คั่นด้วยจุลภาค */
const sameSchema = z.object({
  same: z
    .string()
    .regex(/^(\d{1,9}(,\d{1,9})*)?$/)
    .default('')
    .transform((text) => text.split(',').filter(Boolean).map(Number)),
});
const fileParam = z.object({ id: z.uuid() });
const photosSchema = z
  .array(z.strictObject({ id: z.uuid(), caption: z.string().trim().max(200) }))
  .max(40)
  .refine((l) => new Set(l.map((p) => p.id)).size === l.length, 'มีรูปซ้ำ');
const activitySchema = z.object({ year: z.coerce.number().int().min(2000).max(9999).optional() });
/** ปีของประวัตินับตามเวลาไทย */
const yearStart = (year: number) => Date.parse(`${year}-01-01T00:00:00+07:00`);

/** คำสั่งของหลังบ้าน ทุกคำสั่งต้องล็อกอินและเก็บประวัติว่าใครทำ */
export const adminApi = new Hono<AdminEnv>()
  .basePath('/admin/api')
  .onError(onError)
  .use(requireUser)
  // หน้าจอย่อรูปก่อนส่งอยู่แล้ว ปกติไม่ถึง 1 MB
  .use(
    bodyLimit({
      maxSize: 4 * 1024 * 1024,
      onError: () => {
        throw new AppError('invalid', 'รูปใหญ่เกิน 4 MB');
      },
    }),
  )
  .get('/health', async (c) => {
    await getDb().execute(sql`select 1`);
    return c.json({ ok: true, app: 'admin', today: todayInThailand(), user: c.var.user });
  })

  .get('/calendar', valid('query', rangeSchema), async (c) =>
    c.json(await adminCalendar(context(c), c.req.valid('query'))),
  )
  .post('/closures', valid('json', closureSchema), async (c) => {
    await closeDays(context(c), c.req.valid('json'));
    return c.json({ ok: true });
  })
  .delete('/closures', valid('query', rangeSchema), async (c) => {
    await openDays(context(c), c.req.valid('query'));
    return c.json({ ok: true });
  })

  .get('/holidays', valid('query', rangeSchema), async (c) =>
    c.json(await listHolidays(getDb(), c.req.valid('query'))),
  )
  .put('/holidays', valid('json', holidaySchema), async (c) => {
    const { db, user, now } = context(c);
    const input = c.req.valid('json');
    await runBatch(db, [
      db
        .insert(holidays)
        .values(input)
        .onConflictDoUpdate({ target: holidays.date, set: { name: input.name } }),
      logActivity(db, { at: now, actor: user, action: 'set_holiday', detail: input }),
    ]);
    return c.json({ ok: true });
  })
  .delete('/holidays/:date', valid('param', z.object({ date: dateSchema })), async (c) => {
    const { db, user, now } = context(c);
    const { date } = c.req.valid('param');
    await runBatch(db, [
      db.delete(holidays).where(eq(holidays.date, date)),
      logActivity(db, { at: now, actor: user, action: 'remove_holiday', detail: { date } }),
    ]);
    return c.json({ ok: true });
  })

  .get('/bookings', valid('query', listSchema), async (c) => {
    const { db, now } = context(c);
    const { status, q, when } = c.req.valid('query');
    const today = todayInThailand(now);
    await expireHolds(db, now);
    // มีตัวอักษรปนคือชื่อหรือเลขที่จอง ไม่เอาตัวเลขข้างในไปค้นเบอร์
    const digits = q && /^[\d\s+-]+$/.test(q) ? q.replace(/\D/g, '') : '';
    const [rows, saved] = await Promise.all([
      selectBookings(db)
        .where(
          and(
            when === 'upcoming' ? gt(bookings.checkOut, today) : lte(bookings.checkOut, today),
            status ? eq(bookings.status, status) : undefined,
            q
              ? or(
                  sql`strpos(lower(${bookings.guestName}), lower(${q})) > 0`,
                  sql`strpos(lower(${bookings.id}), lower(${q})) > 0`,
                  digits ? sql`strpos(${shownPhone}, ${digits}) > 0` : undefined,
                )
              : undefined,
          ),
        )
        .orderBy(when === 'upcoming' ? asc(bookings.checkIn) : desc(bookings.checkIn))
        .limit(200),
      loadSettings(db),
    ]);
    return c.json(rows.map((b) => present(b, saved, now)));
  })
  .post('/bookings', valid('json', newBookingSchema), async (c) =>
    c.json(await createBooking(context(c), c.req.valid('json')), 201),
  )
  .get('/bookings/:id', async (c) => c.json(await getBooking(context(c), c.req.param('id'))))
  .patch('/bookings/:id', valid('json', editBookingSchema), async (c) =>
    c.json(await editBooking(context(c), c.req.param('id'), c.req.valid('json'))),
  )
  .post('/bookings/:id/actions', valid('json', bookingActionSchema), async (c) =>
    c.json(await actOnBooking(context(c), c.req.param('id'), c.req.valid('json'))),
  )

  .get('/settings', async (c) => c.json(await loadSettings(getDb())))
  .patch('/settings', valid('json', settingsUpdateSchema), async (c) => {
    const ctx = context(c);
    const { db, user, now } = ctx;
    const input = c.req.valid('json');
    const before = await loadSettings(db);
    const after = { ...before, ...input };
    const missing = missingForWeb(after)[0];
    if (after.webBooking && missing)
      throw new AppError(
        'invalid',
        before.webBooking
          ? 'เปิดรับจองบนเว็บอยู่ ปิดก่อนแล้วค่อยลบบัญชีรับโอนหรือจำนวนคนสูงสุดของลาน'
          : 'ใส่บัญชีรับโอนและจำนวนคนสูงสุดของลานก่อนเปิดรับจองบนเว็บ',
        { field: missing },
      );
    // ดูเฉพาะตอนสั่งเปิด เปิดค้างอยู่แล้วกุญแจหายต้องยังแก้ราคาหรือปิดสวิตช์ได้ ส่วนการจองจริงกันไว้อีกชั้น
    if (input.webBooking && botCheckState() === 'missing')
      throw new AppError('invalid', 'ตั้งค่าตัวกันบอต (Turnstile) ในไฟล์ .env ก่อนเปิดรับจองบนเว็บ', {
        field: 'webBooking',
      });
    const changed = (Object.keys(input) as (keyof Settings)[]).filter(
      (k) => input[k] !== undefined && input[k] !== before[k],
    );
    if (changed.length > 0)
      await runBatch(db, [
        logActivity(db, {
          at: now,
          actor: user,
          action: 'settings',
          detail: Object.fromEntries(changed.map((k) => [k, { from: before[k], to: input[k] }])),
        }),
        ...changed.map((key) => {
          const value = sql`${JSON.stringify(input[key])}::jsonb`;
          return db
            .insert(settings)
            .values({ key, value })
            .onConflictDoUpdate({ target: settings.key, set: { value } });
        }),
        ...(typeof input.extraBedPrice === 'number'
          ? await fillExtraBedPrice(ctx, input.extraBedPrice)
          : []),
      ]);
    return c.json(await loadSettings(db));
  })
  .get('/bot-check', (c) => c.json({ state: botCheckState() }))

  .get('/today', async (c) => c.json(await getToday(context(c))))
  .post('/bookings/:id/slips', async (c) =>
    c.json(await attachSlip(context(c), c.req.param('id'), await readImage(c)), 201),
  )
  .delete('/bookings/:id/slips/:file', async (c) =>
    c.json(await removeSlip(context(c), c.req.param('id'), c.req.param('file'))),
  )
  .post('/bookings/:id/check', valid('json', checkSchema), async (c) => {
    await checkStay(context(c), c.req.param('id'), c.req.valid('json'));
    return c.json({ ok: true });
  })

  .post('/files', valid('query', z.object({ kind: z.enum(['bill', 'item', 'site']) })), async (c) =>
    c.json(await saveFile(context(c), c.req.valid('query').kind, await readImage(c)), 201),
  )
  .get('/files/:id', valid('param', fileParam), (c) =>
    sendFile(getDb(), c.req.valid('param').id, 'private, max-age=86400'),
  )

  .get(
    '/customers',
    valid('query', z.object({ q: z.string().trim().max(100).optional() })),
    async (c) => c.json(await listCustomers(context(c), c.req.valid('query').q)),
  )
  .get('/customers/:id', valid('param', idParam), async (c) =>
    c.json(await getCustomer(context(c), c.req.valid('param').id)),
  )
  .put('/customers/:id', valid('param', idParam), valid('json', customerEditSchema), async (c) =>
    c.json(await editCustomer(context(c), c.req.valid('param').id, c.req.valid('json'))),
  )
  .get('/customers/:id/old', valid('param', idParam), valid('query', sameSchema), async (c) =>
    c.json(await oldCustomers(getDb(), c.req.valid('param').id, c.req.valid('query').same)),
  )
  .post(
    '/customers/:id/erase',
    valid('param', idParam),
    valid('json', eraseCustomerSchema),
    async (c) => {
      const ctx = context(c);
      await eraseCustomer(ctx, c.req.valid('param').id, c.req.valid('json'));
      const { listed } = await syncErasedList(ctx.db, ctx.now);
      return c.json({ ok: true, listed });
    },
  )

  .get(
    '/texts',
    valid('query', z.object({ q: z.string().trim().max(100).optional() })),
    async (c) => c.json(await listTexts(context(c), c.req.valid('query').q)),
  )
  .post('/texts/clear', valid('json', clearTextSchema), async (c) => {
    const ctx = context(c);
    await clearText(ctx, c.req.valid('json'));
    const { listed } = await syncErasedList(ctx.db, ctx.now);
    return c.json({ ok: true, listed });
  })

  .get('/money', valid('query', z.object({ month: monthSchema })), async (c) =>
    c.json(await getMoney(context(c), c.req.valid('query').month)),
  )
  .post('/expenses', valid('json', expenseSchema), async (c) => {
    await addExpense(context(c), c.req.valid('json'));
    return c.json({ ok: true }, 201);
  })
  .put('/expenses/:id', valid('param', idParam), valid('json', expenseSchema), async (c) => {
    await editExpense(context(c), c.req.valid('param').id, c.req.valid('json'));
    return c.json({ ok: true });
  })
  .delete('/expenses/:id', valid('param', idParam), async (c) => {
    await removeExpense(context(c), c.req.valid('param').id);
    return c.json({ ok: true });
  })

  .get('/items', async (c) => c.json(await listItems(getDb())))
  .post('/items', valid('json', itemSchema), async (c) => {
    await addItem(context(c), c.req.valid('json'));
    return c.json({ ok: true }, 201);
  })
  .put('/items/:id', valid('param', idParam), valid('json', itemEditSchema), async (c) => {
    await editItem(context(c), c.req.valid('param').id, c.req.valid('json'));
    return c.json({ ok: true });
  })
  .delete('/items/:id', valid('param', idParam), async (c) => {
    await archiveItem(context(c), c.req.valid('param').id);
    return c.json({ ok: true });
  })
  .get('/repairs', async (c) => c.json(await listRepairs(getDb())))
  .post('/repairs', valid('json', repairSchema), async (c) => {
    await addRepair(context(c), c.req.valid('json'));
    return c.json({ ok: true }, 201);
  })
  .post(
    '/repairs/:id/done',
    valid('param', idParam),
    valid('json', repairDoneSchema),
    async (c) => {
      await finishRepair(context(c), c.req.valid('param').id, c.req.valid('json').cost);
      return c.json({ ok: true });
    },
  )
  .delete('/repairs/:id', valid('param', idParam), async (c) => {
    await removeRepair(context(c), c.req.valid('param').id);
    return c.json({ ok: true });
  })

  .get('/line', async (c) => c.json({ ready: lineReady(), quota: await lineQuota() }))
  .post('/line/test', valid('json', z.strictObject({})), async (c) => {
    await sendLine(getDb(), 'ทดสอบจากหลังบ้านเรือนเข็มน้ำ ต่อ LINE ได้แล้ว');
    return c.json({ ok: true });
  })
  .get('/people', async (c) =>
    c.json(
      await getDb()
        .select({
          actor: activityLog.actor,
          lastAt: sql<number>`${max(activityLog.at)}`.mapWith(Number),
        })
        .from(activityLog)
        .where(notInArray(activityLog.actor, ['system', WEB_ACTOR]))
        .groupBy(activityLog.actor)
        .orderBy(desc(max(activityLog.at))),
    ),
  )
  .get('/photos', async (c) => c.json(await listPhotos(getDb())))
  // ส่งทั้งรายการตามลำดับ ใช้คำสั่งเดียวทั้งเพิ่ม เอาออก สลับ และแก้คำบรรยาย
  .put('/photos', valid('json', photosSchema), async (c) => {
    const { db, user, now } = context(c);
    const list = c.req.valid('json');
    if (list.length > 0) {
      const ids = list.map((p) => p.id);
      const known = await db
        .select({ id: files.id })
        .from(files)
        .where(and(inArray(files.id, ids), eq(files.kind, 'site')));
      if (known.length !== list.length) throw new AppError('not_found', 'มีรูปที่หาไม่พบ');
    }
    await runBatch(db, [
      db.delete(sitePhotos),
      ...list.map((p, position) =>
        db.insert(sitePhotos).values({ fileId: p.id, caption: p.caption, position }),
      ),
      logActivity(db, {
        at: now,
        actor: user,
        action: 'site_photos',
        detail: { count: list.length },
      }),
    ]);
    return c.json(await listPhotos(db));
  })

  // ระบุปีได้ทั้งปี ไม่ระบุได้ 50 รายการล่าสุด
  .get('/activity', valid('query', activitySchema), async (c) => {
    const { year } = c.req.valid('query');
    const rows = getDb()
      .select()
      .from(activityLog)
      .where(
        year
          ? and(gte(activityLog.at, yearStart(year)), lt(activityLog.at, yearStart(year + 1)))
          : undefined,
      )
      .orderBy(desc(activityLog.id));
    return c.json(await (year ? rows : rows.limit(50)));
  })

  /** เดือนที่เลือกดูบันทึกการใช้งานได้ (YYYY-MM) ใหม่สุดก่อน */
  .get('/activity/months', async (c) => {
    const [first] = await getDb()
      .select({ at: activityLog.at })
      .from(activityLog)
      .orderBy(asc(activityLog.id))
      .limit(1);
    const monthOf = (at: number) => todayInThailand(at).slice(0, 7);
    const last = monthOf(context(c).now);
    const from = first ? monthOf(first.at) : last;
    const months: string[] = [];
    for (let m = last; m >= from; m = addMonths(`${m}-01`, -1).slice(0, 7)) months.push(m);
    return c.json(months);
  });
