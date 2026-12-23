import {
  activityLog,
  bookings,
  customers,
  files,
  itemChecks,
  nights,
  payments,
} from '@rkn/db/schema';
import {
  actionsFor,
  addDays,
  BOOKING_STATUSES,
  type BookingActionInput,
  type BookingDetail,
  type BookingView,
  cancellationPolicy,
  canDo,
  canEdit,
  daysBetween,
  depositFor,
  type EditBooking,
  hasLateMoney,
  holdUntil,
  type NewBooking,
  nightsOf,
  type PaymentKind,
  type PaymentMethod,
  quote,
  type Rates,
  ratesOf,
  refundOnCancel,
  refundOwed,
  type Settings,
  STATUS_LABEL,
  type Stay,
  signed,
  staySchema,
  todayInThailand,
} from '@rkn/shared';
import {
  and,
  desc,
  eq,
  getTableColumns,
  gt,
  gte,
  inArray,
  ne,
  or,
  type SQLWrapper,
  sql,
} from 'drizzle-orm';
import type { Context } from './context.ts';
import {
  type Db,
  expireHolds,
  loadHolidays,
  loadSettings,
  logActivity,
  runBatch,
  sweep,
  takeNights,
} from './db.ts';
import { type Image, insertFile } from './files.ts';
import { AppError, firstIssue } from './http.ts';

type BookingRow = typeof bookings.$inferSelect;
type BookingWithPhone = BookingRow & { phone: string; paid: number };

export const selectBookings = (db: Db) =>
  db
    .select({
      ...getTableColumns(bookings),
      phone: customers.phone,
      paid: sql<number>`coalesce((
        select sum(case when kind = 'refund' then -amount else amount end)
        from payments where booking_id = ${bookings.id} and kind <> 'damage'
      ), 0)::int`,
    })
    .from(bookings)
    .innerJoin(customers, eq(customers.id, bookings.customerId));

/** ข้อมูลที่หน้าจอต้องใช้ รวมปุ่มที่กดได้และผลของกติกายกเลิกวันนี้ */
export function present(b: BookingWithPhone, settings: Settings, now: number): BookingView {
  return {
    ...b,
    balance: b.total - b.paid,
    extraBedPricePending: b.extraBeds > 0 && b.rates.extraBedPrice === null,
    actions: actionsFor(b.status),
    editable: canEdit(b.status) || hasLateMoney(b),
    policy: cancellationPolicy(b, todayInThailand(now), settings),
  };
}

async function load(ctx: Context, id: string): Promise<BookingWithPhone> {
  const { db, now } = ctx;
  await expireHolds(db, now);
  const [row] = await selectBookings(db).where(eq(bookings.id, id));
  if (!row) throw new AppError('not_found', 'ไม่พบการจองนี้');
  return row;
}

export async function getBooking(ctx: Context, id: string): Promise<BookingDetail> {
  const row = await load(ctx, id);
  const [settings, activity, paid, slips, checks, others] = await Promise.all([
    loadSettings(ctx.db),
    ctx.db
      .select()
      .from(activityLog)
      .where(eq(activityLog.bookingId, id))
      .orderBy(desc(activityLog.id)),
    ctx.db.select().from(payments).where(eq(payments.bookingId, id)).orderBy(payments.id),
    ctx.db
      .select({ id: files.id, createdAt: files.createdAt })
      .from(files)
      .where(eq(files.bookingId, id))
      .orderBy(files.createdAt),
    ctx.db.select().from(itemChecks).where(eq(itemChecks.bookingId, id)),
    ctx.db
      .select({ id: bookings.id, status: bookings.status })
      .from(bookings)
      .where(eq(bookings.customerId, row.customerId)),
  ]);
  const count = (...s: BookingRow['status'][]) =>
    others.filter((o) => o.id !== id && s.includes(o.status)).length;
  const check = checks[0];
  return {
    ...present(row, settings, ctx.now),
    activity,
    payments: paid.map(({ createdAt, createdBy, ...p }) => p),
    slips,
    check: check ? { at: check.at, actor: check.actor, issues: check.issues } : null,
    history: { visits: count('checked_in', 'checked_out'), noShows: count('no_show') },
  };
}

function checkCapacity(stay: Stay, settings: Settings) {
  if (settings.campMaxGuests !== null && stay.campGuests > settings.campMaxGuests)
    throw new AppError('invalid', `ลานรับได้ไม่เกิน ${settings.campMaxGuests} คน`, {
      field: 'campGuests',
    });
  if (settings.extraBedCount !== null && stay.extraBeds > settings.extraBedCount)
    throw new AppError('invalid', `เตียงเสริมมี ${settings.extraBedCount} เตียง`, {
      field: 'extraBeds',
    });
}

const pastCheckIn = (message = 'วันเข้าพักผ่านไปแล้ว') =>
  new AppError('invalid', message, { field: 'checkIn' });

function checkTotal(total: number) {
  if (total < 0) throw new AppError('invalid', 'ลดเกินยอดรวม', { field: 'adjustment' });
}

/** ลูกค้าเบอร์เดิมเป็นคนเดิม ชื่อที่แจ้งรอบนี้เก็บไว้กับการจอง ไม่ทับชื่อเดิมของลูกค้า */
const ensureCustomer = (db: Db, name: string, phone: string, now: number) =>
  db.insert(customers).values({ name, phone, createdAt: now }).onConflictDoNothing();
const customerIdOf = (phone: string) =>
  sql<number>`(select id from customers where phone = ${phone})`;

// ตัดตัวที่อ่านสับสนออก (0 O 1 I L) เพราะต้องบอกกันทางโทรศัพท์
const ID_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newId = () => {
  const bytes = crypto.getRandomValues(new Uint32Array(6));
  return `K-${Array.from(bytes, (n) => ID_CHARS[n % ID_CHARS.length]).join('')}`;
};

export async function createBooking(ctx: Context, input: NewBooking) {
  const { db, user, now } = ctx;
  const today = todayInThailand(now);
  // ลงแขกที่พักอยู่แล้วหรือรายการเก่าจากสมุดได้ แต่กันวันรอโอนย้อนหลังไม่มีความหมาย
  if (input.checkIn < today && !input.waiveDeposit)
    throw pastCheckIn('วันเข้าพักผ่านไปแล้ว ลงย้อนหลังได้เฉพาะแบบไม่ต้องมัดจำ');
  const [settings, holidays] = await Promise.all([
    loadSettings(db),
    loadHolidays(db, input.checkIn, input.checkOut),
  ]);
  checkCapacity(input, settings);
  const rates = ratesOf(settings);
  const price = quote(input, rates, holidays, input.adjustment);
  checkTotal(price.total);
  const id = newId();
  const list = nightsOf(input.checkIn, input.checkOut);
  await runBatch(
    db,
    [
      ...sweep(now),
      ensureCustomer(db, input.guestName, input.phone, now),
      db.insert(bookings).values({
        id,
        customerId: customerIdOf(input.phone),
        guestName: input.guestName,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        originalCheckIn: input.checkIn,
        cabin: input.cabin,
        campGuests: input.campGuests,
        extraBeds: input.extraBeds,
        adults: input.adults,
        children: input.children,
        source: input.source,
        note: input.note,
        rates,
        adjustment: input.adjustment,
        total: price.total,
        deposit: input.waiveDeposit ? 0 : price.deposit,
        depositWaived: input.waiveDeposit,
        status: input.waiveDeposit ? 'confirmed' : 'pending_deposit',
        holdExpiresAt: input.waiveDeposit ? null : holdUntil(input.checkIn, today, now, settings),
        createdAt: now,
        updatedAt: now,
      }),
      takeNights(id, list),
      logActivity(db, {
        at: now,
        actor: user,
        action: 'create',
        bookingId: id,
        detail: { checkIn: input.checkIn, checkOut: input.checkOut, total: price.total },
      }),
    ],
    list,
  );
  return getBooking(ctx, id);
}

/**
 * แก้รายการเฉพาะเมื่อยังเป็นรุ่นที่ผู้ใช้เห็นอยู่
 * ถ้ามีคนอื่นแก้ไปก่อน version จะกลายเป็น -1 ซึ่งผิดกฎของตาราง ทั้ง batch จึงถูกยกเลิก
 */
const updateBooking = (
  ctx: Context,
  id: string,
  version: number,
  values: Partial<Omit<typeof bookings.$inferInsert, 'customerId'>> & {
    customerId?: ReturnType<typeof customerIdOf>;
  },
) =>
  ctx.db
    .update(bookings)
    .set({
      ...values,
      version: sql`case when ${bookings.version} = ${version} then ${version + 1} else -1 end`,
      updatedAt: ctx.now,
    })
    .where(eq(bookings.id, id));

const releaseNights = (db: Db, id: string, from?: string) =>
  db
    .delete(nights)
    .where(and(eq(nights.bookingId, id), from ? gte(nights.night, from) : undefined));

/** เปลี่ยนแล้วต้องคิดราคาใหม่ จำนวนผู้ใหญ่กับเด็กไม่มีผลกับราคา */
const PRICED: (keyof Stay)[] = ['checkIn', 'checkOut', 'cabin', 'campGuests', 'extraBeds'];

/** รายการที่โอนช้าแก้ได้ทางเดียวคือย้ายไปวันอื่น แล้วกลับมาเป็น "จองแล้ว" ด้วยเงินที่โอนมา */
export async function editBooking(ctx: Context, id: string, input: EditBooking) {
  const { db, user, now } = ctx;
  const { version, phone, ...changes } = input;
  const today = todayInThailand(now);
  const b = await load(ctx, id);
  const late = hasLateMoney(b);
  if (!canEdit(b.status) && !late)
    throw new AppError('not_allowed', `รายการนี้${STATUS_LABEL[b.status]}แล้ว แก้ไม่ได้`);

  const next = { ...b, ...changes, phone: phone ?? b.phone };
  const parsed = staySchema.safeParse(next);
  if (!parsed.success) throw firstIssue(parsed.error);
  const stay = parsed.data;

  const fields = [
    'checkIn',
    'checkOut',
    'cabin',
    'campGuests',
    'extraBeds',
    'adults',
    'children',
    'guestName',
    'phone',
    'note',
    'adjustment',
  ] as const;
  const datesChanged = stay.checkIn !== b.checkIn || stay.checkOut !== b.checkOut;
  if (late && !datesChanged)
    throw new AppError('invalid', 'เลือกวันใหม่ ถ้าใช้วันเดิมให้กดนำกลับมา', { field: 'checkIn' });
  const changed = fields.filter((f) => next[f] !== b[f]);
  if (changed.length === 0) return getBooking(ctx, id);
  const stayChanged = PRICED.some((k) => stay[k] !== b[k]);
  const values: Parameters<typeof updateBooking>[3] = {
    ...changes,
    ...(late ? { status: 'confirmed' } : {}),
  };

  if (stayChanged) {
    const [settings, holidays] = await Promise.all([
      loadSettings(db),
      loadHolidays(db, stay.checkIn, stay.checkOut),
    ]);
    checkCapacity(stay, settings);
    // ใช้ราคาตอนจอง ยกเว้นเตียงเสริมที่ตอนนั้นยังไม่มีราคา
    const rates: Rates = {
      ...b.rates,
      extraBedPrice: b.rates.extraBedPrice ?? settings.extraBedPrice,
    };
    const price = quote(stay, rates, holidays, next.adjustment);
    checkTotal(price.total);
    values.rates = rates;
    values.total = price.total;
    if (b.status === 'pending_deposit' || b.status === 'pending_review')
      values.deposit = price.deposit;

    if (stay.checkIn !== b.checkIn) {
      if (b.status === 'checked_in')
        throw new AppError('not_allowed', 'ลูกค้าเข้าพักแล้ว เปลี่ยนวันเข้าพักไม่ได้');
      if (stay.checkIn < today) throw pastCheckIn();
      const daysLeft = daysBetween(today, b.checkIn);
      if (b.status === 'confirmed' && (daysLeft < settings.fullRefundDays || b.lateMoves > 0))
        values.lateMoves = b.lateMoves + 1;
      else values.originalCheckIn = stay.checkIn;
      if (b.holdExpiresAt !== null)
        values.holdExpiresAt = Math.min(
          b.holdExpiresAt,
          holdUntil(stay.checkIn, today, now, settings),
        );
    }
    if (stay.checkOut <= today && datesChanged)
      throw new AppError('invalid', 'วันออกต้องอยู่หลังวันนี้', { field: 'checkOut' });
  } else if (next.adjustment !== b.adjustment) {
    // ปรับแค่ส่วนต่าง ไม่คิดใหม่ทั้งรายการ วันหยุดที่เพิ่มทีหลังจะได้ไม่เปลี่ยนราคาที่ตกลงไว้
    values.total = b.total - b.adjustment + next.adjustment;
    checkTotal(values.total);
    if (b.status === 'pending_deposit' || b.status === 'pending_review')
      values.deposit = depositFor(values.total, b.rates);
  }

  const list = nightsOf(stay.checkIn, stay.checkOut);
  await runBatch(
    db,
    [
      ...sweep(now),
      ...(phone ? [ensureCustomer(db, next.guestName, phone, now)] : []),
      updateBooking(ctx, id, version, {
        ...values,
        ...(phone ? { customerId: customerIdOf(phone) } : {}),
      }),
      ...(datesChanged ? [releaseNights(db, id), takeNights(id, list)] : []),
      logActivity(db, {
        at: now,
        actor: user,
        action: datesChanged ? 'move' : 'edit',
        bookingId: id,
        detail: {
          ...Object.fromEntries(changed.map((f) => [f, { from: b[f], to: next[f] }])),
          ...(values.total !== undefined && values.total !== b.total
            ? { total: { from: b.total, to: values.total } }
            : {}),
        },
      }),
    ],
    list,
  );
  return getBooking(ctx, id);
}

/**
 * ตั้งราคาเตียงเสริมแล้ว เติมลงในการจองที่รับไว้ตอนยังไม่มีราคา ทั้งที่ยังไม่จบและที่ยังนำกลับมาได้
 * มัดจำคงเดิม เพราะแจ้งยอดลูกค้าไปแล้ว ส่วนที่เพิ่มเก็บวันเข้าพัก
 */
export async function fillExtraBedPrice(ctx: Context, extraBedPrice: number) {
  const { db, user, now } = ctx;
  const waiting = await db
    .select()
    .from(bookings)
    .where(
      and(
        gt(bookings.extraBeds, 0),
        sql`${bookings.rates} ->> 'extraBedPrice' is null`,
        ne(bookings.status, 'checked_out'),
        or(
          inArray(bookings.status, BOOKING_STATUSES.filter(canEdit)),
          gt(bookings.checkOut, todayInThailand(now)),
        ),
      ),
    );
  return waiting.flatMap((b) => {
    // บวกเฉพาะค่าเตียง ไม่คิดใหม่ทั้งรายการ วันหยุดที่เพิ่มทีหลังจะได้ไม่เปลี่ยนราคาที่ตกลงไว้
    const total = b.total + b.extraBeds * daysBetween(b.checkIn, b.checkOut) * extraBedPrice;
    return [
      updateBooking(ctx, b.id, b.version, { rates: { ...b.rates, extraBedPrice }, total }),
      logActivity(db, {
        at: now,
        actor: user,
        action: 'edit',
        bookingId: b.id,
        detail: {
          extraBedPrice: { from: null, to: extraBedPrice },
          total: { from: b.total, to: total },
        },
      }),
    ];
  });
}

export async function actOnBooking(ctx: Context, id: string, input: BookingActionInput) {
  const { db, user, now } = ctx;
  const today = todayInThailand(now);
  const b = await load(ctx, id);
  if (!canDo(input.action, b.status))
    throw new AppError('not_allowed', `รายการนี้สถานะ "${STATUS_LABEL[b.status]}" ทำแบบนี้ไม่ได้`);

  const settings = await loadSettings(db);
  const newHold = () => holdUntil(b.checkIn, today, now, settings);
  const detail: Record<string, unknown> = {};
  let values: Parameters<typeof updateBooking>[3] = {};
  /** ปล่อยคืนตั้งแต่วันไหน all = ทุกคืน */
  let release: 'all' | 'from_today' | null = null;
  let retake: string[] = [];
  const money: SQLWrapper[] = [];
  const pay = (kind: PaymentKind, amount: number, method: PaymentMethod) => {
    money.push(
      db.insert(payments).values({
        bookingId: id,
        kind,
        amount,
        method,
        paidOn: today,
        createdAt: now,
        createdBy: user,
      }),
    );
    Object.assign(detail, { amount, method });
  };
  const collect = (amount: number, method: PaymentMethod) => {
    const left = b.total - b.paid;
    if (amount > left)
      throw new AppError(
        'invalid',
        `ยอดที่ต้องเก็บเหลือ ${Math.max(0, left).toLocaleString('th-TH')} บาท`,
        {
          field: 'amount',
        },
      );
    pay('balance', amount, method);
  };

  switch (input.action) {
    case 'receive_deposit': {
      const amount = input.amount ?? b.deposit;
      if (amount > b.total) throw new AppError('invalid', 'ยอดมัดจำเกินยอดรวม', { field: 'amount' });
      values = { status: 'confirmed', depositPaid: amount, holdExpiresAt: null };
      pay('deposit', amount, input.method);
      break;
    }
    case 'receive_late': {
      const depositPaid = b.paid + input.amount;
      if (depositPaid > b.total)
        throw new AppError('invalid', 'ยอดที่โอนเกินยอดรวม', { field: 'amount' });
      values = { depositPaid };
      pay('deposit', input.amount, input.method);
      break;
    }
    case 'reject_slip':
      values = { status: 'pending_deposit', holdExpiresAt: newHold() };
      break;
    case 'waive_deposit':
      values = { status: 'confirmed', depositWaived: true, deposit: 0, holdExpiresAt: null };
      break;
    case 'extend_hold':
      values = { holdExpiresAt: newHold() };
      break;
    case 'check_in':
      if (today < b.checkIn) throw new AppError('not_allowed', 'ยังไม่ถึงวันเข้าพัก');
      values = { status: 'checked_in' };
      if (input.payment) collect(input.payment.amount, input.payment.method);
      break;
    case 'check_out':
      values = { status: 'checked_out' };
      if (input.payment) collect(input.payment.amount, input.payment.method);
      release = 'from_today';
      break;
    case 'no_show':
      if (today < b.checkIn) throw new AppError('not_allowed', 'ยังไม่ถึงวันเข้าพัก');
      // มัดจำไม่คืน แต่ค่าที่พักที่จ่ายล่วงหน้าเกินมัดจำต้องคืน
      values = { status: 'no_show', refundDue: refundOnCancel('guest', b, { refund: 0 }) };
      release = 'from_today';
      break;
    case 'cancel': {
      const refundDue = refundOnCancel(input.by, b, cancellationPolicy(b, today, settings));
      values = {
        status: 'cancelled',
        cancelledBy: input.by,
        cancelReason: input.reason,
        refundDue,
        holdExpiresAt: null,
      };
      Object.assign(detail, { by: input.by, reason: input.reason, refundDue });
      release = 'all';
      break;
    }
    case 'restore': {
      if (b.checkOut <= today) throw new AppError('not_allowed', 'เลยวันออกแล้ว นำกลับมาไม่ได้');
      // คืนเงินไปแล้วเท่ากับยังไม่ได้มัดจำ ต้องโอนใหม่
      const depositPaid = Math.min(b.depositPaid, b.paid);
      const settled = b.depositWaived || depositPaid > 0;
      values = {
        depositPaid,
        refundedOn: null,
        status: settled ? 'confirmed' : 'pending_deposit',
        holdExpiresAt: settled ? null : newHold(),
        cancelledBy: null,
        cancelReason: null,
        refundDue: null,
      };
      detail.from = b.status;
      release = 'all';
      retake = nightsOf(b.checkIn, b.checkOut);
      break;
    }
    case 'receive_payment':
      if (input.kind === 'balance') collect(input.amount, input.method);
      else pay('damage', input.amount, input.method);
      detail.kind = input.kind;
      break;
    case 'pay_refund': {
      const owed = refundOwed({ ...b, balance: b.total - b.paid });
      if (owed === 0) throw new AppError('not_allowed', 'ไม่มียอดต้องคืน');
      // refundedOn ใช้กับยอดคืนตอนยกเลิกเท่านั้น คืนเงินที่รับเกินดูจากรายการเงิน
      if (b.refundDue) values = { refundedOn: today };
      if (b.status === 'expired') values = { depositPaid: 0 };
      pay('refund', owed, input.method);
      break;
    }
    case 'void_payment': {
      // ถอยทีละรายการจากล่าสุด ยอดในแต่ละขั้นจึงกลับไปเหมือนก่อนกดเสมอ
      const [last] = await db
        .select()
        .from(payments)
        .where(eq(payments.bookingId, id))
        .orderBy(desc(payments.id))
        .limit(1);
      if (last?.id !== input.paymentId)
        throw new AppError('not_allowed', 'เอาออกได้เฉพาะรายการเงินล่าสุด');
      money.push(db.delete(payments).where(eq(payments.id, last.id)));
      Object.assign(detail, { kind: last.kind, amount: last.amount });
      if (b.status === 'expired') {
        // หมดเวลาแล้ว เงินทุกบาทที่ยังอยู่กับเรานับเป็นมัดจำ
        if (last.kind !== 'damage') values = { depositPaid: b.paid - signed(last) };
        break;
      }
      if (last.kind === 'refund') {
        // ยอดที่ต้องคืนตอนยกเลิกคิดหลังคืนเงินก้อนนี้ไปแล้ว เอาออกตอนนี้ยอดจะผิด
        if (b.refundedOn === null && (b.status === 'cancelled' || b.status === 'no_show'))
          throw new AppError('not_allowed', 'คืนเงินก้อนนี้ก่อนยกเลิก ต้องนำการจองกลับมาก่อน');
        values = { refundedOn: null };
      }
      if (last.kind === 'deposit') {
        if (b.status !== 'confirmed')
          throw new AppError('not_allowed', 'เอามัดจำออกได้ตอนที่สถานะเป็น "จองแล้ว" เท่านั้น');
        const depositPaid = Math.max(0, b.depositPaid - last.amount);
        values =
          depositPaid > 0
            ? { depositPaid }
            : { depositPaid, status: 'pending_deposit', holdExpiresAt: newHold() };
      }
      // เงินที่รับก่อนยกเลิกเป็นส่วนหนึ่งของยอดคืน ต้องหักออกด้วย
      if (last.kind === 'balance' && b.refundDue)
        values = { refundDue: Math.max(0, b.refundDue - last.amount) };
      break;
    }
  }

  await runBatch(
    db,
    [
      ...sweep(now),
      updateBooking(ctx, id, input.version, values),
      ...money,
      ...(release ? [releaseNights(db, id, release === 'all' ? undefined : today)] : []),
      ...(retake.length > 0 ? [takeNights(id, retake)] : []),
      logActivity(db, { at: now, actor: user, action: input.action, bookingId: id, detail }),
    ],
    retake,
  );
  return getBooking(ctx, id);
}

/** ช่วงวันแบบรวมวันสุดท้าย */
export const datesIn = (from: string, to: string) => nightsOf(from, addDays(to, 1));

const MAX_SLIPS = 5;

/** แนบสลิปแล้วหยุดนับเวลาโอน รอเราตรวจ */
export async function attachSlip(ctx: Context, id: string, image: Image) {
  const { db, user, now } = ctx;
  const b = await load(ctx, id);
  if (!canEdit(b.status) && !hasLateMoney(b))
    throw new AppError(
      'not_allowed',
      `รายการนี้${STATUS_LABEL[b.status]}แล้ว ${b.status === 'expired' ? 'กดนำกลับมาหรือบันทึกว่าโอนช้าก่อนแนบสลิป' : 'แนบสลิปไม่ได้'}`,
    );
  const slips = await db.select({ id: files.id }).from(files).where(eq(files.bookingId, id));
  if (slips.length >= MAX_SLIPS) throw new AppError('not_allowed', `แนบสลิปได้ไม่เกิน ${MAX_SLIPS} รูป`);
  await runBatch(db, [
    ...sweep(now),
    updateBooking(
      ctx,
      id,
      b.version,
      b.status === 'pending_deposit' ? { status: 'pending_review', holdExpiresAt: null } : {},
    ),
    insertFile(ctx, { id: crypto.randomUUID(), kind: 'slip', bookingId: id, ...image }),
    logActivity(db, { at: now, actor: user, action: 'attach_slip', bookingId: id }),
  ]);
  return getBooking(ctx, id);
}

export async function removeSlip(ctx: Context, id: string, fileId: string) {
  const { db, user, now } = ctx;
  const [b, settings, slips] = await Promise.all([
    load(ctx, id),
    loadSettings(db),
    db.select({ id: files.id }).from(files).where(eq(files.bookingId, id)),
  ]);
  if (!slips.some((s) => s.id === fileId)) throw new AppError('not_found', 'ไม่พบสลิปนี้');
  // ไม่เหลือสลิปให้ตรวจแล้วต้องกลับไปนับเวลาโอน ไม่อย่างนั้นวันจะถูกกันไว้ไม่มีกำหนด
  const back = b.status === 'pending_review' && slips.length === 1;
  await runBatch(db, [
    ...sweep(now),
    updateBooking(
      ctx,
      id,
      b.version,
      back
        ? {
            status: 'pending_deposit',
            holdExpiresAt: holdUntil(b.checkIn, todayInThailand(now), now, settings),
          }
        : {},
    ),
    db.delete(files).where(and(eq(files.id, fileId), eq(files.bookingId, id))),
    logActivity(db, { at: now, actor: user, action: 'remove_slip', bookingId: id }),
  ]);
  return getBooking(ctx, id);
}
