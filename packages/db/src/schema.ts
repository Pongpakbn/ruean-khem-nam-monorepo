import type { Rates, StayCheck } from '@rkn/shared';
import {
  BOOKING_STATUSES,
  EXPENSE_CATEGORIES,
  HEARD_FROM,
  PAYMENT_KINDS,
  PAYMENT_METHODS,
  SLIP_CHECKS,
} from '@rkn/shared';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// เงินเป็นจำนวนเต็มบาท วันที่เป็น YYYY-MM-DD ตามเวลาไทย เวลาเป็นมิลลิวินาที
const time = (name: string) => bigint(name, { mode: 'number' });
const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

export const customers = pgTable('customers', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  name: text('name').notNull(),
  phone: text('phone').notNull().unique(),
  note: text('note').notNull().default(''),
  /** รู้จักเราจากไหน */
  heardFrom: text('heard_from', { enum: HEARD_FROM }),
  createdAt: time('created_at').notNull(),
  /** ลบข้อมูลตามที่ลูกค้าขอเมื่อไร แถวยังอยู่เพราะการจองและรายรับอ้างถึง แต่ไม่เหลืออะไรที่บอกว่าเป็นใคร */
  erasedAt: time('erased_at'),
});

export const bookings = pgTable(
  'bookings',
  {
    id: text('id').primaryKey(),
    /** เพิ่มทุกครั้งที่แก้ ใช้กันสองคนแก้รายการเดียวกันทับกัน */
    version: integer('version').notNull().default(1),
    customerId: integer('customer_id')
      .notNull()
      .references(() => customers.id),
    guestName: text('guest_name').notNull(),
    checkIn: date('check_in').notNull(),
    checkOut: date('check_out').notNull(),
    cabin: boolean('cabin').notNull(),
    campGuests: integer('camp_guests').notNull(),
    extraBeds: integer('extra_beds').notNull(),
    /** จำนวนคนที่มา ไม่มีผลกับราคา null คือยังไม่ได้ถาม */
    adults: integer('adults'),
    children: integer('children'),
    status: text('status', { enum: BOOKING_STATUSES }).notNull(),
    source: text('source', { enum: ['phone', 'walk_in', 'other', 'web'] }).notNull(),
    note: text('note').notNull().default(''),
    /** ราคาตอนจอง */
    rates: jsonb('rates').$type<Rates>().notNull(),
    /** ยอดที่ตกลงกันนอกราคาปกติ รวมอยู่ใน total แล้ว ติดลบคือลดให้ */
    adjustment: integer('adjustment').notNull().default(0),
    total: integer('total').notNull(),
    deposit: integer('deposit').notNull(),
    depositWaived: boolean('deposit_waived').notNull().default(false),
    depositPaid: integer('deposit_paid').notNull().default(0),
    /** ยอดค้างที่ยกให้หลังลูกค้าออก ไม่อยู่ในตารางเงินเพราะไม่ใช่เงินที่รับ */
    writtenOff: integer('written_off').notNull().default(0),
    holdExpiresAt: time('hold_expires_at'),
    /** หมดเวลาโอนเมื่อไร ใช้นับว่าแนบสลิปช้าไปแค่ไหน */
    expiredAt: time('expired_at'),
    /** มีสลิปรอที่บ้านตรวจตั้งแต่เมื่อไร */
    slipAt: time('slip_at'),
    /** รหัสลับในลิงก์ของลูกค้า มีเฉพาะรายการจากเว็บ ไม่ใช้เลขที่จองเพราะสั้นและบอกกันทางโทรศัพท์ */
    publicToken: text('public_token').unique(),
    /** รหัสสุ่มที่เว็บส่งมากับการกดจอง กันกดซ้ำ */
    requestKey: text('request_key').unique(),
    originalCheckIn: date('original_check_in').notNull(),
    /** จำนวนครั้งที่เลื่อนในช่วงที่ยกเลิกแล้วไม่ได้เงินคืน */
    lateMoves: integer('late_moves').notNull().default(0),
    cancelledBy: text('cancelled_by', { enum: ['guest', 'us'] }),
    cancelReason: text('cancel_reason'),
    refundDue: integer('refund_due'),
    /** วันที่คืนเงินแล้ว */
    refundedOn: date('refunded_on'),
    createdAt: time('created_at').notNull(),
    updatedAt: time('updated_at').notNull(),
  },
  (t) => [
    index('bookings_check_in').on(t.checkIn),
    index('bookings_status_hold').on(t.status, t.holdExpiresAt),
    index('bookings_customer').on(t.customerId),
    // ลูกค้าหนึ่งคนมีรายการจากเว็บที่ยังไม่จบได้รายการเดียว
    uniqueIndex('bookings_web_open')
      .on(t.customerId)
      .where(sql`${t.source} = 'web' and ${t.status} in ('pending_deposit', 'pending_review')`),
    check('booking_version', sql`${t.version} > 0`),
    check('booking_dates', sql`${t.checkOut} > ${t.checkIn}`),
    check('booking_money', sql`${t.total} >= 0 and ${t.deposit} >= 0 and ${t.depositPaid} >= 0`),
    check('booking_written_off', sql`${t.writtenOff} >= 0`),
  ],
);

/** คืนละ 1 แถวเท่านั้น ฐานข้อมูลจึงเป็นตัวกันจองชน ทั้งจองซ้ำและจองทับวันปิด */
export const nights = pgTable(
  'nights',
  {
    night: date('night').primaryKey(),
    bookingId: text('booking_id').references(() => bookings.id),
    closedReason: text('closed_reason'),
  },
  (t) => [
    index('nights_booking').on(t.bookingId),
    check('night_owner', sql`(${t.bookingId} is null) <> (${t.closedReason} is null)`),
  ],
);

export const holidays = pgTable('holidays', {
  date: date('date').primaryKey(),
  name: text('name').notNull(),
});

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
});

export const activityLog = pgTable(
  'activity_log',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    at: time('at').notNull(),
    /** อีเมลคนที่ทำ หรือ system */
    actor: text('actor').notNull(),
    action: text('action').notNull(),
    bookingId: text('booking_id'),
    /** json ไม่ใช่ jsonb เพื่อให้ประวัติแสดงตามลำดับที่บันทึก */
    detail: json('detail').$type<Record<string, unknown>>().notNull(),
  },
  (t) => [index('activity_booking').on(t.bookingId)],
);

/** รูปทั้งหมดอยู่ในฐานข้อมูล สำรองไฟล์เดียวจึงได้ครบ และไม่มีรูปสลิปวางอยู่ในโฟลเดอร์ที่คนนอกเปิดได้ */
export const files = pgTable(
  'files',
  {
    id: text('id').primaryKey(),
    kind: text('kind', { enum: ['slip', 'bill', 'item', 'site'] }).notNull(),
    mime: text('mime').notNull(),
    data: bytea('data').notNull(),
    /** เฉพาะสลิป */
    bookingId: text('booking_id').references(() => bookings.id),
    /** ผลอ่าน QR ของสลิป null คือแนบไว้ก่อนมีระบบอ่าน */
    slipCheck: text('slip_check', { enum: SLIP_CHECKS }),
    createdAt: time('created_at').notNull(),
    createdBy: text('created_by').notNull(),
  },
  (t) => [
    index('files_booking').on(t.bookingId),
    check('slip_booking', sql`(${t.kind} = 'slip') = (${t.bookingId} is not null)`),
  ],
);

/** เลขอ้างอิงของสลิปที่ใช้แล้ว แยกจากรูป เพราะรูปถูกลบหลังลูกค้าออก 90 วันแต่ยังต้องกันสลิปซ้ำ */
export const slipRefs = pgTable(
  'slip_refs',
  {
    ref: text('ref').primaryKey(),
    bookingId: text('booking_id')
      .notNull()
      .references(() => bookings.id),
    /** ที่บ้านตรวจแล้วว่าใบนี้ไม่ถูก แนบซ้ำมาจะไม่ขึ้นว่าจองสำเร็จ */
    rejected: boolean('rejected').notNull().default(false),
    createdAt: time('created_at').notNull(),
  },
  (t) => [index('slip_refs_booking').on(t.bookingId)],
);

/** เงินที่รับและคืนจริง ยอดเป็นบวกเสมอ kind บอกทิศทาง */
export const payments = pgTable(
  'payments',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    bookingId: text('booking_id')
      .notNull()
      .references(() => bookings.id),
    kind: text('kind', { enum: PAYMENT_KINDS }).notNull(),
    method: text('method', { enum: PAYMENT_METHODS }).notNull(),
    amount: integer('amount').notNull(),
    paidOn: date('paid_on').notNull(),
    createdAt: time('created_at').notNull(),
    createdBy: text('created_by').notNull(),
  },
  (t) => [
    index('payments_booking').on(t.bookingId),
    index('payments_paid_on').on(t.paidOn),
    check('payment_amount', sql`${t.amount} > 0`),
  ],
);

export const items = pgTable(
  'items',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    name: text('name').notNull(),
    /** supply คือของใช้หมดไปที่เคยลงไว้ ตอนนี้ไม่แสดงแล้ว แต่เก็บข้อมูลเดิมไว้ */
    kind: text('kind', { enum: ['asset', 'supply'] })
      .notNull()
      .default('asset'),
    location: text('location').notNull(),
    quantity: integer('quantity').notNull(),
    /** ของใช้หมดไปเท่านั้น เลิกใช้แล้ว */
    lowAt: integer('low_at'),
    /** มูลค่าต่อชิ้น เป็นบาท null คือยังไม่ได้ใส่ */
    unitValue: integer('unit_value'),
    condition: text('condition', { enum: ['good', 'worn', 'broken'] }).notNull(),
    inCheck: boolean('in_check').notNull(),
    note: text('note').notNull(),
    fileId: text('file_id').references(() => files.id),
    /** เอาออกแล้วไม่ลบ ประวัติเช็กของและซ่อมจึงยังอ่านได้ */
    archivedAt: time('archived_at'),
    createdAt: time('created_at').notNull(),
  },
  (t) => [check('item_quantity', sql`${t.quantity} >= 0`)],
);

/** เช็กของหลังลูกค้าออก การจองละ 1 ครั้ง */
export const itemChecks = pgTable('item_checks', {
  bookingId: text('booking_id')
    .primaryKey()
    .references(() => bookings.id),
  at: time('at').notNull(),
  actor: text('actor').notNull(),
  issues: jsonb('issues').$type<StayCheck['issues']>().notNull(),
});

export const repairs = pgTable('repairs', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  itemId: integer('item_id').references(() => items.id),
  bookingId: text('booking_id').references(() => bookings.id),
  title: text('title').notNull(),
  note: text('note').notNull(),
  reportedOn: date('reported_on').notNull(),
  doneOn: date('done_on'),
});

export const expenses = pgTable(
  'expenses',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    spentOn: date('spent_on').notNull(),
    category: text('category', { enum: EXPENSE_CATEGORIES }).notNull(),
    amount: integer('amount').notNull(),
    note: text('note').notNull(),
    fileId: text('file_id').references(() => files.id),
    repairId: integer('repair_id').references(() => repairs.id),
    createdAt: time('created_at').notNull(),
    createdBy: text('created_by').notNull(),
  },
  (t) => [index('expenses_spent_on').on(t.spentOn), check('expense_amount', sql`${t.amount} > 0`)],
);

/** เลิกบันทึกสภาพน้ำแล้ว ตารางยังอยู่เพราะเก็บข้อมูลเดิมไว้ และยังต้องลบข้อความตามคำขอลูกค้าได้ */
const WATER_LEVELS = ['clear', 'low', 'murky', 'strong', 'flood'] as const;

export const waterReports = pgTable('water_reports', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  at: time('at').notNull(),
  actor: text('actor').notNull(),
  level: text('level', { enum: WATER_LEVELS }).notNull(),
  note: text('note').notNull(),
});

export const sitePhotos = pgTable('site_photos', {
  fileId: text('file_id')
    .primaryKey()
    .references(() => files.id),
  caption: text('caption').notNull(),
  position: integer('position').notNull(),
});

/** ข้อความ LINE ที่ส่งไปแล้ว กันส่งซ้ำแม้เปิดระบบไว้สองตัว */
export const notices = pgTable('notices', {
  key: text('key').primaryKey(),
  at: time('at').notNull(),
});

/** ผลล่าสุดของงานเบื้องหลัง ทำไม่สำเร็จจะขึ้นเตือนบนแดชบอร์ด */
export const systemHealth = pgTable('system_health', {
  key: text('key', { enum: ['line', 'backup', 'erase'] }).primaryKey(),
  okAt: time('ok_at'),
  /** null คือครั้งล่าสุดสำเร็จ */
  failedAt: time('failed_at'),
  message: text('message').notNull().default(''),
});
