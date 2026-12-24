import { bookings, expenses, itemChecks, items, repairs } from '@rkn/db/schema';
import {
  type CheckInput,
  type Item,
  type ItemEdit,
  type ItemInput,
  type Repair,
  type RepairInput,
  todayInThailand,
} from '@rkn/shared';
import { and, asc, desc, eq, getTableColumns, isNull, sql } from 'drizzle-orm';
import { notErased } from './bookings.ts';
import type { Context } from './context.ts';
import { type Db, logActivity, runBatch } from './db.ts';
import { AppError } from './http.ts';

const { archivedAt, createdAt, kind, lowAt, ...itemColumns } = getTableColumns(items);
/** ของใช้หมดไปที่เคยลงไว้ยังอยู่ในฐานข้อมูล แต่ไม่นับเป็นทรัพย์สิน */
const current = and(isNull(items.archivedAt), eq(items.kind, 'asset'));

export const listItems = (db: Db): Promise<Item[]> =>
  db
    .select(itemColumns)
    .from(items)
    .where(current)
    .orderBy(asc(items.location), asc(items.name), asc(items.id));

async function findItem(db: Db, id: number): Promise<Item> {
  const [row] = await db
    .select(itemColumns)
    .from(items)
    .where(and(eq(items.id, id), current));
  if (!row) throw new AppError('not_found', 'ไม่พบของชิ้นนี้');
  return row;
}

export const addItem = ({ db, user, now }: Context, input: ItemInput) =>
  runBatch(db, [
    db.insert(items).values({ ...input, createdAt: now }),
    logActivity(db, { at: now, actor: user, action: 'add_item', detail: { name: input.name } }),
  ]);

/**
 * ไม่ได้แก้จำนวนก็ไม่แตะยอด ยอดล่าสุดจึงอยู่ครบ
 * แก้จำนวนแต่ยอดเปลี่ยนไปจากที่เห็นแล้ว จำนวนจะกลายเป็น -1 ซึ่งผิดกฎของตาราง ทั้ง batch จึงถูกยกเลิก
 */
export async function editItem(
  { db, user, now }: Context,
  id: number,
  { seenQuantity, quantity: wanted, ...input }: ItemEdit,
) {
  await findItem(db, id);
  const counted = wanted !== seenQuantity;
  const quantity = counted ? { quantity: { from: seenQuantity, to: wanted } } : {};
  await runBatch(db, [
    db
      .update(items)
      .set({
        ...input,
        ...(counted && {
          quantity: sql`case when ${items.quantity} = ${seenQuantity}::int then ${wanted}::int else -1 end`,
        }),
      })
      .where(eq(items.id, id)),
    logActivity(db, {
      at: now,
      actor: user,
      action: 'edit_item',
      detail: { name: input.name, ...quantity },
    }),
  ]);
}

const addQuantity = (db: Db, id: number, by: number) =>
  db
    .update(items)
    .set({ quantity: sql`greatest(0, ${items.quantity} + ${by}::int)` })
    .where(eq(items.id, id));

export async function archiveItem({ db, user, now }: Context, id: number) {
  const item = await findItem(db, id);
  await runBatch(db, [
    db.update(items).set({ archivedAt: now }).where(eq(items.id, id)),
    logActivity(db, { at: now, actor: user, action: 'remove_item', detail: { name: item.name } }),
  ]);
}

/** ของหายหักจำนวนออก ของเสียเปิดงานซ่อมให้ ทั้งคู่ผูกกับการจองนี้ */
export async function checkStay(ctx: Context, bookingId: string, { issues }: CheckInput) {
  const { db, user, now } = ctx;
  const [b] = await db
    .select({ status: bookings.status })
    .from(bookings)
    .where(eq(bookings.id, bookingId));
  if (!b) throw new AppError('not_found', 'ไม่พบการจองนี้');
  if (b.status !== 'checked_out') throw new AppError('not_allowed', 'เช็กของได้หลังกดว่าลูกค้าออกแล้ว');
  const known = new Map((await listItems(db)).map((i) => [i.id, i]));
  const found = issues.map((i) => {
    const item = known.get(i.itemId);
    if (!item) throw new AppError('not_found', 'มีของที่ถูกเอาออกไปแล้ว เปิดหน้านี้ใหม่');
    if (i.quantity > item.quantity)
      throw new AppError('invalid', `${item.name} มีอยู่ ${item.quantity}`);
    return { ...i, name: item.name };
  });
  await runBatch(db, [
    notErased(bookingId),
    db.insert(itemChecks).values({ bookingId, at: now, actor: user, issues: found }),
    ...found.map((i) =>
      i.problem === 'missing'
        ? addQuantity(db, i.itemId, -i.quantity)
        : db.insert(repairs).values({
            itemId: i.itemId,
            bookingId,
            title: `${i.name} เสีย ${i.quantity}`,
            note: i.note,
            reportedOn: todayInThailand(now),
          }),
    ),
    logActivity(db, {
      at: now,
      actor: user,
      action: 'check_items',
      bookingId,
      detail: {
        issues: found.map((i) => ({ name: i.name, problem: i.problem, count: i.quantity })),
      },
    }),
  ]);
}

export async function listRepairs(db: Db, openOnly = false): Promise<Repair[]> {
  return db
    .select({
      ...getTableColumns(repairs),
      cost: sql<number>`coalesce(sum(${expenses.amount}), 0)::int`,
    })
    .from(repairs)
    .leftJoin(expenses, eq(expenses.repairId, repairs.id))
    .where(openOnly ? isNull(repairs.doneOn) : undefined)
    .groupBy(repairs.id)
    .orderBy(sql`${repairs.doneOn} desc nulls first`, desc(repairs.id))
    .limit(200);
}

async function openRepair(db: Db, id: number) {
  const [row] = await db
    .select()
    .from(repairs)
    .where(and(eq(repairs.id, id), isNull(repairs.doneOn)));
  if (!row) throw new AppError('not_found', 'งานซ่อมนี้ปิดไปแล้ว');
  return row;
}

export async function addRepair({ db, user, now }: Context, input: RepairInput) {
  if (input.itemId !== null) await findItem(db, input.itemId);
  await runBatch(db, [
    db.insert(repairs).values({ ...input, reportedOn: todayInThailand(now) }),
    logActivity(db, { at: now, actor: user, action: 'add_repair', detail: { name: input.title } }),
  ]);
}

/** ปิดงานซ่อม และลงค่าซ่อมเป็นรายจ่าย กดซ้ำพร้อมกันลงเงินครั้งเดียว */
export async function finishRepair({ db, user, now }: Context, id: number, cost: number | null) {
  const repair = await openRepair(db, id);
  const today = todayInThailand(now);
  await runBatch(db, [
    ...(cost
      ? [
          sql`insert into expenses
            (spent_on, category, amount, note, repair_id, created_at, created_by)
            select ${today}::date, 'repair', ${cost}::int, title, id, ${now}::bigint, ${user}
            from repairs where id = ${id} and done_on is null`,
        ]
      : []),
    db
      .update(repairs)
      .set({ doneOn: today })
      .where(and(eq(repairs.id, id), isNull(repairs.doneOn))),
    logActivity(db, {
      at: now,
      actor: user,
      action: 'finish_repair',
      detail: { name: repair.title, ...(cost ? { amount: cost } : {}) },
    }),
  ]);
}

export async function removeRepair({ db, user, now }: Context, id: number) {
  const repair = await openRepair(db, id);
  await runBatch(db, [
    db.delete(repairs).where(and(eq(repairs.id, id), isNull(repairs.doneOn))),
    logActivity(db, {
      at: now,
      actor: user,
      action: 'remove_repair',
      detail: { name: repair.title },
    }),
  ]);
}
