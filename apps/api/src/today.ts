import { bookings, expenses, itemChecks, waterReports } from '@rkn/db/schema';
import {
  addDays,
  sortToday,
  type TodayView,
  todayInThailand,
  type WaterInput,
  type WaterReport,
} from '@rkn/shared';
import { and, desc, eq, gt, gte, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { listItems, listRepairs } from './assets.ts';
import { present, selectBookings } from './bookings.ts';
import type { Context } from './context.ts';
import { type Db, expireHolds, loadSettings, logActivity, runBatch } from './db.ts';
import { webFull } from './guest.ts';
import { listProblems } from './health.ts';
import { getMoney } from './money.ts';

export async function latestWater(db: Db): Promise<WaterReport | null> {
  const [row] = await db
    .select({
      at: waterReports.at,
      actor: waterReports.actor,
      level: waterReports.level,
      note: waterReports.note,
    })
    .from(waterReports)
    .orderBy(desc(waterReports.id))
    .limit(1);
  return row ?? null;
}

export const reportWater = ({ db, user, now }: Context, input: WaterInput) =>
  runBatch(db, [
    db.insert(waterReports).values({ ...input, at: now, actor: user }),
    logActivity(db, { at: now, actor: user, action: 'water', detail: input }),
  ]);

/** มีคนพักมาเกิน 35 วันโดยไม่มีรายจ่ายค่าไฟเลย */
async function billOverdue(db: Db, today: string) {
  const { rows } = await db.execute<{ since: string | null }>(sql`
    select coalesce(
      (select max(${expenses.spentOn}) from ${expenses} where ${expenses.category} = 'electricity'),
      (select min(${bookings.checkIn}) from ${bookings}
        where ${bookings.status} in ('checked_in', 'checked_out'))
    )::text as since`);
  const since = rows[0]?.since;
  return !!since && since < addDays(today, -35);
}

export async function getToday(ctx: Context): Promise<TodayView> {
  const { db, now } = ctx;
  const today = todayInThailand(now);
  await expireHolds(db, now);
  const [rows, settings, checks, items, repairs, water, missingBill, money, problems] =
    await Promise.all([
      selectBookings(db)
        .where(
          or(
            inArray(bookings.status, [
              'pending_deposit',
              'pending_review',
              'confirmed',
              'checked_in',
            ]),
            and(sql`${bookings.refundDue} > 0`, isNull(bookings.refundedOn)),
            eq(bookings.status, 'checked_out'),
            // โอนหรือแนบสลิปมาหลังหมดเวลา ยังไม่ได้ย้ายวันหรือคืนเงิน
            and(
              eq(bookings.status, 'expired'),
              or(gt(bookings.depositPaid, 0), isNotNull(bookings.slipAt)),
            ),
          ),
        )
        .orderBy(bookings.checkIn),
      loadSettings(db),
      db
        .select({ id: itemChecks.bookingId })
        .from(itemChecks)
        .where(gte(itemChecks.at, now - 60 * 86_400_000)),
      listItems(db),
      listRepairs(db, true),
      latestWater(db),
      billOverdue(db, today),
      getMoney(ctx, today.slice(0, 7)),
      listProblems(db),
    ]);
  return {
    date: today,
    water,
    ...sortToday(
      rows.map((b) => present(b, settings, now)),
      today,
      { checked: new Set(checks.map((c) => c.id)), hasChecklist: items.some((i) => i.inCheck) },
    ),
    repairs,
    missingBill,
    webFull: await webFull(db, settings),
    problems,
    month: money.report,
  };
}
