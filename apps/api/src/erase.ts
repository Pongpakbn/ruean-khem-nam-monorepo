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
import { and, desc, eq, inArray, isNull, ne, notExists, or, sql } from 'drizzle-orm';
import { selectBookings } from './bookings.ts';
import type { Context } from './context.ts';
import { findCustomer } from './customers.ts';
import { type Guard, logActivity, runBatch, sweep } from './db.ts';
import { AppError } from './http.ts';

type Transaction = Parameters<Guard>[0];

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

// ใช้ทั้งใน PostgreSQL (หาแถว) และ JavaScript (แทนข้อความในประวัติ) จึงเขียนเฉพาะแบบที่สองฝั่งเข้าใจตรงกัน
const LETTER = '[a-zA-Z0-9ก-๙]';
/** คำนำหน้าที่พิมพ์ติดกับชื่อแล้วยังถือว่าเป็นคำนำหน้า */
const CLEAR_TITLE = '(?:คุณ|นางสาว|นาย|พี่)';
/** ถ้าพิมพ์ติดกับชื่อจะแยกไม่ออกจากชื่อจริง เช่น "นางฟ้า" "น้องนุช" */
const UNCLEAR_TITLE = '(?:นาง|น้อง)';
/** ตัวที่ขึ้นต้นคำได้ กัน "คุณากร" กับ "นายิกา" ถูกมองว่ามีคำนำหน้า */
const WORD_START = '(?=[a-zA-Zก-ฮเ-ไ])';
const SPACED_TITLE = `(?:${CLEAR_TITLE}|${UNCLEAR_TITLE})\\s+`;
const CLEAR_TITLES = new RegExp(`^(?:${SPACED_TITLE}|${CLEAR_TITLE}${WORD_START})+`);
const ALL_TITLES = new RegExp(
  `^(?:${SPACED_TITLE}|(?:${CLEAR_TITLE}|${UNCLEAR_TITLE})${WORD_START})+`,
);

const tidy = (name: string) => name.trim().replace(/\s+/g, ' ');
/** ชื่อที่ใช้ค้น ตัดเฉพาะคำนำหน้าที่แน่ใจ */
const withoutTitle = (name: string) => tidy(name).replace(CLEAR_TITLES, '');
/** ชื่อที่ใช้เทียบว่าอาจเป็นคนเดียวกับลูกค้าอีกคน ตัดทุกคำที่อาจเป็นคำนำหน้า สงสัยไว้ก่อนจะได้ไม่แก้ข้อความของเขา */
const comparable = (name: string) => tidy(name).replace(ALL_TITLES, '');

/** เบอร์เดียวกันแม้เว้นวรรค มีขีด หรือขึ้นต้นด้วย +66 */
function phonePattern(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const rest = [...digits.slice(1)].join('[ .-]?');
  const first = digits.startsWith('0') ? '(?:0|\\+?66[ .-]?)' : digits.slice(0, 1);
  return `(?<!\\d)${first}[ .-]?${rest}(?!\\d)`;
}

/**
 * ชื่อที่ติดกับตัวอักษรอื่นไม่นับ ยกเว้นคำนำหน้า เพราะแยกไม่ได้ว่า "สมชาย ใจ" กับ "สมชาย ใจดี" เป็นคนเดียวกันไหม
 * เลือกปล่อยไว้ให้คนตรวจเอง ดีกว่าแก้ข้อความของคนอื่นแล้วเอากลับมาไม่ได้
 */
function namePattern(name: string): string {
  return `(?:(?<!${LETTER})|(?<=${CLEAR_TITLE}))${wordsPattern(name)}(?!${LETTER})`;
}

const wordsPattern = (name: string) =>
  name
    .split(' ')
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');

/** ชื่อคำเดียว เช่น "น้ำ" ไม่ค้น เพราะจะไปลบคำธรรมดาในข้อความอื่น ต้องตัดคำนำหน้าก่อน "คุณ แดง" ไม่ใช่ชื่อเต็ม */
const isFullName = (name: string) => name.includes(' ');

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
      // ต้องอ่านก่อนลบเบอร์เก่า ประวัติของเบอร์เก่าก็เป็นของลูกค้าคนนี้
      const people = await loadPeople(tx);
      const old = await removeOldPhones(
        tx,
        id,
        logs.flatMap((l) => textsIn(l.detail.phone)),
      );
      const past = await eraseEditLogs(tx, id, new Set([id, ...old.map((c) => c.id)]), people);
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
      await eraseMentions(
        tx,
        await notUsedByOthers(tx, id, {
          phones: [phone, ...old.map((c) => c.phone), ...past.phones],
          names: [
            customer.name,
            ...old.map((c) => c.name),
            ...own.map((b) => b.guestName),
            ...logs.flatMap((l) => textsIn(l.detail.guestName)),
            ...past.names,
          ]
            .map(withoutTitle)
            .filter(isFullName),
        }),
      );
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
    .returning({ id: customers.id, name: customers.name, phone: customers.phone });

/** ชื่อและเบอร์ของลูกค้า ณ เวลาที่ไล่ประวัติย้อนไปถึง names มีหลายชื่อเมื่อไม่แน่ใจว่าตอนนั้นชื่ออะไร */
interface Person {
  id: number;
  createdAt: number;
  names: Set<string>;
  phone: string;
}

async function loadPeople(tx: Transaction): Promise<Person[]> {
  const rows = await tx
    .select({
      id: customers.id,
      createdAt: customers.createdAt,
      name: customers.name,
      phone: customers.phone,
    })
    .from(customers)
    .where(isNull(customers.erasedAt));
  return rows.map(({ name, ...c }) => ({ ...c, names: new Set([name]) }));
}

/** ค่าก่อนและหลังแก้ ช่องที่ไม่ได้แก้จดไว้เป็นค่าเดียวหรือไม่จดเลย */
const changeOf = (value: unknown): { from: string; to: string } | null =>
  value && typeof value === 'object' ? (value as { from: string; to: string }) : null;

/**
 * ลบรายละเอียดในประวัติการแก้ข้อมูลลูกค้า คืนชื่อและเบอร์เก่าที่แน่ใจว่าเป็นของลูกค้าคนนี้
 *
 * ประวัติเก่าไม่ได้จดเลขลูกค้าไว้ จึงไล่จากใหม่ไปเก่าพร้อมกันทุกคน ว่าตอนนั้นใครใช้ชื่อหรือเบอร์นั้นอยู่
 * เบอร์ซ้ำกันไม่ได้จึงรู้ตัวแน่ ส่วนรายการที่มีแค่ชื่อและชื่อซ้ำกันหลายคน ลบรายละเอียดเพราะดีกว่าลบไม่หมด
 * แต่ไม่เอาชื่อในนั้นไปค้นที่อื่นต่อ เพราะอาจเป็นของอีกคน
 */
async function eraseEditLogs(tx: Transaction, id: number, own: Set<number>, people: Person[]) {
  const edits = await tx
    .select({ id: activityLog.id, at: activityLog.at, detail: activityLog.detail })
    .from(activityLog)
    .where(eq(activityLog.action, 'edit_customer'))
    .orderBy(desc(activityLog.id));
  const found: number[] = [];
  const names: string[] = [];
  const phones: string[] = [];
  for (const { id: logId, at, detail } of edits) {
    const name = changeOf(detail.name);
    const phone = changeOf(detail.phone);
    const nameAfter = name ? name.to : String(detail.name);
    const owners = people.filter((p) => {
      if (detail.customerId !== undefined) return p.id === detail.customerId;
      if (p.createdAt > at) return false;
      return phone ? p.phone === phone.to : p.names.has(nameAfter);
    });
    const certain = owners.length === 1;
    for (const p of owners) {
      if (name) p.names = new Set(certain ? [name.from] : [...p.names, name.from]);
      if (phone) p.phone = phone.from;
    }
    if (!owners.some((p) => own.has(p.id))) continue;
    found.push(logId);
    if (!certain) continue;
    names.push(...textsIn(detail.name));
    phones.push(...textsIn(detail.phone));
  }
  await tx
    .update(activityLog)
    .set({ detail: { customerId: id } })
    .where(inArray(activityLog.id, found));
  return { names, phones };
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

/** เบอร์เปลี่ยนมือหรือชื่อซ้ำกับลูกค้าอีกคน ข้อความที่พูดถึงอาจหมายถึงคนนั้น จึงไม่แทนให้ คืนรูปแบบที่ใช้ค้น */
async function notUsedByOthers(
  tx: Transaction,
  id: number,
  { names, phones }: { names: string[]; phones: string[] },
): Promise<string> {
  // ให้ฐานข้อมูลคัดเฉพาะชื่อที่ลงท้ายเหมือนกันมาก่อน แล้วค่อยตัดคำนำหน้าเทียบกัน
  const endings = sql.param(names.map((name) => `${wordsPattern(comparable(name))}\\s*$`));
  const others = await tx
    .select({ name: customers.name, phone: customers.phone })
    .from(customers)
    .where(
      and(
        ne(customers.id, id),
        or(sql`${customers.name} ~ any(${endings}::text[])`, inArray(customers.phone, phones)),
      ),
    );
  const guests = await tx
    .select({ name: bookings.guestName })
    .from(bookings)
    .where(and(ne(bookings.customerId, id), sql`${bookings.guestName} ~ any(${endings}::text[])`));
  const takenPhones = new Set(others.map((c) => c.phone));
  const takenNames = new Set([...others, ...guests].map((c) => comparable(c.name)));
  const freePhones = phones.filter((phone) => !takenPhones.has(phone));
  const freeNames = names.filter((name) => !takenNames.has(comparable(name)));
  return [...new Set([...freePhones.map(phonePattern), ...freeNames.map(namePattern)])].join('|');
}

/** แทนเฉพาะค่าที่เป็นข้อความ ชื่อช่อง ตัวเลข และลำดับอยู่เหมือนเดิม */
function replaceIn(value: unknown, pattern: RegExp): unknown {
  if (typeof value === 'string') return value.replace(pattern, ERASED_NAME);
  if (Array.isArray(value)) return value.map((v) => replaceIn(v, pattern));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, replaceIn(v, pattern)]));
}

/** ชื่อและเบอร์ที่มีคนพิมพ์ไว้ที่อื่น เช่น โน้ตรายจ่าย เหตุผลปิดวัน หรือโน้ตของลูกค้าอีกคน */
async function eraseMentions(tx: Transaction, pattern: string) {
  for (const [table, column] of FREE_TEXT)
    await tx.execute(sql`update ${table}
      set ${sql.identifier(column.name)} = regexp_replace(${column}, ${pattern}, ${ERASED_NAME}, 'g')
      where ${column} ~ ${pattern}`);
  // ค้นใน JSON ทั้งก้อนไม่ได้ เครื่องหมาย " และ \ ในนั้นเขียนไม่เหมือนที่คนพิมพ์ จึงต้องดูทีละค่า
  const logs = await tx
    .select({ id: activityLog.id, detail: activityLog.detail })
    .from(activityLog)
    .where(
      sql`exists (select 1 from jsonb_path_query(${activityLog.detail}::jsonb, '$.**') as part (value)
        where jsonb_typeof(value) = 'string' and value #>> '{}' ~ ${pattern})`,
    );
  const cleaned = logs.map((l) => ({
    id: l.id,
    detail: replaceIn(l.detail, new RegExp(pattern, 'g')),
  }));
  await tx.execute(sql`update ${activityLog} set detail = cleaned.detail
    from json_to_recordset(${JSON.stringify(cleaned)}::json) as cleaned (id int, detail json)
    where ${activityLog.id} = cleaned.id`);
}
