import { bookings, expenses, nights, payments } from '@rkn/db/schema';
import {
  type ExpenseInput,
  isMoneyUnchecked,
  type LedgerPayment,
  type MoneyView,
  monthDays,
  monthReport,
  monthsUntil,
  signed,
  splitIncome,
  todayInThailand,
} from '@rkn/shared';
import { and, desc, eq, getTableColumns, gte, lte, min, type SQL } from 'drizzle-orm';
import type { Context } from './context.ts';
import { type Db, expireHolds, logActivity, runBatch } from './db.ts';
import { AppError } from './http.ts';

const selectExpenses = (db: Db, where: SQL | undefined) => {
  const { createdAt, createdBy, ...columns } = getTableColumns(expenses);
  return db
    .select(columns)
    .from(expenses)
    .where(where)
    .orderBy(desc(expenses.spentOn), desc(expenses.id));
};

export async function getMoney({ db, now }: Context, month: string): Promise<MoneyView> {
  await expireHolds(db, now);
  const list = monthsUntil(month, 12);
  const year = { from: monthDays(list[0] ?? month).from, to: monthDays(month).to };
  const { from, to } = monthDays(month);
  const [received, spent, taken, arrivals, since] = await Promise.all([
    db
      .select({ p: payments, b: bookings })
      .from(payments)
      .innerJoin(bookings, eq(bookings.id, payments.bookingId))
      .where(and(gte(payments.paidOn, year.from), lte(payments.paidOn, year.to)))
      .orderBy(desc(payments.paidOn), desc(payments.id)),
    selectExpenses(db, and(gte(expenses.spentOn, year.from), lte(expenses.spentOn, year.to))),
    db
      .select({ night: nights.night, status: bookings.status })
      .from(nights)
      .leftJoin(bookings, eq(bookings.id, nights.bookingId))
      .where(and(gte(nights.night, from), lte(nights.night, to))),
    db
      .select({ status: bookings.status })
      .from(bookings)
      .where(and(gte(bookings.checkIn, from), lte(bookings.checkIn, to))),
    firstMoneyMonth(db, todayInThailand(now).slice(0, 7)),
  ]);
  const inMonth = (date: string) => date >= from && date <= to;
  // เงินที่ยังไม่เช็กอาจไม่ได้เข้าจริง นับเมื่อที่บ้านกดว่าเงินเข้าแล้ว
  const paid = received.filter(({ b }) => !isMoneyUnchecked(b));
  const unchecked = received
    .filter(({ p, b }) => isMoneyUnchecked(b) && inMonth(p.paidOn))
    .reduce((sum, { p }) => sum + signed(p), 0);
  const ledger: LedgerPayment[] = paid
    .filter(({ p }) => inMonth(p.paidOn))
    .map(({ p: { createdAt, createdBy, ...p }, b }) => ({
      ...p,
      guestName: b.guestName,
      split: splitIncome(signed(p), b),
    }));
  const monthExpenses = spent.filter((e) => inMonth(e.spentOn));
  const total = (rows: { date: string; amount: number }[], m: string) =>
    rows.reduce((sum, r) => (r.date.startsWith(m) ? sum + r.amount : sum), 0);
  return {
    report: monthReport(month, {
      payments: ledger,
      expenses: monthExpenses,
      nights: taken,
      statuses: arrivals.map((a) => a.status),
      today: todayInThailand(now),
    }),
    payments: ledger,
    unchecked,
    expenses: monthExpenses,
    months: list.map((m) => ({
      month: m,
      income: total(
        paid.map(({ p }) => ({ date: p.paidOn, amount: signed(p) })),
        m,
      ),
      expense: total(
        spent.map((e) => ({ date: e.spentOn, amount: e.amount })),
        m,
      ),
    })),
    since,
  };
}

/** เดือนแรกที่มีเงินเข้าหรือออก ยังไม่มีเลยได้เดือนนี้ */
async function firstMoneyMonth(db: Db, thisMonth: string): Promise<string> {
  const [[paid], [spent]] = await Promise.all([
    db.select({ date: min(payments.paidOn) }).from(payments),
    db.select({ date: min(expenses.spentOn) }).from(expenses),
  ]);
  return [paid?.date?.slice(0, 7), spent?.date?.slice(0, 7), thisMonth]
    .filter((m): m is string => !!m)
    .sort()[0] as string;
}

async function findExpense(db: Db, id: number) {
  const [row] = await selectExpenses(db, eq(expenses.id, id));
  if (!row) throw new AppError('not_found', 'ไม่พบรายจ่ายนี้');
  return row;
}

const describe = (e: Pick<ExpenseInput, 'category' | 'amount' | 'note'>) => ({
  category: e.category,
  amount: e.amount,
  reason: e.note,
});

export const addExpense = ({ db, user, now }: Context, input: ExpenseInput) =>
  runBatch(db, [
    db.insert(expenses).values({ ...input, createdAt: now, createdBy: user }),
    logActivity(db, { at: now, actor: user, action: 'add_expense', detail: describe(input) }),
  ]);

export async function editExpense({ db, user, now }: Context, id: number, input: ExpenseInput) {
  const before = await findExpense(db, id);
  await runBatch(db, [
    db.update(expenses).set(input).where(eq(expenses.id, id)),
    logActivity(db, {
      at: now,
      actor: user,
      action: 'edit_expense',
      detail:
        before.amount === input.amount
          ? describe(input)
          : { amount: { from: before.amount, to: input.amount } },
    }),
  ]);
}

export async function removeExpense({ db, user, now }: Context, id: number) {
  const before = await findExpense(db, id);
  await runBatch(db, [
    db.delete(expenses).where(eq(expenses.id, id)),
    logActivity(db, { at: now, actor: user, action: 'remove_expense', detail: describe(before) }),
  ]);
}
