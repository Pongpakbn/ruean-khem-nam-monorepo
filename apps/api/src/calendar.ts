import { bookings, holidays, nights } from '@rkn/db/schema';
import type { AdminCalendar } from '@rkn/shared';
import { and, asc, eq, gte, isNull, lte } from 'drizzle-orm';
import { datesIn } from './bookings.ts';
import type { Context } from './context.ts';
import { closeNights, type Db, expireHolds, logActivity, runBatch, sweep } from './db.ts';
import { AppError } from './http.ts';

type Range = { from: string; to: string };

export async function adminCalendar(
  { db, now }: Context,
  { from, to }: Range,
): Promise<AdminCalendar> {
  await expireHolds(db, now);
  const [taken, holidayRows] = await Promise.all([
    db
      .select({
        night: nights.night,
        closedReason: nights.closedReason,
        bookingId: nights.bookingId,
        guestName: bookings.guestName,
        status: bookings.status,
        // ไม่มีคนจอง drizzle คืนทั้งก้อนเป็น null
        stay: {
          cabin: bookings.cabin,
          extraBeds: bookings.extraBeds,
          campGuests: bookings.campGuests,
          adults: bookings.adults,
          children: bookings.children,
        },
      })
      .from(nights)
      .leftJoin(bookings, eq(bookings.id, nights.bookingId))
      .where(and(gte(nights.night, from), lte(nights.night, to)))
      .orderBy(asc(nights.night)),
    listHolidays(db, { from, to }),
  ]);
  return { nights: taken, holidays: holidayRows };
}

/** สำหรับเว็บลูกค้า บอกแค่คืนไหนไม่ว่าง ไม่บอกว่าใครจองหรือปิดเพราะอะไร */
export async function publicCalendar(db: Db, now: number, { from, to }: Range) {
  await expireHolds(db, now);
  const [taken, holidayRows] = await Promise.all([
    db
      .select({ night: nights.night })
      .from(nights)
      .where(and(gte(nights.night, from), lte(nights.night, to)))
      .orderBy(asc(nights.night)),
    listHolidays(db, { from, to }),
  ]);
  return { unavailable: taken.map((n) => n.night), holidays: holidayRows };
}

export const listHolidays = (db: Db, { from, to }: Range) =>
  db
    .select()
    .from(holidays)
    .where(and(gte(holidays.date, from), lte(holidays.date, to)))
    .orderBy(asc(holidays.date));

const releaseClosures = (db: Db, { from, to }: Range) =>
  db
    .delete(nights)
    .where(and(gte(nights.night, from), lte(nights.night, to), isNull(nights.bookingId)));

export async function closeDays({ db, user, now }: Context, input: Range & { reason: string }) {
  const list = datesIn(input.from, input.to);
  try {
    await runBatch(
      db,
      [
        ...sweep(now),
        releaseClosures(db, input),
        closeNights(input.reason, list),
        logActivity(db, { at: now, actor: user, action: 'close_days', detail: input }),
      ],
      list,
    );
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== 'night_taken') throw error;
    const rows = await db
      .selectDistinct({ id: bookings.id, guestName: bookings.guestName, checkIn: bookings.checkIn })
      .from(nights)
      .innerJoin(bookings, eq(bookings.id, nights.bookingId))
      .where(and(gte(nights.night, input.from), lte(nights.night, input.to)))
      .orderBy(asc(bookings.checkIn));
    throw new AppError('night_taken', 'ช่วงนี้มีคนจองอยู่ เลื่อนหรือยกเลิกการจองก่อนปิดวัน', {
      bookings: rows,
    });
  }
}

export const openDays = ({ db, user, now }: Context, range: Range) =>
  runBatch(db, [
    releaseClosures(db, range),
    logActivity(db, { at: now, actor: user, action: 'open_days', detail: range }),
  ]);
