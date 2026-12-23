import { BOOKING_STATUSES, type Rates } from '@rkn/shared';
import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// เงินเป็นจำนวนเต็มบาท วันที่เป็น YYYY-MM-DD ตามเวลาไทย เวลาเป็นมิลลิวินาที

export const customers = sqliteTable('customers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  phone: text('phone').notNull().unique(),
  createdAt: integer('created_at').notNull(),
});

export const bookings = sqliteTable(
  'bookings',
  {
    id: text('id').primaryKey(),
    /** เพิ่มทุกครั้งที่แก้ ใช้กันสองคนแก้รายการเดียวกันทับกัน */
    version: integer('version').notNull().default(1),
    customerId: integer('customer_id')
      .notNull()
      .references(() => customers.id),
    guestName: text('guest_name').notNull(),
    checkIn: text('check_in').notNull(),
    checkOut: text('check_out').notNull(),
    cabin: integer('cabin', { mode: 'boolean' }).notNull(),
    campGuests: integer('camp_guests').notNull(),
    extraBeds: integer('extra_beds').notNull(),
    status: text('status', { enum: BOOKING_STATUSES }).notNull(),
    source: text('source', { enum: ['phone', 'walk_in', 'other', 'web'] }).notNull(),
    note: text('note').notNull().default(''),
    /** ราคาตอนจอง */
    rates: text('rates', { mode: 'json' }).$type<Rates>().notNull(),
    total: integer('total').notNull(),
    deposit: integer('deposit').notNull(),
    depositWaived: integer('deposit_waived', { mode: 'boolean' }).notNull().default(false),
    depositPaid: integer('deposit_paid').notNull().default(0),
    holdExpiresAt: integer('hold_expires_at'),
    originalCheckIn: text('original_check_in').notNull(),
    /** จำนวนครั้งที่เลื่อนในช่วงที่ยกเลิกแล้วไม่ได้เงินคืน */
    lateMoves: integer('late_moves').notNull().default(0),
    cancelledBy: text('cancelled_by', { enum: ['guest', 'us'] }),
    cancelReason: text('cancel_reason'),
    refundDue: integer('refund_due'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    index('bookings_check_in').on(t.checkIn),
    index('bookings_status_hold').on(t.status, t.holdExpiresAt),
    index('bookings_customer').on(t.customerId),
    check('booking_version', sql`${t.version} > 0`),
    check('booking_dates', sql`${t.checkOut} > ${t.checkIn}`),
    check('booking_money', sql`${t.total} >= 0 and ${t.deposit} >= 0 and ${t.depositPaid} >= 0`),
  ],
);

/** คืนละ 1 แถวเท่านั้น ฐานข้อมูลจึงเป็นตัวกันจองชน ทั้งจองซ้ำและจองทับวันปิด */
export const nights = sqliteTable(
  'nights',
  {
    night: text('night').primaryKey(),
    bookingId: text('booking_id').references(() => bookings.id),
    closedReason: text('closed_reason'),
  },
  (t) => [
    index('nights_booking').on(t.bookingId),
    check('night_owner', sql`(${t.bookingId} is null) <> (${t.closedReason} is null)`),
  ],
);

export const holidays = sqliteTable('holidays', {
  date: text('date').primaryKey(),
  name: text('name').notNull(),
});

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }).notNull(),
});

export const activityLog = sqliteTable(
  'activity_log',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    at: integer('at').notNull(),
    /** อีเมลคนที่ทำ หรือ system */
    actor: text('actor').notNull(),
    action: text('action').notNull(),
    bookingId: text('booking_id'),
    detail: text('detail', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
  },
  (t) => [index('activity_booking').on(t.bookingId)],
);
