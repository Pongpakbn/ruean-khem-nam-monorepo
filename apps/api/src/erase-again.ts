import { bookings, customers, nights } from '@rkn/db/schema';
import {
  canEdit,
  ERASED_NAME,
  type ErasedCustomer,
  type ErasedEntry,
  todayInThailand,
} from '@rkn/shared';
import { and, eq, gte, inArray } from 'drizzle-orm';
import { selectBookings } from './bookings.ts';
import { clearRow } from './clear-text.ts';
import { handover, loadPast, type Person } from './customer-history.ts';
import { type Db, logActivity, runBatch, type Transaction } from './db.ts';
import { applyErasure, type BookingRow, bookingsOf } from './erase.ts';
import { moveToUnknown } from './unknown-phone.ts';

type Ended = ErasedCustomer['detail']['bookings'];

/** ลบซ้ำทุกรายการที่ฐานข้อมูลนี้ยังไม่ได้ลบ notFound คือรายการที่ฐานข้อมูลนี้ไม่มี จึงไม่มีอะไรให้ลบ */
export async function eraseAgain(db: Db, entries: ErasedEntry[], logged: ErasedEntry[]) {
  const known = new Set(logged.map((e) => e.key));
  const missing = entries.filter((e) => !known.has(e.key));
  let notFound = 0;
  for (const entry of missing)
    await runBatch(db, [
      async (tx) => {
        const found =
          entry.action === 'clear_text'
            ? await clearRow(tx, entry.detail)
            : await eraseCustomerAgain(tx, entry);
        if (!found) notFound++;
      },
      logActivity(db, {
        at: entry.at,
        actor: 'system',
        action: entry.action,
        detail: { key: entry.key, ...entry.detail },
      }),
    ]);
  return { erased: missing.length - notFound, notFound };
}

/**
 * ข้อมูลที่กู้มาเก่ากว่าตอนลบ การจองจึงอาจยังอยู่กับรายชื่อเดิม ยังไม่จบ หรือคนใหม่ยังไม่มาจอง
 * ดูจากการจองที่จดไว้ว่าลบ รายชื่อที่มีแต่การจองพวกนี้เป็นของคนที่ขอลบ ถ้ามีการจองอื่นด้วยเป็นของคนอื่น
 * คืน false ถ้าไม่พบทั้งรายชื่อและการจอง
 */
async function eraseCustomerAgain(tx: Transaction, { at, detail }: ErasedCustomer) {
  const { people } = await loadPast(tx);
  const find = (list: { id: number; createdAt: number }[]) =>
    people.filter((p) => list.some((c) => c.id === p.id && c.createdAt === p.createdAt));
  const own = find(detail.customers).map((p) => p.id);
  const endedIds = detail.bookings.map((b) => b.id);
  const ended = (await selectBookings(tx).where(inArray(bookings.id, endedIds))).filter(
    (b) => !b.erased,
  );

  const elsewhere = new Set([
    ...find(detail.left).map((p) => p.id),
    ...ended.map((b) => b.customerId),
  ]);
  for (const id of own) elsewhere.delete(id);
  const others = (await bookingsOf(tx, [...elsewhere])).filter((b) => !endedIds.includes(b.id));
  const shared = [...elsewhere].filter((id) => others.some((b) => b.customerId === id));
  const ids = [...own, ...[...elsewhere].filter((id) => !shared.includes(id))];
  if (ids.length === 0 && ended.length === 0) return false;

  await finish(tx, ended, detail.bookings, at);
  const holder = ids[0] ?? (await addErased(tx, at));
  await tx
    .update(bookings)
    .set({ customerId: holder })
    .where(and(inArray(bookings.id, endedIds), inArray(bookings.customerId, shared)));

  // คนที่ลบจองไว้ก่อนลบมีจดไว้หมดแล้ว ที่เหลือจึงมักเป็นของคนอื่นที่ลงเบอร์ผิดแล้วแก้ทีหลัง
  // แต่แน่ใจไม่ได้ จึงเก็บไว้ครบแล้วเตือนให้คนตรวจ ห้ามลบหรือยกเลิกเอง
  const unlisted = (await bookingsOf(tx, ids)).filter((b) => !endedIds.includes(b.id) && !b.erased);
  await moveToUnknown(tx, unlisted, Date.now());

  const past = await loadPast(tx);
  const kept = shared.flatMap((id) => {
    const person = past.people.find((p) => p.id === id);
    if (!person) return [];
    const flags = detail.left.find((c) => c.id === id && c.createdAt === person.createdAt);
    const rows = others.filter((b) => b.customerId === id);
    const { nameIsOld, noteIsOld } = handover(past, person, rows);
    return {
      id,
      name: nameIsOld || flags?.keepName === false ? newestName(rows, person) : person.name,
      note: noteIsOld || flags?.keepNote === false ? '' : person.note,
    };
  });
  await applyErasure(tx, past, { ids: [holder, ...ids.slice(1)], kept }, at);
  return true;
}

const newestName = (rows: BookingRow[], person: Person) => rows.at(-1)?.guestName ?? person.name;

/** รายชื่อว่างไว้ผูกกับการจองที่ลบข้อมูล ใช้ตอนที่การจองนั้นยังอยู่กับรายชื่อของคนอื่น */
async function addErased(tx: Transaction, at: number): Promise<number> {
  const [row] = await tx
    .insert(customers)
    .values({
      name: ERASED_NAME,
      phone: `erased-${crypto.randomUUID()}`,
      createdAt: at,
      erasedAt: at,
    })
    .returning({ id: customers.id });
  if (!row) throw new Error('สร้างรายชื่อว่างไม่สำเร็จ');
  return row.id;
}

/** ปิดการจองที่ยังไม่จบตามสถานะตอนลบ และคืนวันที่ไม่ได้ใช้ */
async function finish(tx: Transaction, rows: BookingRow[], ended: Ended, at: number) {
  const open = rows.filter((b) => canEdit(b.status) || b.slipAt !== null);
  for (const { id, status } of ended) {
    const booking = open.find((b) => b.id === id);
    if (!booking) continue;
    await tx
      .update(bookings)
      .set({
        status: canEdit(booking.status) ? status : booking.status,
        holdExpiresAt: null,
        slipAt: null,
      })
      .where(eq(bookings.id, id));
    const stayed = status === 'checked_out' || status === 'no_show';
    if (canEdit(booking.status))
      await tx
        .delete(nights)
        .where(
          and(
            eq(nights.bookingId, id),
            stayed ? gte(nights.night, todayInThailand(at)) : undefined,
          ),
        );
  }
}
