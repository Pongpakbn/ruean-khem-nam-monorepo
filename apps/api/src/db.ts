import { nights } from '@rkn/db';
import { DEFAULT_SETTINGS, type Settings, settingsSchema } from '@rkn/shared';
import { inArray, sql } from 'drizzle-orm';
import { type DrizzleD1Database, drizzle } from 'drizzle-orm/d1';
import { AppError } from './http';

export type Db = DrizzleD1Database & { $client: D1Database };
export const connect = (env: Env): Db => drizzle(env.DB);

type Query = { sql: string; params: unknown[] };
type Statement = { toSQL(): Query } | { getQuery(): Query };

/** ปล่อยคืนของรายการที่หมดเวลาโอน ใส่ไว้หน้าคำสั่งอื่นใน batch เดียวกันเสมอ */
export function sweep(db: Db, now: number) {
  const due = sql`status = 'pending_deposit' and hold_expires_at <= ${now}`;
  return [
    db.run(sql`insert into activity_log (at, actor, action, booking_id, detail)
      select ${now}, 'system', 'expire', id, '{}' from bookings where ${due}`),
    db.run(sql`delete from nights where booking_id in (select id from bookings where ${due})`),
    db.run(sql`update bookings set status = 'expired', hold_expires_at = null,
      version = version + 1, updated_at = ${now} where ${due}`),
  ] as const;
}

export const logActivity = (
  db: Db,
  entry: { at: number; actor: string; action: string; bookingId?: string; detail?: object },
) =>
  db.run(sql`insert into activity_log (at, actor, action, booking_id, detail) values
    (${entry.at}, ${entry.actor}, ${entry.action}, ${entry.bookingId ?? null},
     ${JSON.stringify(entry.detail ?? {})})`);

/** กันทุกคืนให้รายการนี้ ชนแม้คืนเดียวฐานข้อมูลจะยกเลิกทั้ง batch */
export const takeNights = (db: Db, bookingId: string, list: string[]) =>
  db.run(sql`insert into nights (night, booking_id)
    select value, ${bookingId} from json_each(${JSON.stringify(list)})`);

export const closeNights = (db: Db, reason: string, list: string[]) =>
  db.run(sql`insert into nights (night, closed_reason)
    select value, ${reason} from json_each(${JSON.stringify(list)})`);

function messagesOf(error: unknown): string {
  const out: string[] = [];
  for (let e = error; e instanceof Error; e = e.cause) out.push(e.message);
  return out.join(' | ');
}

/**
 * D1 รัน batch เป็น transaction เดียว ผิดข้อเดียวถอยทั้งหมด
 * แล้วแปลงกฎของฐานข้อมูลที่ถูกละเมิดเป็นข้อความที่คนอ่านเข้าใจ
 */
export async function runBatch(
  db: Db,
  statements: readonly Statement[],
  wantedNights: string[] = [],
) {
  try {
    // ไม่ใช้ db.batch() เพราะ Drizzle 0.45 ใส่ SQL ที่เขียนเองพร้อมพารามิเตอร์ใน batch ของ D1 ไม่ได้
    await db.$client.batch(
      statements.map((s) => {
        const { sql: text, params } = 'toSQL' in s ? s.toSQL() : s.getQuery();
        return db.$client.prepare(text).bind(...params);
      }),
    );
  } catch (error) {
    const message = messagesOf(error);
    if (message.includes('nights.night')) {
      const taken = await takenAmong(db, wantedNights);
      throw new AppError('night_taken', 'ช่วงวันที่เลือกไม่ว่างแล้ว', { nights: taken });
    }
    if (message.includes('booking_version'))
      throw new AppError('stale', 'รายการนี้เพิ่งถูกแก้ไป เปิดดูใหม่ก่อนแก้อีกครั้ง');
    throw error;
  }
}

async function takenAmong(db: Db, list: string[]): Promise<string[]> {
  if (list.length === 0) return [];
  const rows = await db
    .select({ night: nights.night })
    .from(nights)
    .where(inArray(nights.night, sql`(select value from json_each(${JSON.stringify(list)}))`))
    .orderBy(nights.night);
  return rows.map((r) => r.night);
}

export async function loadSettings(db: Db): Promise<Settings> {
  const rows = await db.all<{ key: string; value: string }>(sql`select key, value from settings`);
  const saved = Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)]));
  return settingsSchema.parse({ ...DEFAULT_SETTINGS, ...saved });
}

export async function loadHolidays(db: Db, from: string, to: string): Promise<Set<string>> {
  const rows = await db.all<{ date: string }>(
    sql`select date from holidays where date >= ${from} and date <= ${to}`,
  );
  return new Set(rows.map((r) => r.date));
}
