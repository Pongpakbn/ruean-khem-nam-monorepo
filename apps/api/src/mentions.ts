import {
  activityLog,
  bookings,
  customers,
  expenses,
  holidays,
  itemChecks,
  items,
  nights,
  repairs,
  sitePhotos,
  waterReports,
} from '@rkn/db/schema';
import { ERASED_NAME } from '@rkn/shared';
import { inArray, or, sql } from 'drizzle-orm';
import type { Transaction } from './db.ts';

/**
 * ช่องที่พิมพ์อะไรก็ได้และไม่ได้ผูกกับลูกค้า อาจมีคนพิมพ์ชื่อหรือเบอร์ไว้ เพิ่มช่องแบบนี้ในตารางไหนต้องเพิ่มตรงนี้ด้วย
 * ไม่รวมค่าตั้ง เพราะเป็นเบอร์และชื่อบัญชีของที่พัก ถ้าคนในบ้านเคยลงจองไว้ เบอร์บนเว็บจะหาย
 */
const FREE_TEXT = [
  [customers, customers.note],
  [bookings, bookings.note],
  [bookings, bookings.cancelReason],
  [nights, nights.closedReason],
  [expenses, expenses.note],
  [repairs, repairs.title],
  [repairs, repairs.note],
  [items, items.name],
  [items, items.location],
  [items, items.note],
  [waterReports, waterReports.note],
  [holidays, holidays.name],
  [sitePhotos, sitePhotos.caption],
] as const;

// ใช้ทั้งใน PostgreSQL (หาแถว) และ JavaScript (แทนข้อความในประวัติ) จึงเขียนเฉพาะแบบที่สองฝั่งเข้าใจตรงกัน
const LETTER = '[a-zA-Z0-9ก-๙]';
/** คำนำหน้าที่พิมพ์ติดกับชื่อแล้วยังถือว่าเป็นคำนำหน้า */
const CLEAR_TITLE =
  '(?:คุณ|นางสาว|นาย|พี่|น\\.ส\\.|ด\\.ช\\.|ด\\.ญ\\.|ดร\\.|[Mm][Rr][Ss]?\\.|[Mm][Ss]\\.)';
/** ถ้าพิมพ์ติดกับชื่อจะแยกไม่ออกจากชื่อจริง เช่น "นางฟ้า" "น้องนุช" "อารี" */
const UNCLEAR_TITLE = '(?:นาง|น้อง|ป้า|ลุง|น้า|อา|ยาย|เจ๊|เจ้|เฮีย|เสี่ย|หมอ|ครู|อาจารย์)';
/** พิมพ์ไม่มีจุด ต้องเว้นวรรคก่อนชื่อจึงจะรู้ว่าเป็นคำนำหน้า */
const TITLE_WITHOUT_DOT = '(?:นส|ดช|ดญ|ดร|[Mm][Rr][Ss]?|[Mm][Ss]|[Mm]iss)';
/** ตัวที่ขึ้นต้นคำได้ กัน "คุณากร" กับ "นายิกา" ถูกมองว่ามีคำนำหน้า */
const WORD_START = '(?=[a-zA-Zก-ฮเ-ไ])';
const SPACED_TITLE = `(?:${CLEAR_TITLE}|${UNCLEAR_TITLE}|${TITLE_WITHOUT_DOT})\\s+`;
const CLEAR_TITLES = new RegExp(`^(?:${SPACED_TITLE}|${CLEAR_TITLE}${WORD_START})+`);
const ALL_TITLES = new RegExp(
  `^(?:${SPACED_TITLE}|(?:${CLEAR_TITLE}|${UNCLEAR_TITLE})${WORD_START})+`,
);

const tidy = (name: string) => name.trim().replace(/\s+/g, ' ');
/** ชื่อที่ใช้ค้น ตัดเฉพาะคำนำหน้าที่แน่ใจ */
const withoutTitle = (name: string) => tidy(name).replace(CLEAR_TITLES, '');
/** ชื่อที่ใช้เทียบว่าอาจเป็นคนเดียวกับลูกค้าอีกคน ตัดทุกคำที่อาจเป็นคำนำหน้า สงสัยไว้ก่อนจะได้ไม่แก้ข้อความของเขา */
const comparable = (name: string) => tidy(name).replace(ALL_TITLES, '');

const lastWord = (name: string) => name.slice(name.lastIndexOf(' ') + 1);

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

/** เบอร์เปลี่ยนมือหรือชื่อซ้ำกับลูกค้าอีกคน ข้อความที่พูดถึงอาจหมายถึงคนนั้น จึงไม่แทนให้ คืนรูปแบบที่ใช้ค้น */
async function notUsedByOthers(
  tx: Transaction,
  { names, phones }: { names: string[]; phones: string[] },
): Promise<string> {
  // ให้ฐานข้อมูลคัดเฉพาะชื่อที่ลงท้ายเหมือนกันมาก่อน แล้วค่อยตัดคำนำหน้าเทียบกัน
  const endings = sql.param(names.map((name) => `${wordsPattern(lastWord(name))}\\s*$`));
  const others = await tx
    .select({ name: customers.name, phone: customers.phone })
    .from(customers)
    .where(or(sql`${customers.name} ~ any(${endings}::text[])`, inArray(customers.phone, phones)));
  const guests = await tx
    .select({ name: bookings.guestName })
    .from(bookings)
    .where(sql`${bookings.guestName} ~ any(${endings}::text[])`);
  const takenPhones = new Set(others.map((c) => c.phone));
  const takenNames = new Set([...others, ...guests].map((c) => comparable(c.name)));
  const freePhones = phones.filter((phone) => !takenPhones.has(phone));
  // คำเรียกมีไม่รู้จบ เช่น "ช่าง แดง" ถ้ามีลูกค้าอีกคนชื่อ "แดง" คำหน้าอาจเป็นแค่คำเรียกเขา
  const freeNames = names.filter(
    (name) => !takenNames.has(comparable(name)) && !takenNames.has(lastWord(name)),
  );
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
export async function eraseMentions(
  tx: Transaction,
  { names, phones }: { names: string[]; phones: string[] },
) {
  const pattern = await notUsedByOthers(tx, {
    // ช่องเบอร์ในประวัติอาจถูกแทนด้วยข้อความไปแล้ว ถ้าไม่มีตัวเลข รูปแบบที่ได้จะไปตรงกับทุกข้อความ
    phones: phones.filter((phone) => phone.replace(/\D/g, '').length >= 9),
    names: names.map(withoutTitle).filter(isFullName),
  });
  if (!pattern) return;
  for (const [table, column] of FREE_TEXT)
    await tx.execute(sql`update ${table}
      set ${sql.identifier(column.name)} = regexp_replace(${column}, ${pattern}, ${ERASED_NAME}, 'g')
      where ${column} ~ ${pattern}`);
  const replaced = (key: string) =>
    sql`regexp_replace(issue ->> ${key}, ${pattern}, ${ERASED_NAME}, 'g')`;
  await tx.execute(sql`update ${itemChecks} set issues =
    (select jsonb_agg(issue || jsonb_build_object('name', ${replaced('name')}, 'note', ${replaced('note')}))
      from jsonb_array_elements(${itemChecks.issues}) as issue)
    where exists (select 1 from jsonb_array_elements(${itemChecks.issues}) as issue
      where issue ->> 'name' ~ ${pattern} or issue ->> 'note' ~ ${pattern})`);
  // ค้นใน JSON ทั้งก้อนไม่ได้ เครื่องหมาย " และ \ ในนั้นเขียนไม่เหมือนที่คนพิมพ์ จึงต้องดูทีละค่า
  const logs = await tx
    .select({ id: activityLog.id, detail: activityLog.detail })
    .from(activityLog)
    .where(
      sql`exists (select 1 from jsonb_path_query(${activityLog.detail}::jsonb, '$.**') as part (value)
        where jsonb_typeof(value) = 'string' and value #>> '{}' ~ ${pattern})`,
    );
  await saveDetails(
    tx,
    logs.map((l) => ({ id: l.id, detail: replaceIn(l.detail, new RegExp(pattern, 'g')) })),
  );
}

/** แก้รายละเอียดในประวัติหลายรายการด้วยคำสั่งเดียว */
export const saveDetails = (tx: Transaction, rows: { id: number; detail: unknown }[]) =>
  tx.execute(sql`update ${activityLog} set detail = cleaned.detail
    from json_to_recordset(${JSON.stringify(rows)}::json) as cleaned (id int, detail json)
    where ${activityLog.id} = cleaned.id`);
