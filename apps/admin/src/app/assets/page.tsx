'use client';

import { CheckCircleIcon, ClockIcon, DatabaseIcon, PlusIcon } from '@pongpakbn/icons';
import {
  ActionMenu,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  SegmentedControl,
  Select,
  StatCard,
  StatGrid,
  Switch,
  Tag,
} from '@pongpakbn/ui';
import { CONDITION_LABEL, type Condition, type Item, itemSchema, type Repair } from '@rkn/shared';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useMemo, useState } from 'react';
import { Header } from '../_components/Header';
import { type ListColumn, ListTable } from '../_components/ListTable';
import { Rolling, SlidingPill } from '../_components/Motion';
import {
  AmountField,
  Choices,
  ConfirmButton,
  done,
  FormDialog,
  Muted,
  Page,
  Panel,
  PhotoField,
  ruled,
  STAT_GRID,
  TextLink,
  Waiting,
} from '../_components/ui';
import {
  fileUrl,
  messageOf,
  useAddRepair,
  useFinishRepair,
  useItems,
  useRemoveItem,
  useRemoveRepair,
  useRepairs,
  useSaveItem,
  useUpload,
} from '../_lib/api';
import { baht, shortDate } from '../_lib/format';

const CONDITIONS = Object.entries(CONDITION_LABEL) as [Condition, string][];
const PLACES = ['บ้าน', 'ห้องน้ำ', 'ครัว', 'ลาน', 'ห้องเก็บของ'];

function ItemDialog({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const [start] = useState({
    name: item?.name ?? '',
    location: item?.location ?? '',
    quantity: String(item?.quantity ?? 1),
    unitValue: String(item?.unitValue ?? ''),
    condition: item?.condition ?? ('good' as Condition),
    inCheck: item?.inCheck ?? true,
    note: item?.note ?? '',
    fileId: item?.fileId ?? null,
  });
  const [d, setD] = useState(start);
  const [error, setError] = useState('');
  const save = useSaveItem();
  const remove = useRemoveItem();
  const upload = useUpload();
  const up = (o: Partial<typeof d>) => {
    setError('');
    setD((p) => ({ ...p, ...o }));
  };
  const problem = (e: unknown) => setError(messageOf(e));

  function submit() {
    const checked = itemSchema.safeParse({
      ...d,
      quantity: Number(d.quantity),
      unitValue: d.unitValue === '' ? null : Number(d.unitValue),
    });
    if (!checked.success) return setError(checked.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง');
    save.mutate(
      item ? { ...checked.data, id: item.id, seenQuantity: item.quantity } : checked.data,
      {
        onSuccess: () => {
          done('บันทึกแล้ว');
          onClose();
        },
        onError: problem,
      },
    );
  }
  return (
    <FormDialog
      title={item ? 'แก้ข้อมูลของ' : 'เพิ่มของ'}
      submit="บันทึก"
      size="md"
      onSubmit={submit}
      onClose={onClose}
      dirty={(Object.keys(d) as (keyof typeof d)[]).some((k) => d[k] !== start[k])}
      busy={save.isPending}
      blocked={upload.isPending}
      error={error}
      start={
        item && (
          <ConfirmButton
            size="md"
            title={`เอา${item.name}ออก`}
            description="ของจะหายจากรายการและจากการเช็กหลังลูกค้าออก"
            confirm="เอาออก"
            onConfirm={async () => {
              await remove.mutateAsync(item.id);
              done('เอาออกจากรายการแล้ว');
              onClose();
            }}
          >
            เอาออกจากรายการ
          </ConfirmButton>
        )
      }
    >
      <Field label="ชื่อของ">
        <Input
          value={d.name}
          maxLength={100}
          placeholder="เช่น พัดลม ผ้าห่ม แก้วน้ำ"
          onChange={(e) => up({ name: e.target.value })}
        />
      </Field>
      <div className="grid gap-inline-md sm:grid-cols-2">
        <Field label="จำนวนที่มี">
          <Input
            inputMode="numeric"
            autoComplete="off"
            value={d.quantity}
            onChange={(e) => up({ quantity: e.target.value.replace(/\D/g, '') })}
          />
        </Field>
        <AmountField
          label="มูลค่าต่อชิ้น"
          optional
          hint="ราคาที่ซื้อ หรือราคาถ้าต้องซื้อใหม่"
          value={d.unitValue}
          onChange={(unitValue) => up({ unitValue })}
        />
      </div>
      <div className="flex flex-col gap-stack-sm">
        <Field label="อยู่ตรงไหน" markOptional>
          <Input
            value={d.location}
            maxLength={100}
            onChange={(e) => up({ location: e.target.value })}
          />
        </Field>
        <div className="flex flex-wrap gap-inline-xs">
          {PLACES.map((p) => (
            <Tag
              key={p}
              selected={d.location === p}
              onSelectedChange={(on) => up({ location: on ? p : '' })}
            >
              {p}
            </Tag>
          ))}
        </div>
      </div>
      <Choices
        label="สภาพ"
        options={CONDITIONS}
        value={d.condition}
        onChange={(condition) => up({ condition })}
      />
      <Switch
        label="เช็กทุกครั้งที่ลูกค้าออก"
        checked={d.inCheck}
        onCheckedChange={(inCheck) => up({ inCheck })}
      />
      <Field label="โน้ต" markOptional>
        <Input value={d.note} maxLength={500} onChange={(e) => up({ note: e.target.value })} />
      </Field>
      <PhotoField
        optional
        label="รูปของ"
        photo={d.fileId ? { id: d.fileId, alt: d.name || 'รูปของ' } : null}
        busy={upload.isPending}
        onPick={(file) =>
          upload.mutate(
            { kind: 'item', file },
            { onSuccess: ({ id }) => up({ fileId: id }), onError: problem },
          )
        }
      />
    </FormDialog>
  );
}

function Totals() {
  const items = useItems().data;
  const repairs = useRepairs().data;
  if (!items || !repairs) return null;
  const priced = items.filter((i) => i.unitValue !== null).length;
  const checked = items.filter((i) => i.inCheck).length;
  const open = repairs.filter((r) => !r.doneOn).length;
  return (
    <StatGrid aria-label="สรุปทรัพย์สิน" columns={3} className={STAT_GRID}>
      <StatCard
        icon={<DatabaseIcon />}
        label="มูลค่ารวม"
        value={<Rolling text={baht(items.reduce((sum, i) => sum + (worthOf(i) ?? 0), 0))} />}
        hint={`ใส่ราคาแล้ว ${priced} จาก ${items.length} รายการ`}
      />
      <StatCard
        icon={<CheckCircleIcon />}
        label="อยู่ในรายการเช็ก"
        value={<Rolling text={`${checked} จาก ${items.length}`} />}
        hint="เช็กทุกครั้งหลังลูกค้าออก"
      />
      <StatCard
        icon={<ClockIcon />}
        label="งานซ่อมค้าง"
        value={<Rolling text={`${open} งาน`} />}
        hint={open > 0 ? 'ยังไม่เสร็จ' : 'ไม่มี'}
      />
    </StatGrid>
  );
}

/** มูลค่ารวมของรายการนี้ ยังไม่ได้ใส่ราคาเป็น null */
const worthOf = (i: Item) => (i.unitValue === null ? null : i.unitValue * i.quantity);
const worthText = (i: Item) => {
  const worth = worthOf(i);
  return worth === null ? 'ยังไม่ได้ใส่' : baht(worth);
};

function Items({ onEdit }: { onEdit: (i: Item) => void }) {
  const items = useItems();
  const repairs = useRepairs().data;
  const [search, setSearch] = useState('');
  const columns = useMemo<ListColumn<Item>[]>(
    () => [
      {
        id: 'name',
        header: 'ของ',
        value: (i) => i.name,
        cell: (i) => (
          <span className="flex items-center gap-inline-md">
            {i.fileId && (
              <img
                src={fileUrl(i.fileId)}
                alt=""
                loading="lazy"
                className="size-control-lg rounded-control-sm object-cover"
              />
            )}
            <span className="flex flex-col items-start">
              <button
                type="button"
                onClick={() => onEdit(i)}
                className="wds-focus-ring rounded-control-sm text-start underline-offset-2 hover:underline"
              >
                {i.name}
              </button>
              {i.note && <span className="text-caption text-text-secondary">{i.note}</span>}
            </span>
          </span>
        ),
      },
      {
        id: 'place',
        header: 'อยู่ที่',
        value: (i) => i.location || 'ยังไม่ได้ระบุ',
        filter: true,
        cell: (i) => <Badge emphasis="outline">{i.location || 'ยังไม่ได้ระบุ'}</Badge>,
      },
      {
        id: 'state',
        header: 'สภาพ',
        value: (i) => CONDITION_LABEL[i.condition],
        filter: true,
        cell: (i) => (
          <span className="inline-flex flex-wrap items-center gap-inline-xs">
            {CONDITION_LABEL[i.condition]}
            {!i.inCheck && <span className="text-text-secondary">ไม่อยู่ในรายการเช็ก</span>}
            {repairs?.some((r) => r.itemId === i.id && !r.doneOn) && (
              <Badge tone="warning">มีงานซ่อมค้าง</Badge>
            )}
          </span>
        ),
      },
      { id: 'quantity', header: 'จำนวน', value: (i) => i.quantity, numeric: true },
      {
        id: 'worth',
        header: 'มูลค่า',
        value: (i) => worthOf(i) ?? 0,
        text: worthText,
        cell: (i) => <span className="whitespace-nowrap">{worthText(i)}</span>,
        numeric: true,
      },
    ],
    [onEdit, repairs],
  );
  const list = items.data;
  const q = search.trim().toLowerCase();
  const shown = useMemo(
    () => list?.filter((i) => `${i.name} ${i.note}`.toLowerCase().includes(q)),
    [list, q],
  );
  if (!shown) return <Waiting error={items.error} retry={() => void items.refetch()} />;
  return (
    <ListTable
      caption="ของทั้งหมด"
      rows={shown}
      columns={columns}
      getRowId={(i) => String(i.id)}
      pageSize={30}
      search={{ label: 'ค้นหาของ', value: search, onChange: setSearch }}
      narrowed={!!q}
      noResults="ไม่พบของที่ค้นหา"
      empty={
        <EmptyState
          size="sm"
          title="ยังไม่มีรายการของ"
          description="เริ่มจากของที่ต้องเช็กทุกครั้งหลังลูกค้าออก เช่น ผ้าห่ม พัดลม แก้วน้ำ"
        />
      }
    />
  );
}

const NO_ITEM = 'none';

function RepairDialog({ onClose }: { onClose: () => void }) {
  const items = useItems();
  const add = useAddRepair();
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [itemId, setItemId] = useState(NO_ITEM);
  return (
    <FormDialog
      title="เพิ่มงานซ่อม"
      submit="บันทึก"
      size="md"
      onClose={onClose}
      dirty={!!title || !!note}
      busy={add.isPending}
      blocked={!title.trim()}
      error={add.error?.message}
      onSubmit={() =>
        add.mutate(
          { title, note, itemId: itemId === NO_ITEM ? null : Number(itemId) },
          {
            onSuccess: () => {
              done('เพิ่มงานซ่อมแล้ว');
              onClose();
            },
          },
        )
      }
    >
      <Field label="ซ่อมอะไร">
        <Input
          value={title}
          maxLength={150}
          placeholder="เช่น ก๊อกน้ำรั่ว"
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>
      {!!items.data?.length && (
        <Field label="ของในรายการ">
          <Select
            value={itemId}
            onValueChange={setItemId}
            options={[
              { value: NO_ITEM, label: 'ไม่เกี่ยวกับของในรายการ' },
              ...items.data.map((i) => ({ value: String(i.id), label: i.name })),
            ]}
          />
        </Field>
      )}
      <Field label="โน้ต" markOptional>
        <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </FormDialog>
  );
}

function FinishDialog({ repair, onClose }: { repair: Repair; onClose: () => void }) {
  const [cost, setCost] = useState('');
  const finish = useFinishRepair();
  return (
    <FormDialog
      title="ซ่อมเสร็จแล้ว"
      submit="บันทึกว่าซ่อมเสร็จ"
      onClose={onClose}
      busy={finish.isPending}
      error={finish.error?.message}
      onSubmit={() =>
        finish.mutate(
          { id: repair.id, cost: Number(cost) || null },
          {
            onSuccess: () => {
              done(Number(cost) ? 'ปิดงานซ่อม และลงเป็นรายจ่ายแล้ว' : 'ปิดงานซ่อมแล้ว');
              onClose();
            },
          },
        )
      }
    >
      <p>{repair.title}</p>
      <AmountField
        label="ค่าซ่อม"
        optional
        hint="ลงเป็นรายจ่ายของวันนี้ให้เอง ไม่เสียเงินเว้นว่างไว้"
        value={cost}
        onChange={setCost}
      />
    </FormDialog>
  );
}

function RepairRows({ list, end }: { list: Repair[]; end: (r: Repair) => ReactNode }) {
  return (
    <ul className={ruled}>
      {list.map((r) => (
        <li
          key={r.id}
          className="flex flex-wrap items-center justify-between gap-inline-md py-inset-sm first:pt-0 last:pb-0"
        >
          <span className="min-w-0">
            <b className="text-label-lg">{r.title}</b>
            {r.note && <Muted>{r.note}</Muted>}
            <Muted>
              แจ้ง {shortDate(r.reportedOn)}
              {r.bookingId && (
                <>
                  {' '}
                  หลัง <TextLink href={`/bookings/${r.bookingId}`}>การจอง {r.bookingId}</TextLink>
                </>
              )}
            </Muted>
          </span>
          {end(r)}
        </li>
      ))}
    </ul>
  );
}

function Repairs() {
  const repairs = useRepairs();
  const remove = useRemoveRepair();
  const [finishing, setFinishing] = useState<Repair | null>(null);
  const [removing, setRemoving] = useState<Repair | null>(null);
  const list = repairs.data;
  if (!list) return <Waiting error={repairs.error} retry={() => void repairs.refetch()} />;
  const open = list.filter((r) => !r.doneOn);
  const finished = list.filter((r) => r.doneOn);
  return (
    <>
      <Panel icon={<ClockIcon />} title="ยังไม่เสร็จ">
        {open.length === 0 ? (
          <EmptyState size="sm" variant="cleared" title="ไม่มีงานซ่อมค้าง" />
        ) : (
          <RepairRows
            list={open}
            end={(r) => (
              <span className="flex items-center gap-inline-xs">
                <Button variant="secondary" size="sm" onClick={() => setFinishing(r)}>
                  ซ่อมเสร็จแล้ว
                </Button>
                <ActionMenu
                  label={`ทำอย่างอื่นกับงานซ่อม ${r.title}`}
                  items={[{ label: 'ลบงานซ่อม', destructive: true, onSelect: () => setRemoving(r) }]}
                />
              </span>
            )}
          />
        )}
      </Panel>
      {finished.length > 0 && (
        <Panel icon={<CheckCircleIcon />} title="ซ่อมแล้ว">
          <RepairRows
            list={finished}
            end={(r) => (
              <span className="text-end">
                {r.cost > 0 ? baht(r.cost) : 'ไม่เสียเงิน'}
                <Muted>เสร็จ {shortDate(r.doneOn ?? '')}</Muted>
              </span>
            )}
          />
        </Panel>
      )}
      {finishing && <FinishDialog repair={finishing} onClose={() => setFinishing(null)} />}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        tone="danger"
        title="ลบงานซ่อม"
        description={`${removing?.title ?? ''} จะหายจากรายการ เอากลับมาไม่ได้`}
        confirmLabel="ลบ"
        onConfirm={async () => {
          if (removing) await remove.mutateAsync(removing.id);
          done('ลบงานซ่อมแล้ว');
        }}
      />
    </>
  );
}

export default function AssetsPage() {
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<'items' | 'repairs'>(
    searchParams.get('tab') === 'repairs' ? 'repairs' : 'items',
  );
  const [dialog, setDialog] = useState<Item | 'item' | 'repair' | null>(null);
  const items = useItems().data;
  const open = useRepairs().data?.filter((r) => !r.doneOn).length;
  return (
    <Page>
      <Header
        title="ทรัพย์สินและงานซ่อม"
        action={
          <Button
            iconStart={<PlusIcon size="sm" />}
            onClick={() => setDialog(tab === 'items' ? 'item' : 'repair')}
          >
            {tab === 'items' ? 'เพิ่มของ' : 'เพิ่มงานซ่อม'}
          </Button>
        }
        tabs={
          <SlidingPill>
            <SegmentedControl
              aria-label="ดูอะไร"
              value={tab}
              onValueChange={setTab}
              options={[
                { value: 'items', label: items ? `ของทั้งหมด ${items.length}` : 'ของทั้งหมด' },
                { value: 'repairs', label: open ? `งานซ่อม ${open}` : 'งานซ่อม' },
              ]}
            />
          </SlidingPill>
        }
      />
      <Totals />
      {tab === 'items' ? <Items onEdit={setDialog} /> : <Repairs />}
      {dialog === 'repair' ? (
        <RepairDialog onClose={() => setDialog(null)} />
      ) : (
        dialog && (
          <ItemDialog item={dialog === 'item' ? null : dialog} onClose={() => setDialog(null)} />
        )
      )}
    </Page>
  );
}
