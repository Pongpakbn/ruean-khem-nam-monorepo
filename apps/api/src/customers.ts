import { bookings, customers } from '@rkn/db/schema';
import { type Customer, type CustomerDetail, type CustomerEdit, customerStats } from '@rkn/shared';
import { and, desc, eq, isNull, or, sql } from 'drizzle-orm';
import { present, selectBookings } from './bookings.ts';
import type { Context } from './context.ts';
import { type Db, expireHolds, type Guard, loadSettings, logActivity, runBatch } from './db.ts';
import { AppError } from './http.ts';

const columns = {
  id: customers.id,
  name: customers.name,
  phone: customers.phone,
  note: customers.note,
  heardFrom: customers.heardFrom,
};

/** คนที่เพิ่งมาหรือกำลังจะมาอยู่บนสุด คนที่ไม่มีการจองเหลือแล้ว (เปลี่ยนเบอร์) ไม่แสดง */
export async function listCustomers({ db, now }: Context, q = ''): Promise<Customer[]> {
  await expireHolds(db, now);
  const digits = /^[\d\s+-]+$/.test(q) ? q.replace(/\D/g, '') : '';
  const people = await db
    .select(columns)
    .from(customers)
    .where(
      and(
        isNull(customers.erasedAt),
        q
          ? or(
              sql`strpos(lower(${customers.name}), lower(${q})) > 0`,
              digits ? sql`strpos(${customers.phone}, ${digits}) > 0` : undefined,
            )
          : undefined,
      ),
    );
  const byCustomer = new Map<number, Awaited<ReturnType<typeof selectBookings>>>();
  for (const b of await selectBookings(db).orderBy(desc(bookings.checkIn)))
    byCustomer.set(b.customerId, [...(byCustomer.get(b.customerId) ?? []), b]);
  return people
    .flatMap((c) => {
      const own = byCustomer.get(c.id);
      const latest = own?.[0]?.checkIn;
      return own && latest ? [{ latest, customer: { ...c, ...customerStats(own) } }] : [];
    })
    .sort((a, b) => b.latest.localeCompare(a.latest))
    .map((x) => x.customer);
}

/** ลูกค้าที่ลบข้อมูลแล้วถือว่าไม่มี */
export async function findCustomer(db: Pick<Db, 'select'>, id: number) {
  const [row] = await db
    .select(columns)
    .from(customers)
    .where(and(eq(customers.id, id), isNull(customers.erasedAt)));
  if (!row) throw new AppError('not_found', 'ไม่พบลูกค้าคนนี้');
  return row;
}

export async function getCustomer({ db, now }: Context, id: number): Promise<CustomerDetail> {
  await expireHolds(db, now);
  const [customer, rows, settings] = await Promise.all([
    findCustomer(db, id),
    selectBookings(db).where(eq(bookings.customerId, id)).orderBy(desc(bookings.checkIn)),
    loadSettings(db),
  ]);
  return {
    ...customer,
    ...customerStats(rows),
    bookings: rows.map((b) => present(b, settings, now)),
  };
}

export async function editCustomer(ctx: Context, id: number, input: CustomerEdit) {
  const { db, user, now } = ctx;
  const before = await findCustomer(db, id);
  const changed = (['name', 'phone', 'note', 'heardFrom'] as const).filter(
    (k) => before[k] !== input[k],
  );
  // มีคนกดลบข้อมูลไปก่อนระหว่างที่เปิดฟอร์มค้างไว้ บันทึกทับแล้วชื่อกับเบอร์จะกลับมา
  const stillThere: Guard = async (tx) => void (await findCustomer(tx, id));
  if (changed.length > 0)
    await runBatch(db, [
      stillThere,
      db.update(customers).set(input).where(eq(customers.id, id)),
      logActivity(db, {
        at: now,
        actor: user,
        action: 'edit_customer',
        detail: {
          customerId: id,
          name: input.name,
          ...Object.fromEntries(changed.map((k) => [k, { from: before[k], to: input[k] }])),
        },
      }),
    ]);
  return getCustomer(ctx, id);
}
