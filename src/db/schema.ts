import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  text,
} from 'drizzle-orm/pg-core';
import { BOOKING_STATUSES } from '../shared/booking';
import type { Rates } from '../shared/pricing';

// เงินเป็นจำนวนเต็มบาท วันที่เป็น YYYY-MM-DD ตามเวลาไทย เวลาเป็นมิลลิวินาที
const time = (name: string) => bigint(name, { mode: 'number' });

export const customers = pgTable('customers', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  name: text('name').notNull(),
  phone: text('phone').notNull().unique(),
  createdAt: time('created_at').notNull(),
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
    status: text('status', { enum: BOOKING_STATUSES }).notNull(),
    source: text('source', { enum: ['phone', 'walk_in', 'other', 'web'] }).notNull(),
    note: text('note').notNull().default(''),
    /** ราคาตอนจอง */
    rates: jsonb('rates').$type<Rates>().notNull(),
    total: integer('total').notNull(),
    deposit: integer('deposit').notNull(),
    depositWaived: boolean('deposit_waived').notNull().default(false),
    depositPaid: integer('deposit_paid').notNull().default(0),
    holdExpiresAt: time('hold_expires_at'),
    originalCheckIn: date('original_check_in').notNull(),
    /** จำนวนครั้งที่เลื่อนในช่วงที่ยกเลิกแล้วไม่ได้เงินคืน */
    lateMoves: integer('late_moves').notNull().default(0),
    cancelledBy: text('cancelled_by', { enum: ['guest', 'us'] }),
    cancelReason: text('cancel_reason'),
    refundDue: integer('refund_due'),
    createdAt: time('created_at').notNull(),
    updatedAt: time('updated_at').notNull(),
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
