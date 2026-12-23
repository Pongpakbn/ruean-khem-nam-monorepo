import { activityLog, bookings, customers, holidays, settings } from '@rkn/db/schema';
import {
  bookingActionSchema,
  bookingFilterSchema,
  closureSchema,
  dateSchema,
  editBookingSchema,
  holidaySchema,
  newBookingSchema,
  rangeSchema,
  type Settings,
  settingsUpdateSchema,
  todayInThailand,
} from '@rkn/shared';
import { and, asc, desc, eq, gt, lt, lte, or, sql } from 'drizzle-orm';
import { Hono, type Context as HonoContext } from 'hono';
import { z } from 'zod';
import { type AdminEnv, requireUser } from './auth.ts';
import {
  actOnBooking,
  type Context,
  createBooking,
  editBooking,
  getBooking,
  present,
  selectBookings,
} from './bookings.ts';
import { adminCalendar, closeDays, listHolidays, openDays } from './calendar.ts';
import { expireHolds, getDb, loadSettings, logActivity, runBatch } from './db.ts';
import { onError, valid } from './http.ts';

const context = (c: HonoContext<AdminEnv>): Context => ({
  db: getDb(),
  user: c.var.user,
  now: Date.now(),
});

const listSchema = bookingFilterSchema.extend({
  when: z.enum(['upcoming', 'past']).default('upcoming'),
});
const pageSchema = z.object({ before: z.coerce.number().int().min(1).optional() });

/** คำสั่งของหลังบ้าน ทุกคำสั่งต้องล็อกอินและเก็บประวัติว่าใครทำ */
export const adminApi = new Hono<AdminEnv>()
  .basePath('/admin/api')
  .onError(onError)
  .use(requireUser)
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
                  digits ? sql`strpos(${customers.phone}, ${digits}) > 0` : undefined,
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
    const { db, user, now } = context(c);
    const input = c.req.valid('json');
    const before = await loadSettings(db);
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
      ]);
    return c.json(await loadSettings(db));
  })

  .get('/activity', valid('query', pageSchema), async (c) => {
    const { before } = c.req.valid('query');
    return c.json(
      await getDb()
        .select()
        .from(activityLog)
        .where(before ? lt(activityLog.id, before) : undefined)
        .orderBy(desc(activityLog.id))
        .limit(50),
    );
  });
