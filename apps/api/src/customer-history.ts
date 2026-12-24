import { activityLog, bookings, customers } from '@rkn/db/schema';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from './db.ts';

type Reader = Pick<Db, 'select'>;
type Detail = Record<string, unknown>;

/** ค่าก่อนและหลังแก้ ช่องที่ไม่ได้แก้จดไว้เป็นค่าเดียวหรือไม่จดเลย */
export const changeOf = (value: unknown): { from: string; to: string } | null =>
  value && typeof value === 'object' ? (value as { from: string; to: string }) : null;

export interface Person {
  id: number;
  createdAt: number;
  name: string;
  phone: string;
  note: string;
}

/** การแก้ข้อมูลลูกค้าหนึ่งครั้ง owners มีหลายคนเมื่อประวัติเก่าไม่ได้จดเลขลูกค้าและชื่อซ้ำกัน */
export interface CustomerEditLog {
  id: number;
  at: number;
  detail: Detail;
  owners: number[];
}

/** การจองที่เปลี่ยนเบอร์จนไปอยู่กับอีกรายชื่อ */
interface Move {
  at: number;
  bookingId: string;
  /** รายชื่อที่การจองนี้อยู่ตอนนี้ */
  customerId: number;
  /** รายชื่อที่ย้ายออกมา undefined คือรายชื่อนั้นไม่อยู่แล้ว */
  from: number | undefined;
}

export interface Past {
  people: Person[];
  /** ใหม่ไปเก่า */
  edits: CustomerEditLog[];
  moves: Move[];
}

/**
 * ประวัติเก่าไม่ได้จดเลขลูกค้าไว้ จึงไล่จากใหม่ไปเก่าพร้อมกันทุกคน ว่าตอนนั้นใครใช้ชื่อหรือเบอร์นั้นอยู่
 * เบอร์ซ้ำกันไม่ได้จึงรู้ตัวแน่ ส่วนรายการที่มีแค่ชื่ออาจได้หลายคน
 */
function withOwners(people: Person[], logs: Omit<CustomerEditLog, 'owners'>[]): CustomerEditLog[] {
  const then = people.map((p) => ({ ...p, names: new Set([p.name]) }));
  return logs.map((log) => {
    const { at, detail } = log;
    const name = changeOf(detail.name);
    const phone = changeOf(detail.phone);
    const nameAfter = name ? name.to : String(detail.name);
    const owners = then.filter((p) => {
      if (detail.customerId !== undefined) return p.id === detail.customerId;
      if (p.createdAt > at) return false;
      return phone ? p.phone === phone.to : p.names.has(nameAfter);
    });
    for (const p of owners) {
      if (name) p.names = new Set(owners.length === 1 ? [name.from] : [...p.names, name.from]);
      if (phone) p.phone = phone.from;
    }
    return { ...log, owners: owners.map((p) => p.id) };
  });
}

/** การแก้ที่แน่ใจว่าเป็นของคนนี้ */
export const editsOf = (edits: CustomerEditLog[], id: number) =>
  edits.filter((e) => e.owners.length === 1 && e.owners[0] === id);

/** เบอร์ของคนนี้ก่อนรายการนี้ในประวัติ */
const phoneBefore = (edits: CustomerEditLog[], p: Person, logId: number) =>
  editsOf(edits, p.id)
    .filter((e) => e.id > logId)
    .reduce((phone, e) => changeOf(e.detail.phone)?.from ?? phone, p.phone);

export async function loadPast(db: Reader): Promise<Past> {
  const people = await db
    .select({
      id: customers.id,
      createdAt: customers.createdAt,
      name: customers.name,
      phone: customers.phone,
      note: customers.note,
    })
    .from(customers)
    .where(isNull(customers.erasedAt));
  const logs = await db
    .select({ id: activityLog.id, at: activityLog.at, detail: activityLog.detail })
    .from(activityLog)
    .where(eq(activityLog.action, 'edit_customer'))
    .orderBy(desc(activityLog.id));
  const edits = withOwners(people, logs);
  const moved = await db
    .select({
      id: activityLog.id,
      at: activityLog.at,
      detail: activityLog.detail,
      bookingId: bookings.id,
      customerId: bookings.customerId,
    })
    .from(activityLog)
    .innerJoin(bookings, eq(bookings.id, activityLog.bookingId))
    .where(
      and(
        sql`${activityLog.action} in ('edit', 'move')`,
        sql`(${activityLog.detail} -> 'fromCustomer' is not null or ${activityLog.detail} -> 'phone' is not null)`,
      ),
    );
  const moves = moved.map(({ id, detail, ...move }) => {
    const phone = changeOf(detail.phone)?.from;
    const from = people.find((p) =>
      // ประวัติเก่าไม่ได้จดเลขรายชื่อ ดูว่าตอนนั้นใครใช้เบอร์นั้น
      detail.fromCustomer === undefined
        ? p.createdAt <= move.at && phoneBefore(edits, p, id) === phone
        : p.id === detail.fromCustomer,
    );
    return { ...move, from: from?.id };
  });
  return { people, edits, moves };
}

/** รายชื่อที่การจองของ ids เคยอยู่ รายชื่อใน same เป็นคนเดียวกัน จึงไล่ต่อไปถึงรายชื่อก่อนหน้านั้นอีก */
export function leftBehind(past: Past, ids: number[], same: number[] = []): number[] {
  const own = new Set(ids);
  const found = new Set<number>();
  // Set ที่เพิ่มระหว่างวนจะถูกวนถึงด้วย
  for (const id of own)
    for (const { customerId, from } of past.moves) {
      if (customerId !== id || from === undefined || ids.includes(from)) continue;
      found.add(from);
      if (same.includes(from)) own.add(from);
    }
  return [...found];
}

/**
 * รายชื่อเดิมที่คนใหม่มาใช้ต่อ แยกว่าอะไรมีมาก่อนคนใหม่จองครั้งแรก
 * รายชื่อที่คนใหม่เป็นคนเริ่มใช้เอง ไม่มีอะไรที่มีมาก่อน
 */
export function handover(
  past: Past,
  person: Person,
  bookingsNow: { id: string; createdAt: number }[],
) {
  const joinedAt = (b: { id: string; createdAt: number }) =>
    Math.max(b.createdAt, ...past.moves.filter((m) => m.bookingId === b.id).map((m) => m.at));
  const arrivedAt = Math.min(...bookingsNow.map(joinedAt));
  const inherited = person.createdAt < arrivedAt;
  const edits = editsOf(past.edits, person.id);
  const after = edits.filter((e) => e.at >= arrivedAt);
  const isOld = (field: 'name' | 'note') =>
    inherited && !after.some((e) => changeOf(e.detail[field]));
  return {
    inherited,
    before: edits.filter((e) => e.at < arrivedAt),
    after,
    nameIsOld: isOld('name'),
    noteIsOld: isOld('note'),
  };
}
