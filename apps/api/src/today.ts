import { bookings, expenses, itemChecks } from '@rkn/db/schema';
import { addDays, sortToday, type TodayView, todayInThailand } from '@rkn/shared';
import { and, eq, gt, gte, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { listItems, listRepairs } from './assets.ts';
import { present, selectBookings } from './bookings.ts';
import type { Context } from './context.ts';
import { type Db, expireHolds, loadSettings } from './db.ts';
import { webFull } from './guest.ts';
import { listProblems } from './health.ts';
import { getMoney } from './money.ts';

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
  const [rows, settings, checks, items, repairs, missingBill, money, problems] = await Promise.all([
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
          // ยกเลิกไปก่อนเช็กเงิน ไม่มียอดคืนก็ยังต้องเช็ก
          and(eq(bookings.status, 'cancelled'), isNotNull(bookings.slipAt)),
          // โอนหรือแนบสลิปมาหลังหมดเวลา ยังไม่ได้ย้ายวันหรือคืนเงิน
          and(
            eq(bookings.status, 'expired'),
            or(
              gt(bookings.depositPaid, 0),
              isNotNull(bookings.slipAt),
              // เลยเวลาโอนและยังไม่ได้เช็กเงิน ตรงกับ isUncheckedLapse
              and(ne(bookings.source, 'web'), isNotNull(bookings.expiredAt)),
            ),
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
    billOverdue(db, today),
    getMoney(ctx, today.slice(0, 7)),
    listProblems(db),
  ]);
  return {
    date: today,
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
