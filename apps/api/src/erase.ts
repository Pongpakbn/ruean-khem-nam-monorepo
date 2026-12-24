import {
  activityLog,
  bookings,
  customers,
  expenses,
  files,
  itemChecks,
  items,
  nights,
  repairs,
  slipRefs,
  waterReports,
} from '@rkn/db/schema';
import { ERASED_NAME, eraseBlocker } from '@rkn/shared';
import { and, desc, eq, inArray, ne, notExists, sql } from 'drizzle-orm';
import { selectBookings } from './bookings.ts';
import type { Context } from './context.ts';
import { findCustomer } from './customers.ts';
import { type Guard, logActivity, runBatch, sweep } from './db.ts';
import { AppError } from './http.ts';

type Transaction = Parameters<Guard>[0];
type Detail = Record<string, unknown>;

/** ข้อความในประวัติ มีทั้งแบบค่าเดียว และแบบเปลี่ยนจากอะไรเป็นอะไร { from, to } */
const textsIn = (value: unknown): string[] =>
  (value && typeof value === 'object' ? Object.values(value) : [value]).filter(
    (v): v is string => typeof v === 'string' && v !== '',
  );

/** ช่องที่พิมพ์อะไรก็ได้และไม่ได้ผูกกับลูกค้า อาจมีคนพิมพ์ชื่อหรือเบอร์ไว้ */
const FREE_TEXT = [
  [customers, customers.note],
  [bookings, bookings.note],
  [bookings, bookings.cancelReason],
  [nights, nights.closedReason],
  [expenses, expenses.note],
  [repairs, repairs.title],
  [repairs, repairs.note],
  [items, items.note],
  [waterReports, waterReports.note],
] as const;

/** เบอร์เดียวกันแม้เว้นวรรค มีขีด หรือขึ้นต้นด้วย +66 */
function phonePattern(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const rest = [...digits.slice(1)].join('[ .-]?');
  const first = digits.startsWith('0') ? '(?:0|\\+?66[ .-]?)' : digits.slice(0, 1);
  return `(?<!\\d)${first}[ .-]?${rest}(?!\\d)`;
}
const namePattern = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{M}\p{N}]/gu, '\\$&'))
    .join('\\s+');

/** ชื่อคำเดียว เช่น "น้ำ" ไม่ค้น เพราะจะไปลบคำธรรมดาในข้อความอื่น */
const isFullName = (name: string) => /\S\s+\S/.test(name);

/**
 * ลบทุกอย่างที่บอกได้ว่าลูกค้าเป็นใคร แต่เก็บวันที่ ที่พัก และยอดเงินไว้ รายรับทุกเดือนจึงเท่าเดิม
 * ทำในคิวเขียนเดียวกับการจอง คนที่กดจองหรือแก้พร้อมกันจึงไม่ทำให้ข้อมูลกลับมา
 */
export async function eraseCustomer({ db, user, now }: Context, id: number, phone: string) {
  await runBatch(db, [
    ...sweep(now),
    async (tx) => {
      const customer = await findCustomer(tx, id);
      if (customer.phone !== phone)
        throw new AppError('invalid', 'เบอร์ไม่ตรงกับลูกค้าคนนี้', { field: 'phone' });
      const own = await selectBookings(tx).where(eq(bookings.customerId, id));
      const blocked = own.flatMap((b) => {
        const reason = eraseBlocker({ ...b, balance: b.total - b.paid });
        return reason ? [`${b.id} ${reason}`] : [];
      });
      if (blocked.length > 0)
        throw new AppError('not_allowed', `ยังลบไม่ได้ จัดการให้จบก่อน: ${blocked.join(', ')}`);

      const bookingIds = own.map((b) => b.id);
      const logs = await tx
        .select({ detail: activityLog.detail })
        .from(activityLog)
        .where(inArray(activityLog.bookingId, bookingIds));
      const old = await removeOldPhones(
        tx,
        id,
        logs.flatMap((l) => textsIn(l.detail.phone)),
      );
      const names = new Set([
        customer.name,
        ...old.map((c) => c.name),
        ...own.map((b) => b.guestName),
        ...logs.flatMap((l) => textsIn(l.detail.guestName)),
      ]);
      const phones = new Set([phone, ...old.map((c) => c.phone)]);
      // เพิ่มชื่อและเบอร์เก่าที่เจอในประวัติลงใน names กับ phones ด้วย
      await eraseEditLogs(tx, id, names, phones);
      await eraseBookings(tx, id, bookingIds, now);
      await tx
        .update(customers)
        .set({
          name: ERASED_NAME,
          // ช่องนี้ห้ามซ้ำ และต้องคืนเบอร์ให้ว่าง ลูกค้ากลับมาจองใหม่จะเป็นคนใหม่
          phone: `erased-${id}`,
          note: '',
          heardFrom: null,
          erasedAt: now,
        })
        .where(eq(customers.id, id));
      await eraseMentions(tx, [
        ...[...phones].map(phonePattern),
        ...[...names].filter(isFullName).map(namePattern),
      ]);
    },
    // เก็บเลขลูกค้าไว้ ถ้ากู้ไฟล์สำรองเก่าจะได้รู้ว่าต้องลบใครซ้ำ
    logActivity(db, {
      at: now,
      actor: user,
      action: 'erase_customer',
      detail: { customerId: id },
    }),
  ]);
}

/**
 * แก้เบอร์ในการจองแล้วเบอร์เก่ายังค้างเป็นลูกค้าที่ไม่มีการจอง หน้ารายชื่อไม่แสดงแต่ข้อมูลยังอยู่
 * เบอร์ที่ยังมีการจองของตัวเองเป็นลูกค้าอีกคน ไม่แตะ
 */
const removeOldPhones = (tx: Transaction, id: number, phones: string[]) =>
  tx
    .delete(customers)
    .where(
      and(
        inArray(customers.phone, phones),
        ne(customers.id, id),
        notExists(
          tx
            .select({ id: bookings.id })
            .from(bookings)
            .where(eq(bookings.customerId, customers.id)),
        ),
      ),
    )
    .returning({ name: customers.name, phone: customers.phone });

/**
 * ประวัติการแก้ข้อมูลลูกค้า ของเก่าไม่ได้จดเลขลูกค้าไว้ ต้องหาจากชื่อหรือเบอร์
 * ไล่จากใหม่ไปเก่า เจอว่าเปลี่ยนมาจากชื่อหรือเบอร์ไหนก็ใช้หารายการที่เก่ากว่าต่อ
 * ชื่อซ้ำกับลูกค้าคนอื่น รายละเอียดของคนนั้นจะหายไปด้วย ยอมได้เพราะดีกว่าลบไม่หมด
 */
async function eraseEditLogs(tx: Transaction, id: number, names: Set<string>, phones: Set<string>) {
  const edits = await tx
    .select({ id: activityLog.id, detail: activityLog.detail })
    .from(activityLog)
    .where(eq(activityLog.action, 'edit_customer'))
    .orderBy(desc(activityLog.id));
  const isOwn = (detail: Detail) =>
    detail.customerId === undefined
      ? textsIn(detail.name).some((n) => names.has(n)) ||
        textsIn(detail.phone).some((p) => phones.has(p))
      : detail.customerId === id;
  const found: number[] = [];
  for (const { id: logId, detail } of edits) {
    if (!isOwn(detail)) continue;
    found.push(logId);
    for (const name of textsIn(detail.name)) names.add(name);
    for (const phone of textsIn(detail.phone)) phones.add(phone);
  }
  await tx
    .update(activityLog)
    .set({ detail: { customerId: id } })
    .where(inArray(activityLog.id, found));
}

async function eraseBookings(tx: Transaction, id: number, bookingIds: string[], now: number) {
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
    .where(eq(bookings.customerId, id));
  await tx.delete(files).where(inArray(files.bookingId, bookingIds));
  await tx.delete(slipRefs).where(inArray(slipRefs.bookingId, bookingIds));
  await tx.update(repairs).set({ note: '' }).where(inArray(repairs.bookingId, bookingIds));
  await tx
    .update(itemChecks)
    .set({
      issues: sql`coalesce((select jsonb_agg(issue || '{"note": ""}')
        from jsonb_array_elements(${itemChecks.issues}) issue), '[]')`,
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

/** ชื่อและเบอร์ที่มีคนพิมพ์ไว้ที่อื่น เช่น โน้ตรายจ่าย เหตุผลปิดวัน หรือโน้ตของลูกค้าอีกคน */
async function eraseMentions(tx: Transaction, patterns: string[]) {
  const pattern = patterns.join('|');
  for (const [table, column] of FREE_TEXT)
    await tx.execute(sql`update ${table}
      set ${sql.identifier(column.name)} = regexp_replace(${column}, ${pattern}, ${ERASED_NAME}, 'g')
      where ${column} ~ ${pattern}`);
  await tx.execute(sql`update ${activityLog}
    set detail = regexp_replace(detail::text, ${pattern}, ${ERASED_NAME}, 'g')::json
    where detail::text ~ ${pattern}`);
}
