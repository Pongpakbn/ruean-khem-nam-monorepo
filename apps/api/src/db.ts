import { activityLog, bookings, holidays, nights } from '@rkn/db/schema';
import { databaseUrl } from '@rkn/db/url';
import { DEFAULT_SETTINGS, type Settings, settingsSchema } from '@rkn/shared';
import { and, eq, gte, inArray, lte, type SQL, type SQLWrapper, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { AppError } from './http.ts';

export type Db = NodePgDatabase;

let database: Db | undefined;

export function getDb(): Db {
  if (database) return database;
  const pool = new pg.Pool({
    connectionString: databaseUrl(),
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
  });
  // ฐานข้อมูลรีสตาร์ตแล้วการเชื่อมต่อที่ว่างอยู่หลุด ถ้าไม่รับไว้ทั้งเว็บจะล่ม
  pool.on('error', (error) => console.error('การเชื่อมต่อฐานข้อมูลหลุด', error.message));
  // ตัวที่กำลังทำงานอยู่ pool ไม่ได้รับไว้ให้ คำขอนั้นได้ error จากคำสั่งที่ค้างอยู่แล้ว
  pool.on('connect', (client) => client.on('error', () => {}));
  database = drizzle(pool);
  return database;
}

/** ปล่อยคืนของรายการที่หมดเวลาโอน ใส่ไว้หน้าคำสั่งอื่นใน batch เดียวกันเสมอ */
export function sweep(now: number): SQL[] {
  const due = sql`status = 'pending_deposit' and hold_expires_at <= ${now}`;
  return [
    sql`insert into activity_log (at, actor, action, booking_id, detail)
      select ${now}::bigint, 'system', 'expire', id, '{}'::json from bookings where ${due}`,
    sql`delete from nights where booking_id in (select id from bookings where ${due})`,
    sql`update bookings set status = 'expired', expired_at = hold_expires_at, hold_expires_at = null,
      version = version + 1, updated_at = ${now} where ${due}`,
  ];
}

export const logActivity = (
  db: Pick<Db, 'insert'>,
  { detail = {}, ...entry }: Omit<typeof activityLog.$inferInsert, 'detail'> & { detail?: object },
) => db.insert(activityLog).values({ ...entry, detail: detail as Record<string, unknown> });

const eachNight = (list: string[]) => sql`unnest(${sql.param(list)}::date[])`;

/** กันทุกคืนให้รายการนี้ ชนแม้คืนเดียวฐานข้อมูลจะยกเลิกทั้ง batch */
export const takeNights = (bookingId: string, list: string[]) =>
  sql`insert into nights (night, booking_id) select ${eachNight(list)}, ${bookingId}`;

export const closeNights = (reason: string, list: string[]) =>
  sql`insert into nights (night, closed_reason) select ${eachNight(list)}, ${reason}`;

/** ชื่อกฎของฐานข้อมูลที่ถูกละเมิด */
function violated(error: unknown): string | undefined {
  for (let e = error; e instanceof Error; e = e.cause)
    if (e instanceof pg.DatabaseError) return e.constraint;
}

/** กฎอื่นที่ผู้ใช้ทำผิดได้ */
const RULES: Record<string, string> = {
  customers_phone_unique: 'เบอร์นี้เป็นของลูกค้าอีกคนแล้ว',
  item_checks_pkey: 'การจองนี้เช็กของไปแล้ว',
  bookings_web_open: 'ลูกค้าคนนี้มีการจองบนเว็บที่ยังไม่จบอยู่แล้ว จัดการรายการนั้นก่อน',
};

export const bookingChanged = () => new AppError('stale', 'รายการนี้เพิ่งถูกแก้ไป เปิดดูใหม่ก่อนแก้อีกครั้ง');

export type Transaction = Parameters<Parameters<Db['transaction']>[0]>[0];
/** ด่านที่ต้องตรวจหลังได้คิวเขียนแล้ว ตรวจก่อนหน้านั้นคนที่กดพร้อมกันจะหลุดไปได้ โยน AppError ถ้าไม่ผ่าน */
export type Guard = (tx: Transaction) => Promise<void>;

/** เลขอะไรก็ได้ ขอให้ทุกการเขียนใช้เลขเดียวกัน */
export const WRITE_LOCK = 4141;

/**
 * รันทุกคำสั่งใน transaction เดียว ผิดข้อเดียวถอยทั้งหมด
 * แล้วแปลงกฎของฐานข้อมูลที่ถูกละเมิดเป็นข้อความที่คนอ่านเข้าใจ
 *
 * การเขียนเข้าทีละรายการ (ล็อกปล่อยเองเมื่อจบ) เพื่อไม่ให้สองรายการรอกันค้าง
 * และไม่ให้บันทึก "หมดเวลา" ซ้ำ งานขนาดนี้ไม่ช้าลง
 */
export async function runBatch(
  db: Db,
  statements: readonly (SQLWrapper | Guard)[],
  wantedNights: string[] = [],
) {
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${WRITE_LOCK})`);
      for (const s of statements) await (typeof s === 'function' ? s(tx) : tx.execute(s));
    });
  } catch (error) {
    const rule = violated(error);
    if (rule === 'nights_pkey') {
      const taken = await takenAmong(db, wantedNights);
      throw new AppError('night_taken', 'ช่วงวันที่เลือกไม่ว่างแล้ว', { nights: taken });
    }
    if (rule === 'booking_version') throw bookingChanged();
    if (rule === 'item_quantity')
      throw new AppError('stale', 'จำนวนของเพิ่งเปลี่ยน ปิดแล้วเปิดดูใหม่ก่อนแก้อีกครั้ง');
    if (rule && RULES[rule]) throw new AppError('not_allowed', RULES[rule]);
    throw error;
  }
}

/** ใช้ก่อนอ่าน ถ้าไม่มีรายการหมดเวลาก็ไม่ต้องไปต่อคิวเขียน */
export async function expireHolds(db: Db, now: number) {
  const [due] = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.status, 'pending_deposit'), lte(bookings.holdExpiresAt, now)))
    .limit(1);
  if (due) await runBatch(db, sweep(now));
}

export async function takenAmong(db: Db, list: string[]): Promise<string[]> {
  if (list.length === 0) return [];
  const rows = await db
    .select({ night: nights.night })
    .from(nights)
    .where(inArray(nights.night, list))
    .orderBy(nights.night);
  return rows.map((r) => r.night);
}

export async function loadSettings(db: Db): Promise<Settings> {
  // อ่านตรงจาก pg เพราะ Drizzle แปลง jsonb ที่เป็นข้อความซ้ำอีกรอบ เลขบัญชีล้วนจะกลายเป็นตัวเลข
  const { rows } = await db.execute<{ key: string; value: unknown }>(
    sql`select key, value from settings`,
  );
  const saved = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  // ข้ามค่าที่ไม่รู้จัก ถอยกลับไปใช้โปรแกรมรุ่นก่อนแล้วเจอค่าของรุ่นใหม่ ระบบต้องยังจองได้
  return settingsSchema.strip().parse({ ...DEFAULT_SETTINGS, ...saved });
}

export async function loadHolidays(db: Db, from: string, to: string): Promise<Set<string>> {
  const rows = await db
    .select({ date: holidays.date })
    .from(holidays)
    .where(and(gte(holidays.date, from), lte(holidays.date, to)));
  return new Set(rows.map((r) => r.date));
}
