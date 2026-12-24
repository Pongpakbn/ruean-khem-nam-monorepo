'use client';

import { DownloadIcon, PlusIcon } from '@pongpakbn/icons';
import {
  Button,
  DatePicker,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Progress,
  SectionCard,
  Select,
  SignedAmount,
  StatCard,
  StatGrid,
} from '@pongpakbn/ui';
import {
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
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Donut } from '../_components/Donut';
import { type ListColumn, ListTable } from '../_components/ListTable';
import { MoneyChart } from '../_components/MoneyChart';
import { MonthNav } from '../_components/Month';
import {
  AmountField,
  ConfirmButton,
  done,
  Facts,
  FormDialog,
  Muted,
  Page,
  PhotoField,
  RowLink,
  rowsPressable,
  Waiting,
} from '../_components/ui';
import { messageOf, useMoney, useRemoveExpense, useSaveExpense, useUpload } from '../_lib/api';
import { download, moneyCsv } from '../_lib/csv';
import { baht, monthName, shortDate, useNow } from '../_lib/format';
import { isMonth, monthStart } from '../_lib/nights';

const CATEGORIES = Object.entries(EXPENSE_LABEL).map(([value, label]) => ({ value, label }));

function ExpenseDialog({
  expense,
  today,
  onClose,
}: {
  expense: Expense | null;
  today: string;
  onClose: () => void;
}) {
  const [start] = useState({
    spentOn: expense?.spentOn ?? today,
    category: expense?.category ?? ('electricity' as ExpenseCategory),
    amount: String(expense?.amount ?? ''),
    note: expense?.note ?? '',
    fileId: expense?.fileId ?? null,
  });
  const [d, setD] = useState(start);
  const [error, setError] = useState('');
  const save = useSaveExpense();
  const remove = useRemoveExpense();
  const upload = useUpload();
  const problem = (e: unknown) => setError(messageOf(e));
  const up = (o: Partial<typeof d>) => {
    setError('');
    setD((p) => ({ ...p, ...o }));
  };

  function submit() {
    const checked = expenseSchema.safeParse({ ...d, amount: Number(d.amount) });
    if (!checked.success) return setError(checked.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง');
    save.mutate(
      { ...checked.data, id: expense?.id },
      {
        onSuccess: () => {
          done('บันทึกรายจ่ายแล้ว');
          onClose();
        },
        onError: problem,
      },
    );
  }
  return (
    <FormDialog
      title={expense ? 'แก้รายจ่าย' : 'เพิ่มรายจ่าย'}
      submit="บันทึก"
      size="md"
      onSubmit={submit}
      onClose={onClose}
      dirty={(Object.keys(d) as (keyof typeof d)[]).some((k) => d[k] !== start[k])}
      busy={save.isPending}
      blocked={Number(d.amount) < 1 || upload.isPending}
      error={error}
      start={
        expense && (
          <ConfirmButton
            size="md"
            title="ลบรายจ่ายนี้"
            description={`${EXPENSE_LABEL[expense.category]} ${baht(expense.amount)} จะหายจากยอดเดือน เอากลับมาไม่ได้`}
            confirm="ลบ"
            onConfirm={async () => {
              await remove.mutateAsync(expense.id);
              done('ลบรายจ่ายแล้ว');
              onClose();
            }}
          >
            ลบรายจ่าย
          </ConfirmButton>
        )
      }
    >
      <Field label="ค่าอะไร">
        <Select
          options={CATEGORIES}
          value={d.category}
          onValueChange={(category) => up({ category: category as ExpenseCategory })}
        />
      </Field>
      <div className="grid gap-inline-md sm:grid-cols-2">
        <AmountField label="ยอด" value={d.amount} onChange={(amount) => up({ amount })} />
        <Field label="วันที่จ่าย">
          <DatePicker
            max={today}
            value={d.spentOn}
            onValueChange={(spentOn) => up({ spentOn: spentOn ?? '' })}
          />
        </Field>
      </div>
      <Field label="โน้ต" markOptional>
        <Input value={d.note} maxLength={500} onChange={(e) => up({ note: e.target.value })} />
      </Field>
      <PhotoField
        optional
        label="รูปบิล"
        photo={d.fileId ? { id: d.fileId, alt: 'รูปบิล' } : null}
        busy={upload.isPending}
        onPick={(file) =>
          upload.mutate(
            { kind: 'bill', file },
            { onSuccess: ({ id }) => up({ fileId: id }), onError: problem },
          )
        }
      />
    </FormDialog>
  );
}

interface Row {
  key: string;
  date: string;
  what: string;
  detail: string;
  how: string;
  amount: number;
  bookingId?: string;
  expense?: Expense;
}

const rowsOf = ({ payments, expenses }: MoneyView): Row[] =>
  [
    ...payments.map((p) => ({
      key: `p${p.id}`,
      date: p.paidOn,
      what: PAYMENT_LABEL[p.kind],
      detail: p.guestName,
      how: METHOD_LABEL[p.method],
      amount: signed(p),
      bookingId: p.bookingId,
    })),
    ...expenses.map((e) => ({
      key: `e${e.id}`,
      date: e.spentOn,
      what: EXPENSE_LABEL[e.category],
      detail: e.note,
      how: '',
      amount: -e.amount,
      expense: e,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

const columnsFor = (onEdit: (e: Expense) => void): ListColumn<Row>[] => [
  {
    id: 'what',
    header: 'รายการ',
    value: (r) => r.what,
    cell: (r) => (
      <RowLink
        {...(r.expense
          ? { onClick: () => r.expense && onEdit(r.expense) }
          : { href: `/bookings/${r.bookingId}` })}
        note={r.expense?.fileId && 'มีรูปบิล'}
      >
        {r.what}
      </RowLink>
    ),
  },
  { id: 'detail', header: 'รายละเอียด', value: (r) => r.detail, cell: (r) => r.detail },
  {
    id: 'date',
    header: 'วันที่',
    value: (r) => r.date,
    text: (r) => shortDate(r.date),
    cell: (r) => <span className="whitespace-nowrap">{shortDate(r.date)}</span>,
  },
  {
    id: 'how',
    header: 'โอนหรือเงินสด',
    value: (r) => r.how,
    cell: (r) => r.how,
    hideOnMobile: true,
  },
  {
    id: 'amount',
    header: 'ยอด',
    value: (r) => r.amount,
    text: (r) => `${r.amount < 0 ? 'เงินออก' : 'เงินเข้า'} ${baht(Math.abs(r.amount))}`,
    cell: (r) => (
      <SignedAmount amount={r.amount} sign={r.amount < 0 ? '-' : '+'} fractionDigits={0} />
    ),
    numeric: true,
  },
];

function Ledger({
  data,
  month,
  onEdit,
}: {
  data: MoneyView;
  month: string;
  onEdit: (e: Expense) => void;
}) {
  const [search, setSearch] = useState('');
  const [side, setSide] = useState('all');
  const columns = useMemo(() => columnsFor(onEdit), [onEdit]);
  const all = useMemo(() => rowsOf(data), [data]);
  const q = search.trim().toLowerCase();
  const rows = useMemo(
    () =>
      all.filter(
        (r) =>
          (side === 'all' || r.amount > 0 === (side === 'in')) &&
          `${r.what} ${r.detail} ${r.how}`.toLowerCase().includes(q),
      ),
    [all, side, q],
  );
  return (
    <section className="flex flex-col gap-stack-sm">
      <h2 className="text-heading-sm">รายการเงินเข้าและเงินออก</h2>
      <Muted>นับตามวันที่รับและจ่ายจริง มัดจำที่รับเดือนนี้จึงอยู่เดือนนี้ แม้เข้าพักเดือนหน้า</Muted>
      <ListTable
        caption={`เงินเข้าออก ${monthName(`${month}-01`)}`}
        className={rowsPressable}
        rows={rows}
        columns={columns}
        getRowId={(r) => r.key}
        pageSize={20}
        search={{ label: 'ค้นหารายการเงิน', value: search, onChange: setSearch }}
        filters={[
          {
            id: 'side',
            label: 'เงินเข้าหรือเงินออก',
            value: side,
            onChange: setSide,
            options: [
              { value: 'all', label: 'ทั้งหมด' },
              { value: 'in', label: 'เงินเข้า' },
              { value: 'out', label: 'เงินออก' },
            ],
          },
        ]}
        actions={
          all.length > 0 && (
            <Button
              variant="secondary"
              iconStart={<DownloadIcon size="sm" />}
              onClick={() => download(`เรือนเข็มน้ำ-${month}.csv`, moneyCsv(data))}
            >
              ดาวน์โหลดเป็น Excel
            </Button>
          )
        }
        narrowed={all.length > rows.length}
        noResults="ไม่พบรายการที่ค้นหา"
        empty={<EmptyState size="sm" title="เดือนนี้ยังไม่มีเงินเข้าออก" />}
      />
    </section>
  );
}

export default function MoneyPage() {
  const today = todayInThailand(useNow());
  const asked = useSearchParams().get('month');
  const [month, setMonth] = useState(isMonth(asked) ? asked : today.slice(0, 7));
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);
  const money = useMoney(month);
  const data = money.data;
  const r = data?.report;
  const first = `${month}-01`;
  return (
    <Page>
      <PageHeader
        className="mb-0"
        title="เงิน"
        action={
          <Button iconStart={<PlusIcon size="sm" />} onClick={() => setEditing('new')}>
            เพิ่มรายจ่าย
          </Button>
        }
      />
      <div className="flex items-center justify-between gap-inline-md">
        <h2 aria-live="polite" className="text-heading-sm">
          {monthName(first)}
        </h2>
        <MonthNav
          month={first}
          onMonth={(m) => setMonth(m.slice(0, 7))}
          today={today}
          last={monthStart(today)}
        />
      </div>
      {!data || !r ? (
        <Waiting error={money.error} retry={() => void money.refetch()} />
      ) : (
        <>
          <StatGrid aria-label="ยอดเดือนนี้" columns={3} aria-busy={money.isPlaceholderData}>
            <StatCard
              label="เงินเข้า"
              value={baht(r.income)}
              hint="มัดจำ ค่าที่พัก และค่าเสียหายที่รับจริง หักเงินที่คืนลูกค้าแล้ว"
            />
            <StatCard label="เงินออก" value={baht(r.expense)} hint="ค่าใช้จ่ายของที่พักที่ลงเอง เช่น ค่าไฟ" />
            <StatCard label="คงเหลือ" value={baht(r.profit)} hint="เงินเข้าลบเงินออกของเดือนนี้" />
          </StatGrid>
          <MoneyChart month={month} />
          <div className="grid items-start gap-inline-lg lg:grid-cols-2">
            <SectionCard title="เงินเข้าจากอะไร">
              <Donut
                empty="เดือนนี้ยังไม่มีเงินเข้า"
                parts={[
                  { label: 'บ้านพัก', amount: r.byStay.cabin },
                  { label: 'ลานกางเต็นท์', amount: r.byStay.camp },
                  { label: 'เตียงเสริม', amount: r.byStay.extraBeds },
                  { label: 'ค่าเสียหาย', amount: r.byStay.damage },
                ]}
              />
            </SectionCard>
            <SectionCard title="เงินเข้าทางไหน">
              <Donut
                empty="เดือนนี้ยังไม่มีเงินเข้า"
                parts={[
                  { label: 'โอนเข้าบัญชี', amount: r.byMethod.transfer },
                  { label: 'เงินสด', amount: r.byMethod.cash },
                ]}
              />
            </SectionCard>
            <SectionCard title="เงินออกค่าอะไร">
              <Donut
                empty="ยังไม่ได้ลงรายจ่าย"
                parts={r.byCategory.map((c) => ({
                  label: EXPENSE_LABEL[c.category],
                  amount: c.amount,
                }))}
              />
            </SectionCard>
            <SectionCard title="คนพัก" description="นับคืนที่ยืนยันแล้ว คืนรอตรวจสลิปและคืนปิดไม่นับ">
              <Progress
                label={`จองแล้ว ${r.nightsBooked} จาก ${r.nightsInMonth} คืน`}
                value={r.nightsBooked}
                max={r.nightsInMonth}
                showValue
              />
              <Facts
                rows={[
                  ['พักแล้ว', `${r.nightsStayed} คืน`],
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
            </SectionCard>
          </div>
          <Ledger key={month} data={data} month={month} onEdit={setEditing} />
        </>
      )}
      {editing && (
        <ExpenseDialog
          expense={editing === 'new' ? null : editing}
          today={today}
          onClose={() => setEditing(null)}
        />
      )}
    </Page>
  );
}
