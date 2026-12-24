import { bookings, customers } from '@rkn/db/schema';
import { type Customer, type CustomerDetail, type CustomerEdit, customerStats } from '@rkn/shared';
import { and, desc, eq, isNull, or, sql } from 'drizzle-orm';
import { present, selectBookings } from './bookings.ts';
import type { Context } from './context.ts';
import {
  type Db,
  expireHolds,
  type Guard,
  loadSettings,
  logActivity,
  runBatch,
  type Transaction,
} from './db.ts';
import { AppError } from './http.ts';
import { shownPhone } from './unknown-phone.ts';

const columns = {
  id: customers.id,
  name: customers.name,
  phone: shownPhone,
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

const justChanged = () => new AppError('stale', 'ข้อมูลเพิ่งเปลี่ยนระหว่างที่เปิดหน้านี้ เปิดใหม่แล้วลองอีกครั้ง');

/** ใส่เบอร์ให้แล้ว หรือการจองย้ายไปหาลูกค้าคนอื่นแล้ว ห้ามบันทึกซ้ำ */
async function mustBeUnknown(tx: Transaction, id: number) {
  const { phone } = await findCustomer(tx, id);
  const left = await tx.$count(bookings, eq(bookings.customerId, id));
  if (phone !== '' || left === 0) throw justChanged();
}

/** รายชื่อที่ยังไม่รู้เบอร์ ใส่เบอร์แล้วพบว่าเป็นลูกค้าที่มีอยู่แล้ว ย้ายการจองไปหาคนนั้น */
async function joinCustomer(
  ctx: Context,
  id: number,
  holder: { id: number; phone: string },
): Promise<CustomerDetail> {
  const { db, user, now } = ctx;
  await runBatch(db, [
    async (tx) => {
      await mustBeUnknown(tx, id);
      // อีกคนอาจเพิ่งลบเจ้าของเบอร์หรือแก้เบอร์เขา ย้ายไปแล้วการจองจะอยู่กับคนที่ไม่ใช่
      const stillHolder = await tx.$count(
        customers,
        and(
          eq(customers.id, holder.id),
          eq(customers.phone, holder.phone),
          isNull(customers.erasedAt),
        ),
      );
      if (stillHolder === 0) throw justChanged();
      const moved = await tx
        .update(bookings)
        .set({ customerId: holder.id, version: sql`${bookings.version} + 1` })
        .where(eq(bookings.customerId, id))
        .returning({ id: bookings.id });
      for (const b of moved)
        await logActivity(tx, {
          at: now,
          actor: user,
          action: 'edit',
          bookingId: b.id,
          detail: { phone: { from: '', to: holder.phone }, fromCustomer: id },
        });
    },
  ]);
  return getCustomer(ctx, holder.id);
}

export async function editCustomer(ctx: Context, id: number, input: CustomerEdit) {
  const { db, user, now } = ctx;
  const before = await findCustomer(db, id);
  if (before.phone === '') {
    const [holder] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.phone, input.phone));
    if (holder) return joinCustomer(ctx, id, { ...holder, phone: input.phone });
  }
  const changed = (['name', 'phone', 'note', 'heardFrom'] as const).filter(
    (k) => before[k] !== input[k],
  );
  // มีคนกดลบข้อมูลไปก่อนระหว่างที่เปิดฟอร์มค้างไว้ บันทึกทับแล้วชื่อกับเบอร์จะกลับมา
  const stillThere: Guard = async (tx) => {
    if (before.phone === '') await mustBeUnknown(tx, id);
    else await findCustomer(tx, id);
  };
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
