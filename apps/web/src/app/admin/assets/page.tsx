'use client';

import {
  CONDITION_LABEL,
  type Condition,
  type Item,
  isLow,
  itemSchema,
  type Repair,
} from '@rkn/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import {
  AmountField,
  Choices,
  ConfirmButton,
  ErrorText,
  Photo,
  PhotoPicker,
  Sheet,
  Switch,
  useToast,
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

function ItemSheet({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const [d, setD] = useState({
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
  const [error, setError] = useState('');
  const save = useSaveItem();
  const remove = useRemoveItem();
  const upload = useUpload();
  const toast = useToast();
  const up = (o: Partial<typeof d>) => {
    setError('');
    setD((p) => ({ ...p, ...o }));
  };
  const failed = (e: unknown) => setError(messageOf(e));
  const supply = d.kind === 'supply';

  function submit(e: FormEvent) {
    e.preventDefault();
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
          toast('บันทึกแล้ว');
          onClose();
        },
        onError: failed,
      },
    );
  }
  return (
    <Sheet title={item ? 'แก้ข้อมูลของ' : 'เพิ่มของ'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <label className="field">
          ชื่อของ
          <input
            value={d.name}
            maxLength={100}
            placeholder="เช่น พัดลม ผ้าเช็ดตัว สบู่"
            onChange={(e) => up({ name: e.target.value })}
          />
        </label>
        <Choices
          label="ชนิด"
          value={d.kind}
          onChange={(kind) => up({ kind })}
          options={[
            ['asset', 'ของใช้ประจำ'],
            ['supply', 'ใช้แล้วหมดไป'],
          ]}
        />
        <div className="pair">
          <AmountField
            label="จำนวนที่มี"
            value={d.quantity}
            onChange={(quantity) => up({ quantity })}
          />
          {supply && (
            <AmountField label="เตือนเมื่อเหลือ" value={d.lowAt} onChange={(lowAt) => up({ lowAt })} />
          )}
        </div>
        <label className="field">
          อยู่ตรงไหน
          <input
            value={d.location}
            maxLength={100}
            onChange={(e) => up({ location: e.target.value })}
          />
        </label>
        <div className="chips">
          {PLACES.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={d.location === p}
              onClick={() => up({ location: p })}
            >
              {p}
            </button>
          ))}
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
              onChange={(inCheck) => up({ inCheck })}
            />
          </>
        )}
        <label className="field">
          โน้ต (ไม่ใส่ก็ได้)
          <input value={d.note} maxLength={500} onChange={(e) => up({ note: e.target.value })} />
        </label>
        <div className="actions">
          {d.fileId && <Photo id={d.fileId} alt={d.name || 'รูปของ'} />}
          <PhotoPicker
            busy={upload.isPending}
            onPick={(file) =>
              upload.mutate(
                { kind: 'item', file },
                { onSuccess: ({ id }) => up({ fileId: id }), onError: failed },
              )
            }
          >
            {d.fileId ? 'เปลี่ยนรูป' : 'ใส่รูป'}
          </PhotoPicker>
        </div>
        <ErrorText>{error}</ErrorText>
        <button type="submit" className="primary" disabled={save.isPending || upload.isPending}>
          บันทึก
        </button>
        {item && (
          <ConfirmButton
            confirm="ยืนยันเอาออก"
            disabled={remove.isPending}
            onConfirm={() =>
              remove.mutate(item.id, {
                onSuccess: () => {
                  toast('เอาออกจากรายการแล้ว');
                  onClose();
                },
                onError: failed,
              })
            }
          >
            เอาออกจากรายการ
          </ConfirmButton>
        )}
      </form>
    </Sheet>
  );
}

function Items({ onEdit }: { onEdit: (i: Item) => void }) {
  const items = useItems();
  const repairs = useRepairs().data;
  const adjust = useAdjustItem();
  const toast = useToast();
  const list = items.data;
  if (!list) return <Waiting error={items.error} retry={() => void items.refetch()} />;
  if (list.length === 0)
    return (
      <p className="muted pad">
        ยังไม่มีรายการของ เริ่มจากของที่ต้องเช็กทุกครั้งหลังลูกค้าออก เช่น ผ้าเช็ดตัว พัดลม เครื่องครัว
      </p>
    );
  const places = [...new Set(list.map((i) => i.location))];
  const change = (id: number, by: number) =>
    adjust.mutate({ id, by }, { onError: (e) => toast(messageOf(e)) });
  return (
    <div className="places">
      {places.map((place) => (
        <section key={place}>
          <h2>{place || 'ยังไม่ได้ระบุที่'}</h2>
          <ul className="list items">
            {list
              .filter((i) => i.location === place)
              .map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => onEdit(i)}>
                    {i.fileId && <img src={fileUrl(i.fileId)} alt="" loading="lazy" />}
                    <span>
                      <b>{i.name}</b>
                      {isLow(i) && <span className="tag low">ใกล้หมด</span>}
                      <small>
                        {i.kind === 'supply'
                          ? i.lowAt === null
                            ? 'ใช้แล้วหมดไป'
                            : `เตือนเมื่อเหลือ ${i.lowAt}`
                          : `${CONDITION_LABEL[i.condition]}${i.inCheck ? '' : ' ไม่อยู่ในรายการเช็ก'}`}
                      </small>
                      {repairs?.some((r) => r.itemId === i.id && !r.doneOn) && (
                        <small>มีงานซ่อมค้าง</small>
                      )}
                      {i.note && <small>{i.note}</small>}
                    </span>
                  </button>
                  {i.kind === 'supply' ? (
                    <span className="count">
                      <button
                        type="button"
                        aria-label={`ใช้${i.name}ไป 1`}
                        disabled={i.quantity === 0 || adjust.isPending}
                        onClick={() => change(i.id, -1)}
                      >
                        −
                      </button>
                      <output>{i.quantity}</output>
                      <button
                        type="button"
                        aria-label={`เติม${i.name} 1`}
                        disabled={adjust.isPending}
                        onClick={() => change(i.id, 1)}
                      >
                        +
                      </button>
                    </span>
                  ) : (
                    <b className="quantity">{i.quantity}</b>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function RepairSheet({ onClose }: { onClose: () => void }) {
  const items = useItems();
  const add = useAddRepair();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [itemId, setItemId] = useState('');
  return (
    <Sheet title="เพิ่มงานซ่อม" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate(
            { title, note, itemId: itemId ? Number(itemId) : null },
            {
              onSuccess: () => {
                toast('เพิ่มงานซ่อมแล้ว');
                onClose();
              },
            },
          );
        }}
      >
        <label className="field">
          ซ่อมอะไร
          <input
            value={title}
            maxLength={150}
            placeholder="เช่น ก๊อกน้ำรั่ว"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        {!!items.data?.length && (
          <label className="field">
            ของในรายการ (ไม่เลือกก็ได้)
            <select value={itemId} onChange={(e) => setItemId(e.target.value)}>
              <option value="">ไม่เกี่ยวกับของในรายการ</option>
              {items.data.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          โน้ต (ไม่ใส่ก็ได้)
          <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </label>
        <ErrorText>{add.error?.message}</ErrorText>
        <button type="submit" className="primary" disabled={!title.trim() || add.isPending}>
          บันทึก
        </button>
      </form>
    </Sheet>
  );
}

function FinishSheet({ repair, onClose }: { repair: Repair; onClose: () => void }) {
  const [cost, setCost] = useState('');
  const finish = useFinishRepair();
  const toast = useToast();
  return (
    <Sheet title="ซ่อมเสร็จแล้ว" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          finish.mutate(
            { id: repair.id, cost: Number(cost) || null },
            {
              onSuccess: () => {
                toast(Number(cost) ? 'ปิดงานซ่อม และลงเป็นรายจ่ายแล้ว' : 'ปิดงานซ่อมแล้ว');
                onClose();
              },
            },
          );
        }}
      >
        <p>{repair.title}</p>
        <AmountField label="ค่าซ่อม (บาท) ไม่เสียเงินเว้นว่างไว้" value={cost} onChange={setCost} />
        <p className="muted">ค่าซ่อมลงเป็นรายจ่ายของวันนี้ให้เอง</p>
        <ErrorText>{finish.error?.message}</ErrorText>
        <button type="submit" className="primary" disabled={finish.isPending}>
          บันทึกว่าซ่อมเสร็จ
        </button>
      </form>
    </Sheet>
  );
}

function Repairs() {
  const repairs = useRepairs();
  const remove = useRemoveRepair();
  const toast = useToast();
  const [finishing, setFinishing] = useState<Repair | null>(null);
  const list = repairs.data;
  if (!list) return <Waiting error={repairs.error} retry={() => void repairs.refetch()} />;
  const open = list.filter((r) => !r.doneOn);
  const done = list.filter((r) => r.doneOn);
  const about = (r: Repair) => (
    <span>
      <b>{r.title}</b>
      {r.note && <small>{r.note}</small>}
      <small>
        แจ้ง {shortDate(r.reportedOn)}
        {r.bookingId && (
          <>
            {' '}
            หลัง <Link href={`/admin/bookings/${r.bookingId}`}>การจอง {r.bookingId}</Link>
          </>
        )}
      </small>
    </span>
  );
  return (
    <>
      <section>
        <h2>ยังไม่เสร็จ</h2>
        {open.length === 0 && <p className="muted">ไม่มีงานซ่อมค้าง</p>}
        <ul className="list">
          {open.map((r) => (
            <li key={r.id} className="row repair">
              {about(r)}
              <span className="end">
                <ConfirmButton
                  label={`ลบงานซ่อม ${r.title}`}
                  confirm="ยืนยันลบ"
                  disabled={remove.isPending}
                  onConfirm={() => remove.mutate(r.id, { onError: (e) => toast(messageOf(e)) })}
                >
                  ลบ
                </ConfirmButton>
                <button type="button" onClick={() => setFinishing(r)}>
                  ซ่อมเสร็จแล้ว
                </button>
              </span>
            </li>
          ))}
        </ul>
      </section>
      {done.length > 0 && (
        <section>
          <h2>ซ่อมแล้ว</h2>
          <ul className="list">
            {done.map((r) => (
              <li key={r.id} className="row repair">
                {about(r)}
                <span className="nowrap">
                  {r.cost > 0 ? baht(r.cost) : 'ไม่เสียเงิน'}
                  <small>เสร็จ {shortDate(r.doneOn ?? '')}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {finishing && <FinishSheet repair={finishing} onClose={() => setFinishing(null)} />}
    </>
  );
}

export default function AssetsPage() {
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<'items' | 'repairs'>(
    searchParams.get('tab') === 'repairs' ? 'repairs' : 'items',
  );
  const [sheet, setSheet] = useState<Item | 'item' | 'repair' | null>(null);
  const items = useItems().data;
  const open = useRepairs().data?.filter((r) => !r.doneOn).length;
  return (
    <main className="wide">
      <div className="title">
        <h1>ทรัพย์สิน</h1>
        <button
          type="button"
          className="primary"
          onClick={() => setSheet(tab === 'items' ? 'item' : 'repair')}
        >
          {tab === 'items' ? 'เพิ่มของ' : 'เพิ่มงานซ่อม'}
        </button>
      </div>
      <Choices
        label="ดูอะไร"
        value={tab}
        onChange={setTab}
        options={[
          ['items', items?.length ? `ของทั้งหมด ${items.length}` : 'ของทั้งหมด'],
          ['repairs', open ? `งานซ่อม ${open}` : 'งานซ่อม'],
        ]}
      />
      {tab === 'items' ? <Items onEdit={setSheet} /> : <Repairs />}
      {sheet === 'repair' ? (
        <RepairSheet onClose={() => setSheet(null)} />
      ) : (
        sheet && <ItemSheet item={sheet === 'item' ? null : sheet} onClose={() => setSheet(null)} />
      )}
    </main>
  );
}
