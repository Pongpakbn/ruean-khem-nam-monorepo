'use client';

import { PlusIcon } from '@pongpakbn/icons';
import {
  ActionMenu,
  Badge,
  Button,
  type ColumnDef,
  ConfirmDialog,
  DataTable,
  DataTableToolbar,
  EmptyState,
  Field,
  Input,
  PageHeader,
  SectionCard,
  SegmentedControl,
  Select,
  Switch,
  Tag,
} from '@pongpakbn/ui';
import {
  CONDITION_LABEL,
  type Condition,
  type Item,
  isLow,
  itemSchema,
  type Repair,
} from '@rkn/shared';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useMemo, useState } from 'react';
import {
  AmountField,
  Choices,
  ConfirmButton,
  Count,
  done,
  FormDialog,
  failed,
  Muted,
  Page,
  PhotoField,
  ruled,
  TextLink,
  Waiting,
} from '../_components/ui';
import {
  fileUrl,
  messageOf,
  useAddRepair,
  useAdjustItem,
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
    kind: item?.kind ?? ('asset' as Item['kind']),
    location: item?.location ?? '',
    quantity: String(item?.quantity ?? 1),
    lowAt: String(item?.lowAt ?? ''),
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
  const supply = d.kind === 'supply';

  function submit() {
    const checked = itemSchema.safeParse({
      ...d,
      quantity: Number(d.quantity),
      lowAt: supply && d.lowAt !== '' ? Number(d.lowAt) : null,
      inCheck: !supply && d.inCheck,
    });
    if (!checked.success) return setError(checked.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง');
    save.mutate(
      { ...checked.data, id: item?.id },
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
          placeholder="เช่น พัดลม ผ้าเช็ดตัว สบู่"
          onChange={(e) => up({ name: e.target.value })}
        />
      </Field>
      <Choices
        label="ชนิด"
        value={d.kind}
        onChange={(kind) => up({ kind })}
        options={[
          ['asset', 'ของใช้ประจำ'],
          ['supply', 'ใช้แล้วหมดไป'],
        ]}
      />
      <div className="grid gap-inline-md sm:grid-cols-2">
        <Field label="จำนวนที่มี">
          <Input
            inputMode="numeric"
            autoComplete="off"
            value={d.quantity}
            onChange={(e) => up({ quantity: e.target.value.replace(/\D/g, '') })}
          />
        </Field>
        {supply && (
          <Field label="เตือนเมื่อเหลือ" markOptional>
            <Input
              inputMode="numeric"
              autoComplete="off"
              value={d.lowAt}
              onChange={(e) => up({ lowAt: e.target.value.replace(/\D/g, '') })}
            />
          </Field>
        )}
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
      {!supply && (
        <>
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
        </>
      )}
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

const itemNote = (i: Item) =>
  i.kind === 'supply'
    ? i.lowAt === null
      ? 'ใช้แล้วหมดไป'
      : `เตือนเมื่อเหลือ ${i.lowAt}`
    : `${CONDITION_LABEL[i.condition]}${i.inCheck ? '' : ' ไม่อยู่ในรายการเช็ก'}`;

const ITEM_FILTERS = [
  { value: 'all', label: 'ของทุกชนิด' },
  { value: 'asset', label: 'ของใช้ประจำ' },
  { value: 'supply', label: 'ใช้แล้วหมดไป' },
  { value: 'low', label: 'ใกล้หมด' },
];

function Items({ onEdit }: { onEdit: (i: Item) => void }) {
  const items = useItems();
  const repairs = useRepairs().data;
  const { mutate: adjust, isPending: adjusting } = useAdjustItem();
  const [search, setSearch] = useState('');
  const [place, setPlace] = useState('all');
  const [kind, setKind] = useState('all');
  const columns = useMemo<ColumnDef<Item>[]>(
    () => [
      {
        id: 'name',
        header: 'ของ',
        accessorFn: (i) => i.name,
        cell: ({ row: { original: i } }) => (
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
        accessorFn: (i) => i.location || 'ยังไม่ได้ระบุ',
      },
      {
        id: 'state',
        header: 'สภาพ',
        accessorFn: itemNote,
        cell: ({ row: { original: i } }) => (
          <span className="inline-flex flex-wrap items-center gap-inline-xs">
            {itemNote(i)}
            {isLow(i) && <Badge tone="warning">ใกล้หมด</Badge>}
            {repairs?.some((r) => r.itemId === i.id && !r.doneOn) && (
              <Badge tone="warning">มีงานซ่อมค้าง</Badge>
            )}
          </span>
        ),
      },
      {
        id: 'quantity',
        header: 'จำนวน',
        accessorFn: (i) => i.quantity,
        cell: ({ row: { original: i } }) =>
          i.kind === 'supply' ? (
            <Count
              value={i.quantity}
              less={`ใช้${i.name}ไป 1`}
              more={`เติม${i.name} 1`}
              busy={adjusting}
              onChange={(n) => adjust({ id: i.id, by: n - i.quantity }, { onError: failed })}
            />
          ) : (
            i.quantity
          ),
        meta: { numeric: true },
      },
    ],
    [onEdit, repairs, adjust, adjusting],
  );
  const list = items.data;
  if (!list) return <Waiting error={items.error} retry={() => void items.refetch()} />;
  const q = search.trim().toLowerCase();
  const shown = list.filter(
    (i) =>
      `${i.name} ${i.note}`.toLowerCase().includes(q) &&
      (place === 'all' || i.location === place) &&
      (kind === 'all' || (kind === 'low' ? isLow(i) : i.kind === kind)),
  );
  const places = [...new Set(list.map((i) => i.location).filter(Boolean))];
  return (
    <DataTable
      caption="ของทั้งหมด"
      data={shown}
      columns={columns}
      getRowId={(i) => String(i.id)}
      pageSize={30}
      toolbar={
        <DataTableToolbar
          foldFilters
          search={{ label: 'ค้นหาของ', value: search, onChange: setSearch }}
          filters={[
            {
              id: 'place',
              label: 'อยู่ที่',
              value: place,
              onChange: setPlace,
              options: [
                { value: 'all', label: 'ทุกที่' },
                ...places.map((p) => ({ value: p, label: p })),
              ],
            },
            {
              id: 'kind',
              label: 'ชนิด',
              value: kind,
              onChange: setKind,
              options: ITEM_FILTERS,
            },
          ]}
        />
      }
      empty={
        list.length > 0 ? (
          <EmptyState size="sm" variant="no-results" title="ไม่พบของที่ค้นหา" />
        ) : (
          <EmptyState
            size="sm"
            title="ยังไม่มีรายการของ"
            description="เริ่มจากของที่ต้องเช็กทุกครั้งหลังลูกค้าออก เช่น ผ้าเช็ดตัว พัดลม เครื่องครัว"
          />
        )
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
                  หลัง{' '}
                  <TextLink href={`/admin/bookings/${r.bookingId}`}>การจอง {r.bookingId}</TextLink>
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
      <SectionCard title="ยังไม่เสร็จ">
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
      </SectionCard>
      {finished.length > 0 && (
        <SectionCard title="ซ่อมแล้ว">
          <RepairRows
            list={finished}
            end={(r) => (
              <span className="text-end">
                {r.cost > 0 ? baht(r.cost) : 'ไม่เสียเงิน'}
                <Muted>เสร็จ {shortDate(r.doneOn ?? '')}</Muted>
              </span>
            )}
          />
        </SectionCard>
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
      <PageHeader
        className="mb-0"
        title="ทรัพย์สิน"
        action={
          <Button
            iconStart={<PlusIcon size="sm" />}
            onClick={() => setDialog(tab === 'items' ? 'item' : 'repair')}
          >
            {tab === 'items' ? 'เพิ่มของ' : 'เพิ่มงานซ่อม'}
          </Button>
        }
        tabs={
          <SegmentedControl
            aria-label="ดูอะไร"
            value={tab}
            onValueChange={setTab}
            options={[
              { value: 'items', label: items ? `ของทั้งหมด ${items.length}` : 'ของทั้งหมด' },
              { value: 'repairs', label: open ? `งานซ่อม ${open}` : 'งานซ่อม' },
            ]}
          />
        }
      />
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
