'use client';

import {
  addMonths,
  EXPENSE_LABEL,
  type Expense,
  type ExpenseCategory,
  expenseSchema,
  METHOD_LABEL,
  type MoneyView,
  PAYMENT_LABEL,
  signed,
  todayInThailand,
} from '@rkn/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type FormEvent, type ReactNode, useState } from 'react';
import { MonthChart } from '../_components/MonthChart';
import {
  AmountField,
  Choices,
  ConfirmButton,
  ErrorText,
  Photo,
  PhotoPicker,
  Sheet,
  useToast,
  Waiting,
} from '../_components/ui';
import { messageOf, useMoney, useRemoveExpense, useSaveExpense, useUpload } from '../_lib/api';
import { download, moneyCsv } from '../_lib/csv';
import { baht, monthName, shortDate, useNow } from '../_lib/format';

const CATEGORIES = Object.entries(EXPENSE_LABEL) as [ExpenseCategory, string][];

function ExpenseSheet({
  expense,
  today,
  onClose,
}: {
  expense: Expense | null;
  today: string;
  onClose: () => void;
}) {
  const [spentOn, setSpentOn] = useState(expense?.spentOn ?? today);
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? 'electricity');
  const [amount, setAmount] = useState(String(expense?.amount ?? ''));
  const [note, setNote] = useState(expense?.note ?? '');
  const [fileId, setFileId] = useState(expense?.fileId ?? null);
  const [error, setError] = useState('');
  const save = useSaveExpense();
  const remove = useRemoveExpense();
  const upload = useUpload();
  const toast = useToast();
  const failed = (e: unknown) => setError(messageOf(e));

  function submit(e: FormEvent) {
    e.preventDefault();
    const checked = expenseSchema.safeParse({
      spentOn,
      category,
      amount: Number(amount),
      note,
      fileId,
    });
    if (!checked.success) return setError(checked.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง');
    save.mutate(
      { ...checked.data, id: expense?.id },
      {
        onSuccess: () => {
          toast('บันทึกรายจ่ายแล้ว');
          onClose();
        },
        onError: failed,
      },
    );
  }
  return (
    <Sheet title={expense ? 'แก้รายจ่าย' : 'เพิ่มรายจ่าย'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Choices label="ค่าอะไร" options={CATEGORIES} value={category} onChange={setCategory} />
        <div className="pair">
          <AmountField label="ยอด (บาท)" value={amount} onChange={setAmount} />
          <label className="field">
            วันที่จ่าย
            <input
              type="date"
              max={today}
              value={spentOn}
              onChange={(e) => setSpentOn(e.target.value)}
            />
          </label>
        </div>
        <label className="field">
          โน้ต (ไม่ใส่ก็ได้)
          <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="actions">
          {fileId && <Photo id={fileId} alt="รูปบิล" />}
          <PhotoPicker
            busy={upload.isPending}
            onPick={(file) =>
              upload.mutate(
                { kind: 'bill', file },
                { onSuccess: ({ id }) => setFileId(id), onError: failed },
              )
            }
          >
            {fileId ? 'เปลี่ยนรูปบิล' : 'แนบรูปบิล'}
          </PhotoPicker>
        </div>
        <ErrorText>{error}</ErrorText>
        <button
          type="submit"
          className="primary"
          disabled={Number(amount) < 1 || save.isPending || upload.isPending}
        >
          บันทึก
        </button>
        {expense && (
          <ConfirmButton
            confirm="ยืนยันลบรายจ่ายนี้"
            disabled={remove.isPending}
            onConfirm={() =>
              remove.mutate(expense.id, {
                onSuccess: () => {
                  toast('ลบรายจ่ายแล้ว');
                  onClose();
                },
                onError: failed,
              })
            }
          >
            ลบรายจ่าย
          </ConfirmButton>
        )}
      </form>
    </Sheet>
  );
}

const Rows = ({ rows }: { rows: (readonly [string, ReactNode])[] }) => (
  <dl className="facts plain">
    {rows.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);

function Ledger({ data, onEdit }: { data: MoneyView; onEdit: (e: Expense) => void }) {
  const rows = [
    ...data.payments.map((p) => ({ key: `p${p.id}`, date: p.paidOn, p, e: null })),
    ...data.expenses.map((e) => ({ key: `e${e.id}`, date: e.spentOn, p: null, e })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  if (rows.length === 0) return <p className="muted">เดือนนี้ยังไม่มีเงินเข้าออก</p>;
  return (
    <ul className="list todos">
      {rows.map(({ key, date, p, e }) => (
        <li key={key}>
          {p ? (
            <Link href={`/admin/bookings/${p.bookingId}`}>
              <span>
                {PAYMENT_LABEL[p.kind]} {p.guestName}
                <small>
                  {shortDate(date)} {METHOD_LABEL[p.method]}
                </small>
              </span>
              <b className="nowrap">
                {signed(p) < 0 ? '−' : '+'}
                {p.amount.toLocaleString('th-TH')}
              </b>
            </Link>
          ) : (
            <button type="button" onClick={() => onEdit(e)}>
              <span>
                {EXPENSE_LABEL[e.category]} {e.note}
                <small>
                  {shortDate(date)}
                  {e.fileId && ' มีรูปบิล'}
                </small>
              </span>
              <span className="nowrap">−{e.amount.toLocaleString('th-TH')}</span>
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function MoneyPage() {
  const today = todayInThailand(useNow());
  const searchParams = useSearchParams();
  const asked = searchParams.get('month');
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(
    asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : thisMonth,
  );
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);
  const money = useMoney(month);
  const data = money.data;
  const r = data?.report;
  const step = (n: number) => setMonth((m) => addMonths(`${m}-01`, n).slice(0, 7));
  return (
    <main className="wide">
      <div className="title">
        <h1>เงิน</h1>
        <button type="button" className="primary" onClick={() => setEditing('new')}>
          เพิ่มรายจ่าย
        </button>
      </div>
      <div className="month">
        <header>
          <button type="button" aria-label="เดือนก่อน" onClick={() => step(-1)}>
            ‹
          </button>
          <h2 aria-live="polite">{monthName(`${month}-01`)}</h2>
          <button
            type="button"
            aria-label="เดือนถัดไป"
            disabled={month >= thisMonth}
            onClick={() => step(1)}
          >
            ›
          </button>
        </header>
      </div>
      {!data || !r ? (
        <Waiting error={money.error} retry={() => void money.refetch()} />
      ) : (
        <div className="money-page" aria-busy={money.isPlaceholderData}>
          <dl className="figures">
            <div>
              <dt>เหลือ</dt>
              <dd>{baht(r.profit)}</dd>
            </div>
            <div>
              <dt>รับ</dt>
              <dd>{baht(r.income)}</dd>
            </div>
            <div>
              <dt>จ่าย</dt>
              <dd>{baht(r.expense)}</dd>
            </div>
          </dl>
          <MonthChart months={data.months} month={month} onMonth={setMonth} />
          <div className="columns-3">
            <section>
              <h2>รับจากอะไร</h2>
              <Rows
                rows={[
                  ['บ้านพัก', baht(r.byStay.cabin)],
                  ['ลานกางเต็นท์', baht(r.byStay.camp)],
                  ...(r.byStay.extraBeds ? [['เตียงเสริม', baht(r.byStay.extraBeds)] as const] : []),
                  ...(r.byStay.damage ? [['ค่าเสียหาย', baht(r.byStay.damage)] as const] : []),
                  ['โอนเข้าบัญชี', baht(r.byMethod.transfer)],
                  ['เงินสด', baht(r.byMethod.cash)],
                ]}
              />
            </section>
            <section>
              <h2>จ่ายค่าอะไร</h2>
              {r.byCategory.length > 0 ? (
                <Rows rows={r.byCategory.map((c) => [EXPENSE_LABEL[c.category], baht(c.amount)])} />
              ) : (
                <p className="muted">ยังไม่ได้ลงรายจ่าย</p>
              )}
            </section>
            <section>
              <h2>คนพัก</h2>
              <Rows
                rows={[
                  ['พักแล้ว', `${r.nightsStayed} คืน`],
                  ['จองทั้งเดือน', `${r.nightsBooked} จาก ${r.nightsInMonth} คืน`],
                  [
                    'ค่าไฟเฉลี่ย',
                    r.electricityPerNight !== null
                      ? `${baht(r.electricityPerNight)} ต่อคืน`
                      : r.nightsStayed === 0
                        ? 'ยังไม่มีคนพัก'
                        : 'รอค่าไฟ',
                  ],
                  ['ยกเลิก', `${r.cancelled} ครั้ง`],
                  ['ไม่มา', `${r.noShow} ครั้ง`],
                ]}
              />
            </section>
          </div>
          <section>
            <div className="title">
              <h2>เงินเข้าออก</h2>
              {data.payments.length + data.expenses.length > 0 && (
                <button
                  type="button"
                  onClick={() => download(`เรือนเข็มน้ำ-${month}.csv`, moneyCsv(data))}
                >
                  ดาวน์โหลดเป็น Excel
                </button>
              )}
            </div>
            <p className="muted">นับตามวันที่รับและจ่ายจริง มัดจำที่รับเดือนนี้จึงอยู่เดือนนี้ แม้เข้าพักเดือนหน้า</p>
            <Ledger data={data} onEdit={setEditing} />
          </section>
        </div>
      )}
      {editing && (
        <ExpenseSheet
          expense={editing === 'new' ? null : editing}
          today={today}
          onClose={() => setEditing(null)}
        />
      )}
    </main>
  );
}
