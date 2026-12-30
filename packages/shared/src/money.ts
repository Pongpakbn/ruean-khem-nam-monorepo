import { z } from 'zod';
import type { BookingStatus } from './booking.ts';
import { addDays, addMonths, daysBetween, isDate } from './dates.ts';
import { commonFeeOf, type Rates, type Stay } from './pricing.ts';

export const PAYMENT_LABEL = {
  deposit: 'มัดจำ',
  balance: 'ค่าที่พัก',
  damage: 'ค่าเสียหาย',
  refund: 'คืนเงินลูกค้า',
} as const;
export type PaymentKind = keyof typeof PAYMENT_LABEL;

export const METHOD_LABEL = { transfer: 'โอน', cash: 'เงินสด' } as const;
export type PaymentMethod = keyof typeof METHOD_LABEL;

export const EXPENSE_LABEL = {
  electricity: 'ค่าไฟ',
  water: 'ค่าน้ำ',
  internet: 'ค่าเน็ต',
  laundry: 'ซักผ้า',
  cleaning: 'ทำความสะอาด',
  repair: 'ซ่อม',
  supplies: 'ของใช้',
  other: 'อื่น ๆ',
} as const;
export type ExpenseCategory = keyof typeof EXPENSE_LABEL;

const keys = <T extends object>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
export const PAYMENT_KINDS = keys(PAYMENT_LABEL);
export const PAYMENT_METHODS = keys(METHOD_LABEL);
export const EXPENSE_CATEGORIES = keys(EXPENSE_LABEL);

export const amountSchema = z.int().min(1, 'ใส่ยอดเงิน').max(1_000_000);
export const methodSchema = z.enum(PAYMENT_METHODS);
export const monthSchema = z
  .string()
  .refine((m) => /^\d{4}-\d{2}$/.test(m) && isDate(`${m}-01`), 'เดือนไม่ถูกต้อง');

export const expenseSchema = z.strictObject({
  spentOn: z.string().refine(isDate, 'วันที่ไม่ถูกต้อง'),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: amountSchema,
  note: z.string().trim().max(500).default(''),
  /** รูปบิล */
  fileId: z.uuid().nullable().default(null),
});
export type ExpenseInput = z.infer<typeof expenseSchema>;

export interface Payment {
  id: number;
  bookingId: string;
  kind: PaymentKind;
  method: PaymentMethod;
  amount: number;
  paidOn: string;
}
export type Expense = ExpenseInput & { id: number; repairId: number | null };

/** เงินคืนลูกค้าเป็นลบ นอกนั้นเป็นบวก */
export const signed = (p: Pick<Payment, 'kind' | 'amount'>): number =>
  p.kind === 'refund' ? -p.amount : p.amount;

export interface StayIncome {
  cabin: number;
  camp: number;
  extraBeds: number;
  /** ค่าส่วนกลาง */
  common: number;
}

/** แบ่งเงินที่รับเป็นค่าบ้าน ลาน เตียงเสริม ค่าส่วนกลาง ตามสัดส่วนของยอดจอง ผลรวมเท่ากับเงินที่รับเสมอ */
export function splitIncome(
  amount: number,
  b: Stay & { rates: Rates; total: number; adjustment: number },
): StayIncome {
  const nights = daysBetween(b.checkIn, b.checkOut);
  const cabin = b.cabin ? nights * b.rates.cabinPrice : 0;
  const extraBeds = nights * b.extraBeds * (b.rates.extraBedPrice ?? 0);
  const common = commonFeeOf(b, b.rates);
  const camp = Math.max(0, b.total - b.adjustment - cabin - extraBeds - common);
  const weights = [cabin, camp, extraBeds, common];
  let rest = weights.reduce((a, w) => a + w, 0);
  if (rest === 0) return { cabin: amount, camp: 0, extraBeds: 0, common: 0 };
  let left = amount;
  const [c = 0, k = 0, e = 0, f = 0] = weights.map((w) => {
    const part = rest > 0 ? Math.round((left * w) / rest) : 0;
    left -= part;
    rest -= w;
    return part;
  });
  return { cabin: c, camp: k, extraBeds: e, common: f };
}

export type LedgerPayment = Payment & { guestName: string; split: StayIncome };

export interface MonthTotals {
  month: string;
  income: number;
  expense: number;
}

export interface MonthReport extends MonthTotals {
  profit: number;
  byStay: StayIncome & { damage: number };
  byMethod: Record<PaymentMethod, number>;
  byCategory: { category: ExpenseCategory; amount: number }[];
  nightsInMonth: number;
  /** คืนที่มีคนพักแล้วจริง */
  nightsStayed: number;
  /** คืนที่มีคนพักแล้ว รวมคืนที่จองไว้ข้างหน้า */
  nightsBooked: number;
  cancelled: number;
  noShow: number;
  electricityPerNight: number | null;
}

export interface MoneyView {
  report: MonthReport;
  payments: LedgerPayment[];
  /** มัดจำที่ระบบลงจากสลิปในเดือนนี้และยังไม่ได้เช็กว่าเงินเข้า ไม่อยู่ในยอดไหนเลยข้างบน */
  unchecked: number;
  expenses: Expense[];
  /** 12 เดือนจนถึงเดือนที่ดู */
  months: MonthTotals[];
  /** เดือนแรกที่มีเงินเข้าหรือออก (YYYY-MM) ใช้ทำรายการเดือนให้เลือก */
  since: string;
}

const sum = <T>(list: readonly T[], of: (x: T) => number) => list.reduce((a, x) => a + of(x), 0);

/** นับเงินตามวันที่รับและจ่ายจริง ไม่ใช่วันที่เข้าพัก ยอดจึงตรงกับเงินในมือ */
export function monthReport(
  month: string,
  o: {
    payments: LedgerPayment[];
    expenses: Pick<Expense, 'category' | 'amount'>[];
    nights: { night: string; status: BookingStatus | null }[];
    /** สถานะของการจองที่กำหนดเข้าพักในเดือนนี้ */
    statuses: BookingStatus[];
    today: string;
  },
): MonthReport {
  const income = sum(o.payments, signed);
  const expense = sum(o.expenses, (e) => e.amount);
  const stays = o.payments.filter((p) => p.kind !== 'damage');
  const staySum = (k: keyof StayIncome) => sum(stays, (p) => p.split[k]);
  const has = (...s: BookingStatus[]) => o.nights.filter((n) => n.status && s.includes(n.status));
  const nightsStayed = has('checked_in', 'checked_out').filter((n) => n.night <= o.today).length;
  const electricity = sum(
    o.expenses.filter((e) => e.category === 'electricity'),
    (e) => e.amount,
  );
  return {
    month,
    income,
    expense,
    profit: income - expense,
    byStay: {
      cabin: staySum('cabin'),
      camp: staySum('camp'),
      extraBeds: staySum('extraBeds'),
      common: staySum('common'),
      damage: sum(
        o.payments.filter((p) => p.kind === 'damage'),
        signed,
      ),
    },
    byMethod: {
      transfer: sum(
        o.payments.filter((p) => p.method === 'transfer'),
        signed,
      ),
      cash: sum(
        o.payments.filter((p) => p.method === 'cash'),
        signed,
      ),
    },
    byCategory: EXPENSE_CATEGORIES.map((category) => ({
      category,
      amount: sum(
        o.expenses.filter((e) => e.category === category),
        (e) => e.amount,
      ),
    }))
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount),
    nightsInMonth: daysBetween(`${month}-01`, addMonths(`${month}-01`, 1)),
    nightsStayed,
    nightsBooked: has('confirmed', 'checked_in', 'checked_out').length,
    cancelled: o.statuses.filter((s) => s === 'cancelled').length,
    noShow: o.statuses.filter((s) => s === 'no_show').length,
    electricityPerNight:
      electricity > 0 && nightsStayed > 0 ? Math.round(electricity / nightsStayed) : null,
  };
}

/** วันแรกและวันสุดท้ายของเดือน YYYY-MM */
export const monthDays = (month: string) => ({
  from: `${month}-01`,
  to: addDays(addMonths(`${month}-01`, 1), -1),
});
export const monthsUntil = (month: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => addMonths(`${month}-01`, i - count + 1).slice(0, 7));
