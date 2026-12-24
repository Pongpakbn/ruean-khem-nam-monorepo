import { bookings, customers } from '@rkn/db/schema';
import { inArray, max, sql } from 'drizzle-orm';
import type { Db, Transaction } from './db.ts';

const isUnknown = sql`${customers.phone} like 'unknown-%'`;
/** ช่องเบอร์ในตารางห้ามว่างและห้ามซ้ำ จึงใส่คำแทนไว้ ห้ามส่งคำนั้นไปที่หน้าจอ */
export const shownPhone = sql<string>`case when ${isUnknown} then '' else ${customers.phone} end`;

interface Row {
  id: string;
  guestName: string;
}

/**
 * แยกการจองไปรายชื่อใหม่ที่ยังไม่รู้เบอร์ รายการละชื่อ เพราะอาจเป็นคนละคนกัน
 * ไม่แตะอย่างอื่นของการจอง
 */
export async function moveToUnknown(tx: Transaction, rows: Row[], now: number) {
  if (rows.length === 0) return;
  const people = rows.map((b) => ({
    bookingId: b.id,
    name: b.guestName,
    phone: `unknown-${crypto.randomUUID()}`,
    createdAt: now,
  }));
  await tx.insert(customers).values(people);
  await tx.execute(sql`update ${bookings} set customer_id = ${customers.id}
    from ${customers}
    join json_to_recordset(${JSON.stringify(people)}::json) as moved ("bookingId" text, phone text)
      on moved.phone = ${customers.phone}
    where ${bookings.id} = moved."bookingId"`);
}

/** การจองที่ยังไม่รู้เบอร์ เรียงตามวันเข้าพัก ใส่เบอร์แล้วจะหายไปจากตรงนี้เอง ไม่มีคืน null */
export async function unknownPhones(
  db: Pick<Db, 'select'>,
): Promise<{ at: number; message: string } | null> {
  const unknown = db.select({ id: customers.id }).from(customers).where(isUnknown);
  const [rows, [latest]] = await Promise.all([
    db
      .select({ id: bookings.id, checkIn: bookings.checkIn })
      .from(bookings)
      .where(inArray(bookings.customerId, unknown))
      .orderBy(bookings.checkIn),
    db
      .select({ at: max(customers.createdAt) })
      .from(customers)
      .where(isUnknown),
  ]);
  if (rows.length === 0) return null;
  const list = rows.map((b) => `${b.id} เข้าพัก ${b.checkIn}`).join(', ');
  return {
    at: latest?.at ?? 0,
    message: `ต้องตรวจเบอร์ของการจอง ${list} ในไฟล์ที่กู้ รายการนี้อยู่ในรายชื่อเดียวกับคนที่ลบข้อมูลไปแล้ว ระบบเก็บชื่อ โน้ต สถานะ และวันไว้ครบ แต่เอาเบอร์ออก เพราะเป็นเบอร์ของคนที่ลบ ดูว่าเป็นของใคร แล้วใส่เบอร์ในหน้าลูกค้าของรายการนั้น ถ้าเป็นของคนที่ขอลบ ใส่เบอร์ของเขาแล้วลบข้อมูลอีกครั้ง`,
  };
}
