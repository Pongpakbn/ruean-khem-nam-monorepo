import {
  activityLog,
  bookings,
  itemChecks,
  items,
  nights,
  repairs,
  waterReports,
} from '@rkn/db/schema';
import {
  BOOKING_STATUSES,
  CLEARED_TEXT,
  type ClearText,
  canEdit,
  ERASED_NAME,
  type TextList,
  type TextRow,
  type TextSource,
  todayInThailand,
} from '@rkn/shared';
import { and, eq, isNotNull, isNull, notInArray, type SQL, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import type { Context } from './context.ts';
import { logActivity, runBatch, type Transaction } from './db.ts';
import { AppError } from './http.ts';
import { saveDetails } from './mentions.ts';

/** ส่งขึ้นหน้าจอไม่เกินเท่านี้ มากกว่านี้ให้ค้น */
const MAX_ROWS = 500;

/** ช่องในประวัติที่คนพิมพ์เอง */
const TYPED = ['guestName', 'phone', 'name', 'note', 'reason'];
/** ประวัติที่ข้อความไม่เกี่ยวกับลูกค้า ส่วนสภาพน้ำแสดงจากตารางของมันเอง */
const SKIPPED = ['settings', 'set_holiday', 'remove_holiday', 'water', 'clear_text'];
/** ไม่ใช่ข้อความที่คนพิมพ์ */
const BLANK = sql`('', ${CLEARED_TEXT}, ${ERASED_NAME})`;

const FINISHED = BOOKING_STATUSES.filter((s) => !canEdit(s));
/** ตารางที่มีแค่วันที่ ใช้เที่ยงคืนตามเวลาไทย */
const midnight = (date: AnyPgColumn) =>
  sql`(extract(epoch from ${date}::timestamp at time zone 'Asia/Bangkok') * 1000)::bigint`;
const reportedAt = midnight(repairs.reportedOn);
const closedAt = midnight(nights.night);

/** ทุกข้อความที่ล้างได้ คอลัมน์: source, id, stamp, at, actor, action, booking_id, text */
const allTexts = (today: string) => sql`
  select 'activity' as source, id::text as id, at::text as stamp, at, actor, action, booking_id,
    (select string_agg(part.text, ', ')
      from json_each(${activityLog.detail}) as field (key, value)
      cross join lateral (
        select value #>> '{}' as text where json_typeof(value) = 'string'
        union all
        select value ->> side from unnest(array['from', 'to']) as side where json_typeof(value) = 'object'
      ) as part
      where key in ${TYPED} and part.text not in ${BLANK}) as text
    from ${activityLog} where action not in ${SKIPPED}
  union all
  select 'water', id::text, at::text, at, actor, null, null, note from ${waterReports}
  union all
  select 'booking', id, created_at::text, created_at, null, null, id,
    concat_ws(', ', nullif(note, ''), nullif(cancel_reason, ''))
    from ${bookings} where status in ${FINISHED}
  union all
  select 'repair', id::text, ${reportedAt}::text, ${reportedAt}, null, null, booking_id,
    concat_ws(', ', nullif(title, ${CLEARED_TEXT}), nullif(note, ''))
    from ${repairs} where done_on is not null
  union all
  select 'check', booking_id, at::text, at, actor, null, booking_id,
    (select string_agg(issue ->> 'note', ', ') from jsonb_array_elements(${itemChecks.issues}) as issue
      where issue ->> 'note' <> '')
    from ${itemChecks}
  union all
  select 'item', id::text, created_at::text, created_at, null, null, null, note
    from ${items} where archived_at is not null
  union all
  select 'closure', night::text, ${closedAt}::text, ${closedAt}, null, null, null, closed_reason
    from ${nights} where closed_reason is not null and night < ${today}`;

/** ค้นได้จากข้อความ เลขที่จอง และคนที่พิมพ์ */
export async function listTexts({ db, now }: Context, q = ''): Promise<TextList> {
  const has = (column: SQL) => sql`strpos(lower(coalesce(${column}, '')), lower(${q})) > 0`;
  const { rows } = await db.execute<
    Omit<TextRow, 'at' | 'bookingId'> & Record<string, unknown>
  >(sql`
    select source, id, stamp, at, actor, action, booking_id, text from (${allTexts(todayInThailand(now))}) as texts
    where coalesce(text, '') not in ${BLANK}
      ${q ? sql`and (${has(sql`text`)} or ${has(sql`booking_id`)} or ${has(sql`actor`)})` : sql``}
    order by at desc, id desc limit ${MAX_ROWS + 1}`);
  return {
    rows: rows.slice(0, MAX_ROWS).map(({ booking_id, at, ...row }) => ({
      ...row,
      at: Number(at),
      bookingId: booking_id as string | null,
    })),
    more: rows.length > MAX_ROWS,
  };
}

const cleared = (value: unknown): unknown => {
  if (typeof value === 'string') return value && CLEARED_TEXT;
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cleared(v)]));
};

async function clearActivity(tx: Transaction, where: SQL | undefined): Promise<unknown[]> {
  const rows = await tx
    .select({ id: activityLog.id, detail: activityLog.detail })
    .from(activityLog)
    .where(where);
  await saveDetails(
    tx,
    rows.map(({ id, detail }) => ({
      id,
      // ช่องยังอยู่ครบ จะได้รู้ว่าแก้อะไร และยังไล่ได้ว่าลูกค้าเคยเปลี่ยนชื่อหรือเบอร์ตอนไหน
      detail: Object.fromEntries(
        Object.entries(detail).map(([k, v]) => [k, TYPED.includes(k) ? cleared(v) : v]),
      ),
    })),
  );
  return rows;
}

/** ล้างเฉพาะข้อความ วันที่ ยอดเงิน และชนิดรายการอยู่เหมือนเดิม คืนแถวที่ล้าง ไม่ดูว่ารายการจบแล้วหรือยัง */
const CLEAR: Record<
  TextSource,
  (tx: Transaction, id: string, stamp: number) => Promise<unknown[]>
> = {
  activity: (tx, id, stamp) =>
    clearActivity(tx, and(eq(activityLog.id, Number(id)), eq(activityLog.at, stamp))),
  // บันทึกสภาพน้ำจดข้อความเดียวกันไว้ในประวัติด้วย
  water: async (tx, id, stamp) => {
    await clearActivity(tx, and(eq(activityLog.action, 'water'), eq(activityLog.at, stamp)));
    return tx
      .update(waterReports)
      .set({ note: '' })
      .where(and(eq(waterReports.id, Number(id)), eq(waterReports.at, stamp)))
      .returning({ id: waterReports.id });
  },
  booking: (tx, id, stamp) =>
    tx
      .update(bookings)
      // หน้าจอที่เปิดรายการนี้ค้างไว้จะได้ไม่บันทึกข้อความเดิมทับ
      .set({ note: '', cancelReason: null, version: sql`${bookings.version} + 1` })
      .where(and(eq(bookings.id, id), eq(bookings.createdAt, stamp)))
      .returning({ id: bookings.id }),
  repair: (tx, id, stamp) =>
    tx
      .update(repairs)
      .set({ title: CLEARED_TEXT, note: '' })
      .where(and(eq(repairs.id, Number(id)), sql`${reportedAt} = ${stamp}`))
      .returning({ id: repairs.id }),
  check: (tx, id, stamp) =>
    tx
      .update(itemChecks)
      .set({ issues: withoutNotes })
      .where(and(eq(itemChecks.bookingId, id), eq(itemChecks.at, stamp)))
      .returning({ id: itemChecks.bookingId }),
  item: (tx, id, stamp) =>
    tx
      .update(items)
      .set({ note: '' })
      .where(and(eq(items.id, Number(id)), eq(items.createdAt, stamp)))
      .returning({ id: items.id }),
  // ช่องนี้ว่างไม่ได้ เพราะเป็นตัวบอกว่าคืนนั้นปิดอยู่
  closure: (tx, id, stamp) =>
    tx
      .update(nights)
      .set({ closedReason: CLEARED_TEXT })
      .where(and(eq(nights.night, id), isNotNull(nights.closedReason), sql`${closedAt} = ${stamp}`))
      .returning({ id: nights.night }),
};

/** จำนวนและปัญหาของที่เช็กยังอยู่ หายแค่ข้อความ */
export const withoutNotes = sql`coalesce((select jsonb_agg(issue || '{"note": ""}')
  from jsonb_array_elements(${itemChecks.issues}) issue), '[]')`;

/** รายการที่ยังมีหน้าจอให้แก้ ห้ามล้างจากหน้านี้ */
async function isOpen(tx: Transaction, { source, id }: ClearText, now: number) {
  if (source === 'booking')
    return (
      (await tx.$count(bookings, and(eq(bookings.id, id), notInArray(bookings.status, FINISHED)))) >
      0
    );
  if (source === 'repair')
    return (await tx.$count(repairs, and(eq(repairs.id, Number(id)), isNull(repairs.doneOn)))) > 0;
  if (source === 'item')
    return (await tx.$count(items, and(eq(items.id, Number(id)), isNull(items.archivedAt)))) > 0;
  // วันนี้เป็นต้นไปกดเปิดรับจองแล้วปิดใหม่ในปฏิทินได้
  if (source === 'closure') return id >= todayInThailand(now);
  return false;
}

/**
 * คืน false ถ้าไม่มีรายการนี้แล้ว ตอนลบซ้ำหลังกู้เรียกตรงนี้เลย
 * เพราะข้อมูลที่กู้มาเก่ากว่าตอนล้าง รายการเดียวกันอาจยังไม่จบ
 */
export const clearRow = async (tx: Transaction, { source, id, stamp }: ClearText) =>
  (await CLEAR[source](tx, id, Number(stamp))).length > 0;

/** ล้างแล้วกู้ไม่ได้ จดไว้แค่ว่าล้างรายการไหน ไม่จดข้อความเดิม */
export const clearText = ({ db, user, now }: Context, input: ClearText) =>
  runBatch(db, [
    async (tx) => {
      if ((await isOpen(tx, input, now)) || !(await clearRow(tx, input)))
        throw new AppError('not_found', 'ไม่พบรายการนี้แล้ว เปิดหน้านี้ใหม่');
    },
    logActivity(db, {
      at: now,
      actor: user,
      action: 'clear_text',
      detail: { key: crypto.randomUUID(), ...input },
    }),
  ]);
