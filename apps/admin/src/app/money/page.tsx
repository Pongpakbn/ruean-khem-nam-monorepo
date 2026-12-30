'use client';

import {
  EXPENSE_LABEL,
  type Expense,
  type ExpenseCategory,
  expenseSchema,
  METHOD_LABEL,
  type MoneyView,
  type MonthReport,
  type MonthTotals,
  PAYMENT_LABEL,
  signed,
  todayInThailand,
} from '@rkn/shared';
import {
  Badge,
  Button,
  DatePicker,
  EmptyState,
  Field,
  Input,
  SegmentedControl,
  Select,
  SignedAmount,
  StatCard,
  StatGrid,
} from '@rkn/ui';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CalendarIcon,
  DatabaseIcon,
  DownloadIcon,
  PlusIcon,
} from '@rkn/ui/icons';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Donut } from '../_components/Donut';
import { Header } from '../_components/Header';
import { type ListColumn, ListTable } from '../_components/ListTable';
import { MoneyChart } from '../_components/MoneyChart';
import { MonthNav, MonthSelect } from '../_components/Month';
import { Rolling, SlidingPill } from '../_components/Motion';
import {
  AmountField,
  ConfirmButton,
  done,
  FormDialog,
  Muted,
  Page,
  Panel,
  PhotoField,
  RowLink,
  rowsPressable,
  STAT_GRID,
  Waiting,
} from '../_components/ui';
import { messageOf, useMoney, useRemoveExpense, useSaveExpense, useUpload } from '../_lib/api';
import { download, moneyCsv } from '../_lib/csv';
import { baht, monthName, shortDate, shortMonth, useNow } from '../_lib/format';
import { isMonth, monthStart, monthsFrom } from '../_lib/nights';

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
      <span className="flex items-center gap-inline-sm">
        {r.amount < 0 ? (
          <ArrowUpIcon size="sm" className="shrink-0 text-feedback-danger-foreground" />
        ) : (
          <ArrowDownIcon size="sm" className="shrink-0 text-feedback-success-foreground" />
        )}
        <RowLink
          {...(r.expense
            ? { onClick: () => r.expense && onEdit(r.expense) }
            : { href: `/bookings/${r.bookingId}` })}
          note={r.expense?.fileId && 'มีรูปบิล'}
        >
          {r.what}
        </RowLink>
      </span>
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
    <section className="flex flex-col gap-stack-md">
      <div className="flex flex-col gap-stack-xs">
        <h2 className="text-heading-sm">รายการเงินเข้าและเงินออก</h2>
        <Muted>นับตามวันที่รับและจ่ายจริง มัดจำที่รับเดือนนี้จึงอยู่เดือนนี้ แม้เข้าพักเดือนหน้า</Muted>
      </div>
      <SlidingPill>
        <SegmentedControl
          aria-label="เงินเข้าหรือเงินออก"
          className="self-start"
          value={side}
          onValueChange={setSide}
          options={[
            { value: 'all', label: 'ทั้งหมด', count: all.length },
            { value: 'in', label: 'เงินเข้า', count: all.filter((r) => r.amount > 0).length },
            { value: 'out', label: 'เงินออก', count: all.filter((r) => r.amount <= 0).length },
          ]}
        />
      </SlidingPill>
      <ListTable
        caption={`เงินเข้าออก ${monthName(`${month}-01`)}`}
        className={rowsPressable}
        rows={rows}
        columns={columns}
        getRowId={(r) => r.key}
        pageSize={20}
        search={{ label: 'ค้นหารายการเงิน', value: search, onChange: setSearch }}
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

/** ตัวเลขของเดือนพร้อมยอดเดือนก่อนไว้เทียบ */
function Totals({
  report: r,
  unchecked,
  previous,
  loading,
}: {
  report: MonthReport;
  unchecked: number;
  previous: MonthTotals | undefined;
  loading: boolean;
}) {
  const before = (of: (m: MonthTotals) => number) =>
    previous && `${shortMonth(`${previous.month}-01`)} ${baht(of(previous))}`;
  const electricity =
    r.electricityPerNight !== null
      ? `ค่าไฟ ${baht(r.electricityPerNight)} ต่อคืน`
      : r.nightsStayed > 0 && 'รอค่าไฟ';
  const left = previous ? previous.income - previous.expense : 0;
  const change = left > 0 ? Math.round(((r.profit - left) / left) * 100) : null;
  const power = r.byCategory.find((c) => c.category === 'electricity')?.amount ?? 0;
  const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' · ');
  return (
    <StatGrid aria-label="ยอดเดือนนี้" columns={4} className={STAT_GRID} aria-busy={loading}>
      <StatCard
        icon={<DatabaseIcon />}
        label="คงเหลือ"
        badge={
          change !== null && (
            <Badge tone={change < 0 ? 'danger' : 'success'}>
              {change < 0 ? '▼' : '▲'} {Math.abs(change)}%
            </Badge>
          )
        }
        value={<Rolling text={baht(r.profit)} />}
        hint={join(
          before((m) => m.income - m.expense),
          'เงินเข้าลบเงินออก',
        )}
      />
      <StatCard
        icon={<ArrowDownIcon />}
        label="เงินเข้า"
        value={<Rolling text={baht(r.income)} />}
        hint={join(
          `โอน ${baht(r.byMethod.transfer)}`,
          `เงินสด ${baht(r.byMethod.cash)}`,
          unchecked > 0 && `รอเช็กอีก ${baht(unchecked)} ยังไม่นับ`,
        )}
      />
      <StatCard
        icon={<ArrowUpIcon />}
        label="เงินออก"
        value={<Rolling text={baht(r.expense)} />}
        hint={join(
          before((m) => m.expense),
          r.expense > 0 && power > 0 && `ค่าไฟ ${Math.round((power / r.expense) * 100)}%`,
        )}
      />
      <StatCard
        icon={<CalendarIcon />}
        label="คืนที่จองแล้ว"
        badge={
          <Badge className="max-sm:hidden">
            {Math.round((r.nightsBooked / r.nightsInMonth) * 100)}%
          </Badge>
        }
        value={<Rolling text={`${r.nightsBooked} จาก ${r.nightsInMonth} คืน`} />}
        hint={join(
          `พักแล้ว ${r.nightsStayed} คืน`,
          electricity,
          r.cancelled > 0 && `ยกเลิก ${r.cancelled}`,
          r.noShow > 0 && `ไม่มา ${r.noShow}`,
        )}
      />
    </StatGrid>
  );
}

/** เงินเข้ามาจากอะไร */
function IncomeSources({ report: r }: { report: MonthReport }) {
  return (
    <Panel icon={<ArrowDownIcon />} title="เงินมาจากไหน">
      <Donut
        title="เงินเข้า"
        empty="เดือนนี้ยังไม่มีเงินเข้า"
        parts={[
          { label: 'บ้านพัก', amount: r.byStay.cabin },
          { label: 'ลานกางเต็นท์', amount: r.byStay.camp },
          { label: 'เตียงเสริม', amount: r.byStay.extraBeds },
          { label: 'ค่าส่วนกลาง', amount: r.byStay.common },
          { label: 'ค่าเสียหาย', amount: r.byStay.damage },
        ]}
      />
    </Panel>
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
  return (
    <Page>
      <Header
        title="การเงิน"
        action={
          <Button iconStart={<PlusIcon size="sm" />} onClick={() => setEditing('new')}>
            เพิ่มรายจ่าย
          </Button>
        }
        tabs={
          <div className="flex flex-wrap items-center gap-inline-sm">
            <MonthSelect
              month={month}
              // เดือนที่มาจากลิงก์อาจเก่ากว่าข้อมูลแรก ต้องยังเลือกอยู่ได้
              months={monthsFrom(
                [data?.since ?? month, month].sort()[0] as string,
                today.slice(0, 7),
              )}
              onMonth={setMonth}
            />
            <MonthNav
              month={`${month}-01`}
              today={today}
              last={monthStart(today)}
              onMonth={(m) => setMonth(m.slice(0, 7))}
            />
          </div>
        }
      />
      {!data || !r ? (
        <Waiting error={money.error} retry={() => void money.refetch()} />
      ) : (
        <>
          <Totals
            report={r}
            unchecked={data.unchecked}
            previous={data.months.at(-2)}
            loading={money.isPlaceholderData}
          />
          <div className="grid gap-inline-lg xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <IncomeSources report={r} />
            <MoneyChart month={month} />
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
