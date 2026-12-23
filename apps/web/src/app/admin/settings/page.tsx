'use client';

import { addMonths, type Settings, settingsUpdateSchema, todayInThailand } from '@rkn/shared';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { ErrorText, useToast, Waiting } from '../_components/ui';
import {
  messageOf,
  useActivity,
  useHolidays,
  useRemoveHoliday,
  useSaveSettings,
  useSetHoliday,
  useSettings,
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
const TEXT_KEYS: Key[] = ['bankName', 'bankAccountName', 'bankAccountNumber'];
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
];

function Section({ settings, section }: { settings: Settings; section: (typeof SECTIONS)[0] }) {
  const save = useSaveSettings();
  const toast = useToast();
  // เก็บเฉพาะช่องที่กำลังแก้ ช่องอื่นจึงตามค่าล่าสุดที่คนอื่นแก้
  const [draft, setDraft] = useState<Partial<Record<Key, string>>>({});
  const [error, setError] = useState('');
  const saved = (k: Key) => String(settings[k] ?? '');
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
      return setError(key ? `ค่า "${SETTING_LABEL[key]}" ใช้ไม่ได้` : 'ค่าไม่ถูกต้อง');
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
        <label key={key} className={TEXT_KEYS.includes(key) ? 'field' : 'row'}>
          <span>
            {SETTING_LABEL[key]}
            {hint && <small>{hint}</small>}
            {key === 'campPeakMinimum' && settings.campPeakMinimum <= settings.campPrice && (
              <small className="warn">ตอนนี้ยังไม่มีผล เพราะ 1 คนก็ {baht(settings.campPrice)} แล้ว</small>
            )}
          </span>
          <span className="amount">
            <input
              inputMode={
                TEXT_KEYS.includes(key) && key !== 'bankAccountNumber' ? 'text' : 'numeric'
              }
              autoComplete="off"
              placeholder={EMPTY_OK.includes(key) ? 'รอข้อมูล' : undefined}
              value={draft[key] ?? saved(key)}
              onChange={(e) => {
                const v = TEXT_KEYS.includes(key)
                  ? e.target.value
                  : e.target.value.replace(/\D/g, '');
                setDraft((d) => ({ ...d, [key]: v }));
              }}
            />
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
      <details className="group">
        <summary>
          <h2>ประวัติการแก้ล่าสุด</h2>
        </summary>
        <History />
      </details>
    </main>
  );
}
