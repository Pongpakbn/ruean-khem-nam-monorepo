'use client';

import {
  addMonths,
  type Settings,
  type SitePhoto,
  settingsUpdateSchema,
  todayInThailand,
} from '@rkn/shared';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import {
  ConfirmButton,
  ErrorText,
  Photo,
  PhotoPicker,
  Switch,
  useToast,
  Waiting,
} from '../_components/ui';
import {
  messageOf,
  useActivity,
  useHolidays,
  useLine,
  usePeople,
  usePhotos,
  useRemoveHoliday,
  useSavePhotos,
  useSaveSettings,
  useSetHoliday,
  useSettings,
  useTestLine,
  useUpload,
} from '../_lib/api';
import {
  actorName,
  baht,
  dateTime,
  describeActivity,
  longDate,
  SETTING_LABEL,
  useNow,
} from '../_lib/format';

type Key = keyof Settings;
type Field = { key: Key; unit?: string; hint?: string };
const SITE_KEYS: Key[] = [
  'siteHeadline',
  'siteIntro',
  'sitePhone',
  'siteLine',
  'siteFacebook',
  'siteTiktok',
  'siteMap',
];
const TEXT_KEYS: Key[] = ['bankName', 'bankAccountName', 'bankAccountNumber', ...SITE_KEYS];
const EMPTY_OK: Key[] = ['extraBedPrice', 'extraBedCount', 'campMaxGuests'];

const SECTIONS: { title: string; note?: string; fields: Field[] }[] = [
  {
    title: 'ราคา',
    note: 'ราคาใหม่ใช้กับการจองใหม่ รายการเดิมใช้ราคาเดิม',
    fields: [
      { key: 'cabinPrice', unit: 'บาท' },
      { key: 'campPrice', unit: 'บาท' },
      { key: 'campPeakMinimum', unit: 'บาท', hint: 'คืนศุกร์ เสาร์ และวันหยุดที่ตั้งไว้' },
      { key: 'extraBedPrice', unit: 'บาท' },
      { key: 'extraBedCount', unit: 'เตียง' },
      { key: 'campMaxGuests', unit: 'คน' },
    ],
  },
  {
    title: 'มัดจำและการยกเลิก',
    fields: [
      { key: 'depositPercent', unit: '%' },
      { key: 'depositMinimum', unit: 'บาท' },
      { key: 'holdHours', unit: 'ชั่วโมง' },
      { key: 'holdHoursSoon', unit: 'ชั่วโมง' },
      { key: 'fullRefundDays', unit: 'วัน' },
      { key: 'moveWithinMonths', unit: 'เดือน' },
    ],
  },
  {
    title: 'บัญชีรับโอน',
    note: 'ใช้ในข้อความส่งลูกค้า',
    fields: [{ key: 'bankName' }, { key: 'bankAccountNumber' }, { key: 'bankAccountName' }],
  },
  {
    title: 'ข้อความบนเว็บลูกค้า',
    note: 'เตรียมไว้ได้เลย จะขึ้นจริงเมื่อทำเว็บลูกค้าเสร็จ',
    fields: SITE_KEYS.map((key) => ({ key })),
  },
];

function Section({ settings, section }: { settings: Settings; section: (typeof SECTIONS)[0] }) {
  const save = useSaveSettings();
  const toast = useToast();
  // เก็บเฉพาะช่องที่กำลังแก้ ช่องอื่นจึงตามค่าล่าสุดที่คนอื่นแก้
  const [draft, setDraft] = useState<Partial<Record<Key, string>>>({});
  const [error, setError] = useState('');
  const saved = (k: Key) => String(settings[k] ?? '');
  const up = (k: Key, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const changed = section.fields.filter(
    ({ key }) => draft[key] !== undefined && draft[key].trim() !== saved(key),
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const input: Record<string, unknown> = {};
    for (const { key } of changed) {
      const v = (draft[key] ?? '').trim();
      if (TEXT_KEYS.includes(key)) input[key] = v;
      else if (v !== '') input[key] = Number(v);
      else if (EMPTY_OK.includes(key)) input[key] = null;
      else return setError(`ใส่ค่า "${SETTING_LABEL[key]}" ก่อน`);
    }
    const checked = settingsUpdateSchema.safeParse(input);
    if (!checked.success) {
      const key = checked.error.issues[0]?.path[0] as Key | undefined;
      const link = ['siteLine', 'siteFacebook', 'siteTiktok', 'siteMap'].includes(key ?? '');
      return setError(
        key
          ? `ค่า "${SETTING_LABEL[key]}" ใช้ไม่ได้${link ? ' ลิงก์ต้องขึ้นต้นด้วย https://' : ''}`
          : 'ค่าไม่ถูกต้อง',
      );
    }
    save.mutate(checked.data, {
      onSuccess: () => {
        setDraft({});
        toast('บันทึกแล้ว');
      },
      onError: (err) => setError(messageOf(err)),
    });
  }

  return (
    <form onSubmit={submit} className="group" noValidate>
      <h2>{section.title}</h2>
      {section.note && <p className="muted">{section.note}</p>}
      {section.fields.map(({ key, unit, hint }) => (
        <label key={key} htmlFor={key} className={TEXT_KEYS.includes(key) ? 'field' : 'row'}>
          <span>
            {SETTING_LABEL[key]}
            {hint && <small>{hint}</small>}
            {key === 'campPeakMinimum' && settings.campPeakMinimum <= settings.campPrice && (
              <small className="warn">ตอนนี้ยังไม่มีผล เพราะ 1 คนก็ {baht(settings.campPrice)} แล้ว</small>
            )}
          </span>
          <span className="amount">
            {key === 'siteIntro' ? (
              <textarea
                id={key}
                rows={4}
                maxLength={2000}
                value={draft[key] ?? saved(key)}
                onChange={(e) => up(key, e.target.value)}
              />
            ) : (
              <input
                id={key}
                inputMode={
                  TEXT_KEYS.includes(key) && key !== 'bankAccountNumber' ? 'text' : 'numeric'
                }
                autoComplete="off"
                placeholder={EMPTY_OK.includes(key) ? 'รอข้อมูล' : undefined}
                value={draft[key] ?? saved(key)}
                onChange={(e) =>
                  up(
                    key,
                    TEXT_KEYS.includes(key) ? e.target.value : e.target.value.replace(/\D/g, ''),
                  )
                }
              />
            )}
            {unit}
          </span>
        </label>
      ))}
      <ErrorText>{error}</ErrorText>
      {changed.length > 0 && (
        <button type="submit" className="primary" disabled={save.isPending}>
          บันทึก{section.title}
        </button>
      )}
    </form>
  );
}

function Holidays() {
  const today = todayInThailand(useNow());
  const until = addMonths(today, 12);
  const holidays = useHolidays(today, until);
  const add = useSetHoliday();
  const remove = useRemoveHoliday();
  const toast = useToast();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  return (
    <section className="group">
      <h2>วันหยุดยาว</h2>
      <p className="muted">คืนวันหยุดใช้ราคาขั้นต่ำของลานแบบเดียวกับศุกร์และเสาร์</p>
      {holidays.data ? (
        <ul className="plain">
          {holidays.data.map((h) => (
            <li key={h.date} className="row">
              <span>
                {h.name}
                <small>{longDate(h.date)}</small>
              </span>
              <button
                type="button"
                className="quiet"
                aria-label={`เอา ${h.name} ออก`}
                onClick={() =>
                  remove.mutate(h.date, {
                    onSuccess: () => toast('เอาออกแล้ว'),
                    onError: (e) => toast(messageOf(e)),
                  })
                }
              >
                เอาออก
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Waiting error={holidays.error} retry={() => void holidays.refetch()} />
      )}
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate(
            { date, name },
            {
              onSuccess: () => {
                setDate('');
                setName('');
                toast('เพิ่มวันหยุดแล้ว');
              },
            },
          );
        }}
      >
        <label className="field">
          วันที่
          <input
            type="date"
            min={today}
            max={until}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="field">
          ชื่อวันหยุด
          <input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="submit" disabled={!date || !name.trim() || add.isPending}>
          เพิ่ม
        </button>
      </form>
      <ErrorText>{add.error && messageOf(add.error)}</ErrorText>
    </section>
  );
}

function Line({ settings }: { settings: Settings }) {
  const line = useLine();
  const test = useTestLine();
  const save = useSaveSettings();
  const toast = useToast();
  const set = (o: Partial<Settings>) =>
    save.mutate(o, {
      onSuccess: () => toast('บันทึกแล้ว'),
      onError: (e) => toast(messageOf(e)),
    });
  return (
    <section className="group">
      <h2>แจ้งเตือน LINE</h2>
      {line.data?.ready ? (
        <>
          <p>ต่อ LINE แล้ว</p>
          <div>
            <button
              type="button"
              disabled={test.isPending}
              onClick={() =>
                test.mutate(undefined, {
                  onSuccess: () => toast('ส่งแล้ว เช็กใน LINE'),
                  onError: (e) => toast(messageOf(e)),
                })
              }
            >
              ส่งข้อความทดสอบ
            </button>
          </div>
        </>
      ) : (
        <p className="muted">
          ยังไม่ได้ต่อ ใส่รหัสของ LINE ในไฟล์ .env ตามวิธีใน README ตัวเลือกข้างล่างตั้งไว้ก่อนได้
        </p>
      )}
      <Switch
        label={SETTING_LABEL.notifyMorning}
        hint="ใครเข้า ใครออก เก็บเงินเท่าไร และของใกล้หมด"
        checked={settings.notifyMorning}
        onChange={(notifyMorning) => set({ notifyMorning })}
      />
      <Switch
        label={SETTING_LABEL.notifyHold}
        hint="ก่อนวันกลับมาว่าง 30 นาที"
        checked={settings.notifyHold}
        onChange={(notifyHold) => set({ notifyHold })}
      />
    </section>
  );
}

function Photos() {
  const photos = usePhotos();
  const upload = useUpload();
  const save = useSavePhotos();
  const toast = useToast();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const list = photos.data;
  const failed = (e: unknown) => toast(messageOf(e));
  const put = (next: SitePhoto[], done: string) =>
    save.mutate(next, { onSuccess: () => toast(done), onError: failed });
  const move = (i: number) => {
    if (!list) return;
    const next = [...list];
    next.splice(i - 1, 2, ...next.slice(i - 1, i + 1).reverse());
    put(next, 'เลื่อนรูปแล้ว');
  };
  return (
    <section className="group">
      <h2>รูปบนเว็บลูกค้า</h2>
      <p className="muted">รูปแรกเป็นรูปหลัก</p>
      {!list ? (
        <Waiting error={photos.error} retry={() => void photos.refetch()} />
      ) : (
        <ul className="list site-photos">
          {list.map((p, i) => (
            <li key={p.id}>
              <Photo id={p.id} alt={p.caption || `รูปที่ ${i + 1}`} />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  put(
                    list.map((x) =>
                      x.id === p.id ? { ...x, caption: draft[p.id] ?? x.caption } : x,
                    ),
                    'บันทึกคำบรรยายแล้ว',
                  );
                }}
              >
                <label className="field">
                  <span className="sr">คำบรรยายรูปที่ {i + 1}</span>
                  <input
                    value={draft[p.id] ?? p.caption}
                    maxLength={200}
                    placeholder="คำบรรยาย"
                    onChange={(e) => setDraft((d) => ({ ...d, [p.id]: e.target.value }))}
                  />
                </label>
                <div className="actions">
                  {(draft[p.id] ?? p.caption) !== p.caption && (
                    <button type="submit" className="primary" disabled={save.isPending}>
                      บันทึก
                    </button>
                  )}
                  {i > 0 && (
                    <button
                      type="button"
                      className="quiet"
                      aria-label={`เลื่อนรูปที่ ${i + 1} ขึ้น`}
                      disabled={save.isPending}
                      onClick={() => move(i)}
                    >
                      เลื่อนขึ้น
                    </button>
                  )}
                  <ConfirmButton
                    label={`เอารูปที่ ${i + 1} ออก`}
                    confirm="ยืนยัน"
                    disabled={save.isPending}
                    onConfirm={() =>
                      put(
                        list.filter((x) => x.id !== p.id),
                        'เอารูปออกแล้ว',
                      )
                    }
                  >
                    เอาออก
                  </ConfirmButton>
                </div>
              </form>
            </li>
          ))}
        </ul>
      )}
      {list && list.length < 40 && (
        <div>
          <PhotoPicker
            busy={upload.isPending || save.isPending}
            onPick={(file) =>
              upload.mutate(
                { kind: 'site', file },
                {
                  onSuccess: ({ id }) => put([...list, { id, caption: '' }], 'เพิ่มรูปแล้ว'),
                  onError: failed,
                },
              )
            }
          >
            เพิ่มรูป
          </PhotoPicker>
        </div>
      )}
    </section>
  );
}

function People() {
  const people = usePeople();
  return (
    <section className="group">
      <h2>คนที่เคยเข้ามาแก้ข้อมูล</h2>
      {people.data ? (
        <ul>
          {people.data.map((p) => (
            <li key={p.actor} className="row">
              <span>{p.actor}</span>
              <small>ล่าสุด {dateTime(p.lastAt)}</small>
            </li>
          ))}
          {people.data.length === 0 && <li className="muted">ยังไม่มี</li>}
        </ul>
      ) : (
        <Waiting error={people.error} retry={() => void people.refetch()} />
      )}
      <p className="muted">เพิ่มหรือเอาคนออกทำที่ Cloudflare Access เมื่อขึ้นใช้จริง</p>
    </section>
  );
}

function History() {
  const activity = useActivity();
  if (!activity.data)
    return <Waiting error={activity.error} retry={() => void activity.refetch()} />;
  return (
    <ol className="activity">
      {activity.data.map((a) => {
        const { title, detail } = describeActivity(a);
        return (
          <li key={a.id}>
            <b>{title}</b>
            {a.bookingId && <Link href={`/admin/bookings/${a.bookingId}`}>{a.bookingId}</Link>}
            {detail && <span>{detail}</span>}
            <small>
              {dateTime(a.at)} {actorName(a.actor)}
            </small>
          </li>
        );
      })}
    </ol>
  );
}

export default function SettingsPage() {
  const settings = useSettings();
  const data = settings.data;
  return (
    <main className="narrow settings">
      <h1>ตั้งค่า</h1>
      {data ? (
        SECTIONS.map((s) => <Section key={s.title} settings={data} section={s} />)
      ) : (
        <Waiting error={settings.error} retry={() => void settings.refetch()} />
      )}
      <Holidays />
      {data && <Line settings={data} />}
      <Photos />
      <People />
      <details className="group">
        <summary>
          <h2>ประวัติการแก้ล่าสุด</h2>
        </summary>
        <History />
      </details>
    </main>
  );
}
