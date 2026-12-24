import {
  activityLog,
  bookings,
  customers,
  files,
  itemChecks,
  repairs,
  slipRefs,
} from '@rkn/db/schema';
import {
  ERASED_NAME,
  type ErasedCustomer,
  eraseBlocker,
  type eraseCustomerSchema,
  type OldCustomer,
} from '@rkn/shared';
import { and, eq, inArray, notExists, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { balanceOf, selectBookings } from './bookings.ts';
import { withoutNotes } from './clear-text.ts';
import type { Context } from './context.ts';
import {
  type CustomerEditLog,
  changeOf,
  handover,
  leftBehind,
  loadPast,
  type Past,
  type Person,
} from './customer-history.ts';
import { findCustomer } from './customers.ts';
import { type Db, logActivity, runBatch, sweep, type Transaction } from './db.ts';
import { AppError } from './http.ts';
import { eraseMentions, saveDetails } from './mentions.ts';

/** ข้อความในประวัติ มีทั้งแบบค่าเดียว และแบบเปลี่ยนจากอะไรเป็นอะไร { from, to } */
const textsIn = (value: unknown): string[] =>
  (value && typeof value === 'object' ? Object.values(value) : [value]).filter(
    (v): v is string => typeof v === 'string' && v !== '',
  );

export type BookingRow = Awaited<ReturnType<typeof selectBookings>>[number];

export const bookingsOf = (db: Pick<Db, 'select'>, customerIds: number[]): Promise<BookingRow[]> =>
  selectBookings(db).where(inArray(bookings.customerId, customerIds)).orderBy(bookings.createdAt);

/** เรื่องที่ต้องจัดการให้จบก่อนลบ */
const blockersOf = (rows: BookingRow[]): string[] =>
  rows.flatMap((b) => {
    const reason = eraseBlocker({ ...b, balance: balanceOf(b) });
    return reason ? [`${b.id} ${reason}`] : [];
  });

/** รายชื่อเดิมที่ยังมีการจองใช้อยู่ ต้องให้เจ้าของบอกว่าเป็นคนเดียวกันหรือคนละคน ระบบแยกเองไม่ได้ */
async function findOld(
  db: Pick<Db, 'select'>,
  past: Past,
  id: number,
  same: number[],
): Promise<OldCustomer[]> {
  const ids = leftBehind(past, [id], same);
  const rows = await bookingsOf(db, ids);
  return ids.flatMap((oldId) => {
    const person = past.people.find((p) => p.id === oldId);
    const own = rows.filter((b) => b.customerId === oldId);
    const latest = own.at(-1);
    if (!person || !latest) return [];
    const { nameIsOld, noteIsOld } = handover(past, person, own);
    return {
      id: oldId,
      name: person.name,
      phone: person.phone,
      note: person.note,
      bookings: own.map(({ id, guestName, checkIn, status }) => ({
        id,
        guestName,
        checkIn,
        status,
      })),
      blocked: blockersOf(own),
      suggested: {
        name: nameIsOld ? latest.guestName : person.name,
        note: noteIsOld ? '' : person.note,
      },
    };
  });
}

export async function oldCustomers(db: Db, id: number, same: number[]): Promise<OldCustomer[]> {
  await findCustomer(db, id);
  return findOld(db, await loadPast(db), id, same);
}

/**
 * ลบทุกอย่างที่บอกได้ว่าลูกค้าเป็นใคร แต่เก็บวันที่ ที่พัก และยอดเงินไว้ รายรับทุกเดือนจึงเท่าเดิม
 * ทำในคิวเขียนเดียวกับการจอง คนที่กดจองหรือแก้พร้อมกันจึงไม่ทำให้ข้อมูลกลับมา
 */
export async function eraseCustomer(
  { db, user, now }: Context,
  id: number,
  { phone, others }: z.output<typeof eraseCustomerSchema>,
) {
  await runBatch(db, [
    ...sweep(now),
    async (tx) => {
      const customer = await findCustomer(tx, id);
      if (customer.phone !== phone)
        throw new AppError('invalid', 'เบอร์ไม่ตรงกับลูกค้าคนนี้', { field: 'phone' });
      const past = await loadPast(tx);
      const same = others.filter((o) => o.same).map((o) => o.id);
      const asked = await findOld(tx, past, id, same);
      // หน้าจอที่เปิดค้างไว้อาจไม่ทันเห็นรายชื่อที่เพิ่งมี และห้ามลบรายชื่อที่ไม่เกี่ยวกัน
      const idsOf = (list: { id: number }[]) => String(list.map((o) => o.id).sort((a, b) => a - b));
      if (idsOf(asked) !== idsOf(others))
        throw new AppError('stale', 'รายชื่อเดิมที่เกี่ยวข้องไม่ตรงกับที่เลือกไว้ เปิดหน้าต่างลบใหม่แล้วเลือกอีกครั้ง');
      const ids: [number, ...number[]] = [id, ...same];
      const blocked = blockersOf(await bookingsOf(tx, ids));
      if (blocked.length > 0)
        throw new AppError('not_allowed', `ยังลบไม่ได้ จัดการให้จบก่อน: ${blocked.join(', ')}`);
      const kept = others.flatMap((o) =>
        o.same ? [] : [{ id: o.id, name: o.name, note: o.note }],
      );
      const erased = await applyErasure(tx, past, { ids, kept }, now);
      await logActivity(tx, {
        at: now,
        actor: user,
        action: 'erase_customer',
        // ใช้ลบซ้ำหลังกู้ไฟล์สำรองเก่า จึงจดเฉพาะเลข ไม่มีชื่อหรือเบอร์
        detail: { key: crypto.randomUUID(), ...erased },
      });
    },
  ]);
}

interface Kept {
  id: number;
  name: string;
  note: string;
}

/** ids คือรายชื่อของคนที่ขอลบ kept คือรายชื่อเดิมที่คนใหม่ใช้ต่อ เอาออกเฉพาะของคนที่ขอลบ */
export async function applyErasure(
  tx: Transaction,
  past: Past,
  { ids, kept }: { ids: [number, ...number[]]; kept: Kept[] },
  now: number,
): Promise<ErasedCustomer['detail']> {
  const rows = await bookingsOf(tx, [...ids, ...kept.map((k) => k.id)]);
  const own = rows.filter((b) => ids.includes(b.customerId));
  const bookingIds = own.map((b) => b.id);
  const logs = await tx
    .select({ detail: activityLog.detail })
    .from(activityLog)
    .where(inArray(activityLog.bookingId, bookingIds));
  const unused = await removeUnused(tx, leftBehind(past, ids));
  const gone = [...ids, ...unused];
  const erased = past.people.filter((p) => gone.includes(p.id));

  // ชื่อซ้ำกันหลายคน ลบรายละเอียดเพราะดีกว่าลบไม่หมด แต่ไม่เอาชื่อในนั้นไปค้นที่อื่นต่อ เพราะอาจเป็นของอีกคน
  const edits = past.edits.filter((e) => e.owners.some((owner) => gone.includes(owner)));
  const sure = edits.filter((e) => e.owners.length === 1);
  const cleaned: { id: number; detail: unknown }[] = [];
  const names = [...erased.map((p) => p.name), ...own.map((b) => b.guestName)];
  for (const { id, name } of kept) {
    const person = past.people.find((p) => p.id === id);
    if (!person) continue;
    const { inherited, before, after } = handover(
      past,
      person,
      rows.filter((b) => b.customerId === id),
    );
    edits.push(...before);
    sure.push(...before);
    if (name !== person.name) names.push(person.name);
    if (!inherited) continue;
    const rest = withoutInherited(after);
    cleaned.push(...rest.cleaned);
    names.push(...rest.names);
  }
  await saveDetails(tx, [
    ...cleaned,
    ...edits.map((e) => ({ id: e.id, detail: { customerId: ids[0] } })),
  ]);
  await eraseBookings(tx, bookingIds, now);
  await tx
    .update(customers)
    .set({
      name: ERASED_NAME,
      // ช่องนี้ห้ามซ้ำ และต้องคืนเบอร์ให้ว่าง ลูกค้ากลับมาจองใหม่จะเป็นคนใหม่
      phone: sql`'erased-' || ${customers.id}`,
      note: '',
      heardFrom: null,
      erasedAt: now,
    })
    .where(inArray(customers.id, ids));
  await tx.execute(sql`update ${customers} set name = kept.name, note = kept.note
    from json_to_recordset(${JSON.stringify(kept)}::json) as kept (id int, name text, note text)
    where ${customers.id} = kept.id`);
  await eraseMentions(tx, {
    names: [
      ...names,
      ...logs.flatMap((l) => textsIn(l.detail.guestName)),
      ...sure.flatMap((e) => textsIn(e.detail.name)),
    ],
    phones: [
      ...erased.map((p) => p.phone),
      ...logs.flatMap((l) => textsIn(l.detail.phone)),
      ...sure.flatMap((e) => textsIn(e.detail.phone)),
    ],
  });

  const rowOf = ({ id, createdAt }: Person) => ({ id, createdAt });
  return {
    customerId: ids[0],
    customers: past.people.filter((p) => ids.includes(p.id)).map(rowOf),
    left: past.people.flatMap((p) => {
      const keep = kept.find((k) => k.id === p.id);
      if (!keep && !unused.includes(p.id)) return [];
      return {
        ...rowOf(p),
        keepName: !keep || keep.name === p.name,
        keepNote: !keep || keep.note === p.note,
      };
    }),
    bookings: own.map(({ id, status }) => ({ id, status })),
  };
}

/** แก้เบอร์ในการจองแล้วเบอร์เก่ายังค้างเป็นลูกค้าที่ไม่มีการจอง หน้ารายชื่อไม่แสดงแต่ข้อมูลยังอยู่ */
async function removeUnused(tx: Transaction, ids: number[]): Promise<number[]> {
  const removed = await tx
    .delete(customers)
    .where(
      and(
        inArray(customers.id, ids),
        notExists(
          tx
            .select({ id: bookings.id })
            .from(bookings)
            .where(eq(bookings.customerId, customers.id)),
        ),
      ),
    )
    .returning({ id: customers.id });
  return removed.map((c) => c.id);
}

/**
 * ประวัติหลังคนใหม่มาใช้รายชื่อนี้ เป็นของคนใหม่ ยกเว้นชื่อและโน้ตที่ค้างมาจากคนก่อน
 * ซึ่งยังติดอยู่จนกว่าจะมีการแก้ช่องนั้นครั้งแรก
 */
function withoutInherited(edits: CustomerEditLog[]) {
  let nameIsOld = true;
  let noteIsOld = true;
  const names: string[] = [];
  const cleaned: { id: number; detail: unknown }[] = [];
  for (const { id, detail } of [...edits].reverse()) {
    if (!nameIsOld && !noteIsOld) break;
    const next = { ...detail };
    const name = changeOf(detail.name);
    if (nameIsOld) {
      names.push(name ? name.from : String(detail.name));
      next.name = name ? { ...name, from: ERASED_NAME } : ERASED_NAME;
      nameIsOld = !name;
    }
    const note = changeOf(detail.note);
    if (noteIsOld && note) {
      next.note = { ...note, from: note.from && ERASED_NAME };
      noteIsOld = false;
    }
    cleaned.push({ id, detail: next });
  }
  return { cleaned, names };
}

async function eraseBookings(tx: Transaction, bookingIds: string[], now: number) {
  await tx
    .update(bookings)
    .set({
      guestName: ERASED_NAME,
      note: '',
      cancelReason: null,
      publicToken: null,
      requestKey: null,
      // หน้าจอที่เปิดรายการนี้ค้างไว้จะบันทึกข้อมูลเดิมทับกลับมาไม่ได้
      version: sql`${bookings.version} + 1`,
      updatedAt: now,
    })
    .where(inArray(bookings.id, bookingIds));
  await tx.delete(files).where(inArray(files.bookingId, bookingIds));
  await tx.delete(slipRefs).where(inArray(slipRefs.bookingId, bookingIds));
  await tx.update(repairs).set({ note: '' }).where(inArray(repairs.bookingId, bookingIds));
  await tx
    .update(itemChecks)
    .set({
      issues: withoutNotes,
    })
    .where(inArray(itemChecks.bookingId, bookingIds));
  await tx
    .update(activityLog)
    .set({
      detail: sql`(select coalesce(json_object_agg(key, value order by position), '{}')
        from json_each(${activityLog.detail}) with ordinality as entry (key, value, position)
        where key not in ('guestName', 'phone', 'note', 'reason'))`,
    })
    .where(inArray(activityLog.bookingId, bookingIds));
}
