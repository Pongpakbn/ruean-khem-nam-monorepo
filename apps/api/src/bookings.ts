import {
  activityLog,
  bookings,
  customers,
  files,
  itemChecks,
  nights,
  payments,
  slipRefs,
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
  canReceiveLate,
  daysBetween,
  depositFor,
  type EditBooking,
  type HeardFrom,
  hasLateMoney,
  hasLateSlip,
  holdUntil,
  isAutoBooked,
  isMoneyUnchecked,
  isUncheckedLapse,
  LATE_SLIP,
  lockedUntilMoneyChecked,
  MAX_SLIPS,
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
  type SlipCheck,
  STATUS_LABEL,
  type Stay,
  signed,
  staySchema,
  todayInThailand,
  WEB_HOLD,
} from '@rkn/shared';
import {
  and,
  desc,
  eq,
  getTableColumns,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  type SQLWrapper,
  sql,
} from 'drizzle-orm';
import type { Context } from './context.ts';
import {
  bookingChanged,
  type Db,
  expireHolds,
  type Guard,
  loadHolidays,
  loadSettings,
  logActivity,
  runBatch,
  sweep,
  takeNights,
} from './db.ts';
import { type Image, insertFile } from './files.ts';
import { AppError, firstIssue } from './http.ts';
import { webBusy } from './limits.ts';
import { readSlipRef } from './slips.ts';
import { shownPhone } from './unknown-phone.ts';

// รหัสในลิงก์ของลูกค้าไม่ส่งไปที่หน้าจอหลังบ้าน ใช้แค่ค้นหาการจองจากลิงก์
const { publicToken, requestKey, ...bookingColumns } = getTableColumns(bookings);
type BookingRow = Omit<typeof bookings.$inferSelect, 'publicToken' | 'requestKey'>;
type BookingWithPhone = BookingRow & { phone: string; erased: boolean; paid: number };

export const selectBookings = (db: Pick<Db, 'select'>) =>
  db
    .select({
      ...bookingColumns,
      phone: sql<string>`case when ${customers.erasedAt} is null then ${shownPhone} else '' end`,
      erased: sql<boolean>`${customers.erasedAt} is not null`,
      paid: sql<number>`coalesce((
        select sum(case when kind = 'refund' then -amount else amount end)
        from payments where booking_id = ${bookings.id} and kind <> 'damage'
      ), 0)::int`,
    })
    .from(bookings)
    .innerJoin(customers, eq(customers.id, bookings.customerId));

/** ยอดที่ยังต้องเก็บ ติดลบคือรับเกิน */
export const balanceOf = (b: { total: number; paid: number; writtenOff: number }): number =>
  b.total - b.paid - b.writtenOff;

/** ข้อมูลที่หน้าจอต้องใช้ รวมปุ่มที่กดได้และผลของกติกายกเลิกวันนี้ */
export function present(b: BookingWithPhone, settings: Settings, now: number): BookingView {
  const balance = balanceOf(b);
  return {
    ...b,
    balance,
    extraBedPricePending: b.extraBeds > 0 && b.rates.extraBedPrice === null,
    actions: b.erased ? [] : actionsFor({ ...b, balance }),
    editable: !b.erased && (canEdit(b.status) || hasLateMoney(b)),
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

const alreadyErased = () => new AppError('not_allowed', 'รายการนี้ลบข้อมูลลูกค้าไปแล้ว แก้ไม่ได้');

/** โหลดเพื่อแก้ รายการที่ลบข้อมูลลูกค้าแล้วแก้ไม่ได้ ยอดเงินที่เก็บไว้จึงไม่เปลี่ยน และไม่มีข้อมูลใหม่เข้ามา */
async function loadToChange(ctx: Context, id: string): Promise<BookingWithPhone> {
  const row = await load(ctx, id);
  if (row.erased) throw alreadyErased();
  return row;
}

/** ใช้ใน runBatch กับคำสั่งที่ไม่ได้เช็ก version ของการจอง มีคนลบข้อมูลลูกค้าไปก่อนแล้วต้องไม่บันทึก */
export const notErased =
  (id: string): Guard =>
  async (tx) => {
    const [row] = await selectBookings(tx).where(eq(bookings.id, id));
    if (row?.erased) throw alreadyErased();
  };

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
      .select({ id: files.id, createdAt: files.createdAt, check: files.slipCheck })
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

const pastCheckIn = () => new AppError('invalid', 'วันเข้าพักผ่านไปแล้ว', { field: 'checkIn' });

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

/** รายการที่ลูกค้าจองเอง */
export interface FromWeb {
  token: string;
  requestKey: string;
  /** ทั้งเว็บมีรายการที่ยังไม่จบได้กี่รายการ */
  openMax: number;
  /** ยอดที่ลูกค้าเห็นตอนกด */
  seenTotal: number;
  heardFrom?: HeardFrom;
}

const OPEN: BookingRow['status'][] = ['pending_deposit', 'pending_review'];

/** รายการจากเว็บที่ยังรอโอนหรือรอตรวจ */
export const webOpen = (db: Pick<Db, 'select'>) =>
  db
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.source, 'web'), inArray(bookings.status, OPEN)));

/**
 * เบอร์หนึ่งมีรายการจากเว็บที่ยังไม่จบได้รายการเดียว รวมที่ระบบยืนยันจากสลิปแต่ยังไม่เช็กเงิน
 * QR บนสลิปไม่ได้บอกว่าเงินเข้าจริง ไม่นับด้วยแล้วสลิปปลอมหลายใบจะกันวันได้ไม่จำกัด
 */
const phoneFree =
  (phone: string): Guard =>
  async (tx) => {
    const [held] = await tx
      .select({ id: bookings.id })
      .from(bookings)
      .innerJoin(customers, eq(customers.id, bookings.customerId))
      .where(
        and(
          eq(bookings.source, 'web'),
          eq(customers.phone, phone),
          or(
            inArray(bookings.status, OPEN),
            // ตรงกับ isAutoBooked
            and(eq(bookings.status, 'confirmed'), isNotNull(bookings.slipAt)),
          ),
        ),
      )
      .limit(1);
    if (held) throw webBusy();
  };

/** ไม่เกินเพดานทั้งต่อเบอร์และทั้งเว็บ */
const webRoom =
  (phone: string, max: number): Guard =>
  async (tx) => {
    await phoneFree(phone)(tx);
    if ((await webOpen(tx)).length >= max) throw webBusy();
  };

export async function createBooking(ctx: Context, input: NewBooking, web?: FromWeb) {
  const { db, user, now } = ctx;
  const today = todayInThailand(now);
  if (input.checkIn < today) throw pastCheckIn();
  const [settings, holidays] = await Promise.all([
    loadSettings(db),
    loadHolidays(db, input.checkIn, input.checkOut),
  ]);
  checkCapacity(input, settings);
  const rates = ratesOf(settings);
  const price = quote(input, rates, holidays, input.adjustment);
  checkTotal(price.total);
  if (web && web.seenTotal !== price.total)
    throw new AppError('stale', 'ราคาเพิ่งเปลี่ยน ดูยอดใหม่ก่อนกดจองอีกครั้ง');
  const id = newId();
  const list = nightsOf(input.checkIn, input.checkOut);
  // ที่บ้านลงยอด 0 บาท ไม่มีอะไรให้โอน ถ้านับเวลารอโอน วันจะหลุดเอง
  const noDeposit = input.waiveDeposit || (!web && price.deposit === 0);
  const adminHold = noDeposit ? null : holdUntil(input.checkIn, today, now, settings);
  const hold = web ? now + WEB_HOLD : adminHold;
  await runBatch(
    db,
    [
      ...sweep(now),
      ...(web ? [webRoom(input.phone, web.openMax)] : []),
      ensureCustomer(db, input.guestName, input.phone, now),
      // เติมเฉพาะช่องที่ยังว่าง ค่าที่ที่บ้านแก้ไว้ไม่ถูกทับ
      ...(web?.heardFrom
        ? [
            db
              .update(customers)
              .set({ heardFrom: web.heardFrom })
              .where(and(eq(customers.phone, input.phone), isNull(customers.heardFrom))),
          ]
        : []),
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
        source: web ? 'web' : input.source,
        publicToken: web?.token,
        requestKey: web?.requestKey,
        note: input.note,
        rates,
        adjustment: input.adjustment,
        total: price.total,
        deposit: noDeposit ? 0 : price.deposit,
        depositWaived: noDeposit,
        status: noDeposit ? 'confirmed' : 'pending_deposit',
        holdExpiresAt: hold,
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
  const b = await loadToChange(ctx, id);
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
    // เงินก้อนนี้ที่บ้านตรวจแล้ว เวลาแนบสลิปที่ค้างอยู่จะทำให้ถูกมองว่าระบบยืนยันเอง แล้วลบเงินได้
    ...(late ? { status: 'confirmed', slipAt: null } : {}),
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
          // รายชื่อเดิมอาจยังมีข้อมูลของคนนี้ ตอนลบข้อมูลต้องตามไปถึง
          ...(changed.includes('phone') ? { fromCustomer: b.customerId } : {}),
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

/** แนบใบเดิมกลับมาอีก ลูกค้าต้องไม่เห็นว่าจองสำเร็จ */
const rejectSlips = (db: Db, id: string) => [
  db.update(files).set({ slipCheck: 'rejected' }).where(eq(files.bookingId, id)),
  db.update(slipRefs).set({ rejected: true }).where(eq(slipRefs.bookingId, id)),
];

export async function actOnBooking(ctx: Context, id: string, input: BookingActionInput) {
  const { db, user, now } = ctx;
  const today = todayInThailand(now);
  const b = await loadToChange(ctx, id);
  if (!canDo(input.action, b.status) || (input.action === 'dismiss_slip' && !hasLateSlip(b)))
    throw new AppError('not_allowed', `รายการนี้สถานะ "${STATUS_LABEL[b.status]}" ทำแบบนี้ไม่ได้`);
  if (lockedUntilMoneyChecked(input.action, b))
    throw new AppError('not_allowed', 'ยังไม่ได้เช็กเงินเข้า กด "เงินเข้าแล้ว" หรือ "แจ้งปัญหาสลิป" ก่อน');
  // ยอดข้างล่างคิดจากข้อมูลล่าสุด คนที่เปิดค้างไว้ต้องรู้ว่ารายการเปลี่ยน ไม่ใช่ว่าใส่ยอดผิด ตอนเขียนยังตรวจซ้ำอีกที
  if (b.version !== input.version) throw bookingChanged();

  const settings = await loadSettings(db);
  const newHold = () => holdUntil(b.checkIn, today, now, settings);
  const detail: Record<string, unknown> = {};
  let values: Parameters<typeof updateBooking>[3] = {};
  /** ปล่อยคืนตั้งแต่วันไหน all = ทุกคืน */
  let release: 'all' | 'from_today' | null = null;
  let retake: string[] = [];
  /** คำสั่งอื่นที่ต้องสำเร็จไปพร้อมกัน เช่น บันทึกเงิน */
  const extra: SQLWrapper[] = [];
  const pay = (kind: PaymentKind, amount: number, method: PaymentMethod) => {
    extra.push(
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
    const left = balanceOf(b);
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
      if (amount === 0) throw new AppError('not_allowed', 'รายการนี้ไม่มียอดมัดจำ ให้กด "ไม่ต้องมัดจำ"');
      if (amount > b.total) throw new AppError('invalid', 'ยอดมัดจำเกินยอดรวม', { field: 'amount' });
      values = { status: 'confirmed', depositPaid: amount, holdExpiresAt: null };
      pay('deposit', amount, input.method);
      break;
    }
    case 'confirm_money':
      if (!isMoneyUnchecked(b)) throw new AppError('not_allowed', 'รายการนี้เช็กเงินไปแล้ว');
      detail.amount = b.paid;
      break;
    case 'receive_late': {
      if (!canReceiveLate(b))
        throw new AppError('not_allowed', 'รายการนี้คิดยอดคืนตอนยกเลิกไปแล้ว รับเงินเพิ่มไม่ได้');
      const depositPaid = b.paid + input.amount;
      if (depositPaid > b.total)
        throw new AppError('invalid', 'ยอดที่โอนเกินยอดรวม', { field: 'amount' });
      // รายการที่ยกเลิกเปลี่ยนเป็น "หมดเวลา" จะได้ย้ายวันและคืนเงินด้วยทางเดียวกัน เหตุผลเดิมยังอยู่ในประวัติ
      values = {
        depositPaid,
        status: 'expired',
        // มีเงินแล้วที่บ้านเป็นคนเลือกวันให้ แนบสลิปเพิ่มจะไม่ได้วันคืนเอง
        expiredAt: null,
        cancelledBy: null,
        cancelReason: null,
        refundDue: null,
        refundedOn: null,
      };
      if (b.status === 'cancelled') detail.from = b.status;
      pay('deposit', input.amount, input.method);
      break;
    }
    case 'reject_slip':
      if (b.status !== 'pending_review') {
        if (!isMoneyUnchecked(b))
          throw new AppError('not_allowed', 'รายการนี้ที่บ้านยืนยันเองแล้ว ให้เอามัดจำออกจากรายการเงินแทน');
        // เงินที่ระบบลงไว้ตอนยืนยันเองไม่ได้เข้าจริง เอาออกด้วย รายรับจะได้ไม่เกิน
        extra.push(
          db.delete(payments).where(and(eq(payments.bookingId, id), eq(payments.kind, 'deposit'))),
        );
        detail.amount = b.paid;
      }
      // ยกเลิกไปแล้วไม่ต้องรอโอนใหม่ แค่ไม่มีเงินให้คืน
      values =
        b.status === 'cancelled'
          ? { depositPaid: 0, refundDue: 0 }
          : { status: 'pending_deposit', depositPaid: 0, holdExpiresAt: newHold() };
      extra.push(...rejectSlips(db, id));
      break;
    case 'dismiss_slip':
      // ตรวจแล้วไม่พบเงิน แนบมาอีกจะไม่ได้วันคืนเอง
      values = { expiredAt: null };
      extra.push(...rejectSlips(db, id));
      break;
    case 'no_transfer':
      if (!isUncheckedLapse(b)) throw new AppError('not_allowed', 'รายการนี้เช็กเรื่องโอนไปแล้ว');
      values = { expiredAt: null };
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
        // ยกเลิกหรือนำกลับมาก็ยังต้องเช็กเงิน ไม่อย่างนั้นจะคืนเงินที่ไม่เคยได้รับ
        ...(isAutoBooked(b) ? { slipAt: b.slipAt } : {}),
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
        writtenOff: 0,
        ...(b.status === 'cancelled' && depositPaid > 0 ? { slipAt: b.slipAt } : {}),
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
    case 'write_off': {
      const balance = balanceOf(b);
      if (balance <= 0) throw new AppError('not_allowed', 'ไม่มียอดค้างให้ยก');
      if (input.amount !== balance)
        throw new AppError(
          'stale',
          `ยอดค้างตอนนี้คือ ${balance.toLocaleString('th-TH')} บาท ไม่ตรงกับยอดที่ยืนยัน ตรวจแล้วกดใหม่`,
        );
      values = { writtenOff: b.writtenOff + balance };
      detail.amount = balance;
      break;
    }
    case 'undo_write_off':
      if (b.writtenOff === 0) throw new AppError('not_allowed', 'รายการนี้ไม่มียอดที่ยกไว้');
      values = { writtenOff: 0 };
      detail.amount = b.writtenOff;
      break;
    case 'pay_refund': {
      const owed = refundOwed({ ...b, balance: balanceOf(b) });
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
      extra.push(db.delete(payments).where(eq(payments.id, last.id)));
      Object.assign(detail, { kind: last.kind, amount: last.amount });
      // เอารายการคืนเงินออก เงินที่รับจริงกลับมามากขึ้น ยอดที่ยกไว้เดิมจะเกินส่วนที่ขาด แล้วกลายเป็นต้องคืนลูกค้า
      const paid = last.kind === 'damage' ? b.paid : b.paid - signed(last);
      const writtenOff = Math.min(b.writtenOff, Math.max(0, b.total - paid));
      if (writtenOff < b.writtenOff)
        extra.push(
          db.update(bookings).set({ writtenOff }).where(eq(bookings.id, id)),
          logActivity(db, {
            at: now,
            actor: user,
            action: 'reduce_write_off',
            bookingId: id,
            detail: { amount: { from: b.writtenOff, to: writtenOff } },
          }),
        );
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
      // ที่บ้านกดอะไรก็ตามแปลว่าเห็นสลิปแล้ว ไม่ต้องเตือนให้ตรวจอีก (ยกเว้นที่ตั้ง slipAt ไว้ข้างบน)
      updateBooking(ctx, id, input.version, { slipAt: null, ...values }),
      ...extra,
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

/** ตรวจรูปกับสลิปที่เคยใช้แล้ว */
async function checkSlip(db: Db, bookingId: string, image: Image) {
  const ref = await readSlipRef(image);
  if (!ref) return { ref, check: 'not_found' as SlipCheck };
  const [used] = await db.select().from(slipRefs).where(eq(slipRefs.ref, ref));
  let check: SlipCheck = 'found';
  if (used?.rejected) check = 'rejected';
  if (used && used.bookingId !== bookingId) check = 'reused';
  return { ref, check };
}

/** แนบสลิปตอนนี้แล้วยังมีสิทธิ์ได้วันเดิมคืน ส่วนวันว่างอยู่ไหมให้ฐานข้อมูลตัดสิน */
export const canRetake = (
  b: Pick<BookingView, 'status' | 'expiredAt' | 'checkIn' | 'paid'>,
  now: number,
): boolean =>
  b.status === 'expired' &&
  b.paid === 0 &&
  b.expiredAt !== null &&
  now <= b.expiredAt + LATE_SLIP &&
  todayInThailand(now) < b.checkIn;

/** ลูกค้าแนบสลิปได้ตอนรอโอน รอตรวจ หรือหมดเวลาแล้ว */
export const guestCanAttach = (status: BookingRow['status'], slips: number): boolean =>
  [...OPEN, 'expired'].includes(status) && slips < MAX_SLIPS;

/**
 * แนบสลิปแล้วหยุดนับเวลาโอน พบ QR สลิปที่ไม่เคยใช้ถือว่าจองสำเร็จและลงมัดจำให้เลย
 * นอกนั้นรอเราตรวจ byGuest คือลูกค้าแนบเองจากเว็บ
 */
export async function attachSlip(ctx: Context, id: string, image: Image, byGuest = false) {
  const { db, user, now } = ctx;
  const b = await loadToChange(ctx, id);
  if (!byGuest && !canEdit(b.status) && !hasLateMoney(b))
    throw new AppError(
      'not_allowed',
      `รายการนี้${STATUS_LABEL[b.status]}แล้ว ${b.status === 'expired' ? 'กดนำกลับมาหรือบันทึกว่าโอนช้าก่อนแนบสลิป' : 'แนบสลิปไม่ได้'}`,
    );
  const slips = await db.select({ id: files.id }).from(files).where(eq(files.bookingId, id));
  if (slips.length >= MAX_SLIPS) throw new AppError('not_allowed', `แนบสลิปได้ไม่เกิน ${MAX_SLIPS} รูป`);
  if (byGuest && !guestCanAttach(b.status, slips.length))
    throw new AppError('not_allowed', 'การจองนี้ไม่ต้องแนบสลิปแล้ว');
  const { ref, check } = await checkSlip(db, id, image);
  // แอดมินเห็นเงินเข้าเองจึงยังแนบได้ แค่เตือนว่าซ้ำ
  if (byGuest && check === 'reused')
    throw new AppError('not_allowed', 'สลิปนี้ใช้กับการจองอื่นแล้ว แนบใบอื่นหรือโทรหาเรา');

  const autoDeposit = () => {
    if (b.deposit === 0) return [];
    const paid = { amount: b.deposit, method: 'transfer' as const };
    return [
      db.insert(payments).values({
        bookingId: id,
        kind: 'deposit',
        ...paid,
        paidOn: todayInThailand(now),
        createdAt: now,
        createdBy: user,
      }),
      logActivity(db, {
        at: now,
        actor: user,
        action: 'receive_deposit',
        bookingId: id,
        detail: paid,
      }),
    ];
  };

  const save = (values: Parameters<typeof updateBooking>[3], retake: string[] = [], room?: Guard) =>
    runBatch(
      db,
      [
        ...sweep(now),
        ...(room ? [room] : []),
        updateBooking(ctx, id, b.version, values),
        ...(retake.length > 0 ? [takeNights(id, retake)] : []),
        ...(values.status === 'confirmed' ? autoDeposit() : []),
        insertFile(ctx, {
          id: crypto.randomUUID(),
          kind: 'slip',
          bookingId: id,
          slipCheck: check,
          ...image,
        }),
        ...(ref
          ? [
              db
                .insert(slipRefs)
                .values({ ref, bookingId: id, createdAt: now })
                .onConflictDoNothing(),
            ]
          : []),
        // สองการจองส่งใบเดียวกันมาพร้อมกัน ตรวจข้างบนยังไม่เห็นกัน ต้องตรวจอีกครั้งตอนได้คิวเขียน
        ...(ref && byGuest ? [ownRef(ref, id)] : []),
        logActivity(db, {
          at: now,
          actor: user,
          action: 'attach_slip',
          bookingId: id,
          detail: retake.length > 0 ? { late: true } : {},
        }),
      ],
      retake,
    );

  // พบ QR ไม่ได้แปลว่าเงินเข้าจริง slipAt ที่ค้างไว้ทำให้ที่บ้านยังแจ้งปัญหาสลิปได้
  const accepted =
    check === 'found'
      ? ({
          status: 'confirmed',
          depositPaid: b.deposit,
          holdExpiresAt: null,
          slipAt: now,
        } as const)
      : ({ status: 'pending_review', holdExpiresAt: null, slipAt: now } as const);
  /** หมดเวลาแล้ว ได้วันเดิมคืนถ้ายังว่างและไม่ช้าเกินไป ไม่ได้ก็เก็บสลิปไว้ให้ที่บ้านติดต่อกลับ */
  const saveLate = async () => {
    const keep = { slipAt: b.slipAt ?? now };
    if (!canRetake(b, now)) return save(keep);
    const { webOpenMax } = await loadSettings(db);
    // จองสำเร็จแล้วไม่นับในเพดานทั้งเว็บ แต่ยังติดเพดานต่อเบอร์จนกว่าจะเช็กเงิน
    const room =
      accepted.status === 'confirmed' ? phoneFree(b.phone) : webRoom(b.phone, webOpenMax);
    try {
      await save(accepted, nightsOf(b.checkIn, b.checkOut), room);
    } catch (error) {
      const lost = error instanceof AppError && ['night_taken', 'limited'].includes(error.code);
      if (!lost) throw error;
      await save(keep);
    }
  };

  if (b.status === 'pending_deposit' || (b.status === 'pending_review' && check === 'found'))
    await save(accepted);
  else if (byGuest && b.status === 'expired') await saveLate();
  else await save({});
  return getBooking(ctx, id);
}

const ownRef =
  (ref: string, bookingId: string): Guard =>
  async (tx) => {
    const [used] = await tx.select().from(slipRefs).where(eq(slipRefs.ref, ref));
    if (used?.bookingId !== bookingId)
      throw new AppError('not_allowed', 'สลิปนี้ใช้กับการจองอื่นแล้ว แนบใบอื่นหรือโทรหาเรา');
  };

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
            slipAt: null,
          }
        : {},
    ),
    db.delete(files).where(and(eq(files.id, fileId), eq(files.bookingId, id))),
    logActivity(db, { at: now, actor: user, action: 'remove_slip', bookingId: id }),
  ]);
  return getBooking(ctx, id);
}
