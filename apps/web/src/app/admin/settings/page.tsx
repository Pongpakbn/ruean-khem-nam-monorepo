'use client';

import {
  Alert,
  Button,
  DatePicker,
  Field,
  Input,
  PageHeader,
  SectionCard,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from '@pongpakbn/ui';
import {
  addMonths,
  type Settings,
  type SitePhoto,
  settingsUpdateSchema,
  todayInThailand,
} from '@rkn/shared';
import { useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { History } from '../_components/History';
import {
  Column,
  ConfirmButton,
  done,
  failed,
  Muted,
  Page,
  Photo,
  PhotoField,
  Problem,
  ruled,
  Split,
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
import { baht, dateTime, longDate, SETTING_LABEL, useNow } from '../_lib/format';

type Key = keyof Settings;
type Item = { key: Key; unit?: string; hint?: string };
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

interface Group {
  title: string;
  note?: string;
  fields: Item[];
}
const SECTIONS = {
  rates: {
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
  deposit: {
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
  bank: {
    title: 'บัญชีรับโอน',
    note: 'ใช้ในข้อความส่งลูกค้า',
    fields: [{ key: 'bankName' }, { key: 'bankAccountNumber' }, { key: 'bankAccountName' }],
  },
  site: {
    title: 'ข้อความบนเว็บลูกค้า',
    note: 'เตรียมไว้ได้เลย จะขึ้นจริงเมื่อทำเว็บลูกค้าเสร็จ',
    fields: SITE_KEYS.map((key) => ({ key })),
  },
} satisfies Record<string, Group>;

function Section({ settings, section }: { settings: Settings; section: Group }) {
  const save = useSaveSettings();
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
        done('บันทึกแล้ว');
      },
      onError: (err) => setError(messageOf(err)),
    });
  }

  return (
    <SectionCard title={section.title} description={section.note}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-stack-md">
        <div className="grid items-start gap-inline-lg sm:grid-cols-2">
          {section.fields.map(({ key, unit, hint }) => {
            const text = TEXT_KEYS.includes(key);
            const value = draft[key] ?? saved(key);
            const idle =
              key === 'campPeakMinimum' && settings.campPeakMinimum <= settings.campPrice
                ? ` ตอนนี้ยังไม่มีผล เพราะ 1 คนก็ ${baht(settings.campPrice)} แล้ว`
                : '';
            return (
              <Field
                key={key}
                id={key}
                label={SETTING_LABEL[key]}
                hint={hint && `${hint}${idle}`}
                className={key === 'siteIntro' ? 'sm:col-span-2' : undefined}
              >
                {key === 'siteIntro' ? (
                  <Textarea
                    rows={4}
                    maxLength={2000}
                    value={value}
                    onChange={(e) => up(key, e.target.value)}
                  />
                ) : (
                  <Input
                    inputMode={text && key !== 'bankAccountNumber' ? 'text' : 'numeric'}
                    autoComplete="off"
                    placeholder={EMPTY_OK.includes(key) ? 'รอข้อมูล' : undefined}
                    suffix={unit}
                    value={value}
                    onChange={(e) =>
                      up(key, text ? e.target.value : e.target.value.replace(/\D/g, ''))
                    }
                  />
                )}
              </Field>
            );
          })}
        </div>
        <Problem>{error}</Problem>
        {changed.length > 0 && (
          <Button type="submit" loading={save.isPending} className="self-start">
            บันทึก{section.title}
          </Button>
        )}
      </form>
    </SectionCard>
  );
}

const row = 'flex items-center justify-between gap-inline-md py-inset-sm first:pt-0 last:pb-0';

function Holidays() {
  const today = todayInThailand(useNow());
  const until = addMonths(today, 12);
  const holidays = useHolidays(today, until);
  const add = useSetHoliday();
  const remove = useRemoveHoliday();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  return (
    <SectionCard title="วันหยุดยาว" description="คืนวันหยุดใช้ราคาขั้นต่ำของลานแบบเดียวกับศุกร์และเสาร์">
      <form
        noValidate
        className="grid items-end gap-inline-md sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate(
            { date, name },
            {
              onSuccess: () => {
                setDate('');
                setName('');
                done('เพิ่มวันหยุดแล้ว');
              },
            },
          );
        }}
      >
        <Field label="วันที่">
          <DatePicker
            min={today}
            max={until}
            value={date || null}
            onValueChange={(v) => setDate(v ?? '')}
          />
        </Field>
        <Field label="ชื่อวันหยุด">
          <Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Button
          type="submit"
          variant="secondary"
          disabled={!date || !name.trim()}
          loading={add.isPending}
        >
          เพิ่ม
        </Button>
      </form>
      <Problem>{add.error && messageOf(add.error)}</Problem>
      {holidays.data ? (
        <ul className={ruled}>
          {holidays.data.map((h) => (
            <li key={h.date} className={row}>
              <span>
                {h.name}
                <Muted>{longDate(h.date)}</Muted>
              </span>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`เอา ${h.name} ออก`}
                onClick={() =>
                  remove.mutate(h.date, { onSuccess: () => done('เอาออกแล้ว'), onError: failed })
                }
              >
                เอาออก
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <Waiting error={holidays.error} retry={() => void holidays.refetch()} />
      )}
    </SectionCard>
  );
}

function Line({ settings }: { settings: Settings }) {
  const line = useLine();
  const test = useTestLine();
  const save = useSaveSettings();
  const set = (o: Partial<Settings>) =>
    save.mutate(o, {
      onSuccess: () => done('บันทึกแล้ว'),
      onError: failed,
    });
  return (
    <SectionCard
      title="แจ้งเตือน LINE"
      action={
        line.data?.ready && (
          <Button
            variant="secondary"
            size="sm"
            loading={test.isPending}
            onClick={() =>
              test.mutate(undefined, {
                onSuccess: () => done('ส่งแล้ว เช็กใน LINE'),
                onError: failed,
              })
            }
          >
            ส่งข้อความทดสอบ
          </Button>
        )
      }
    >
      {line.data && (
        <Alert
          variant="outline"
          tone={line.data.ready ? 'success' : 'info'}
          title={line.data.ready ? 'ต่อ LINE แล้ว' : 'ยังไม่ได้ต่อ LINE'}
        >
          {!line.data.ready && 'ใส่รหัสของ LINE ในไฟล์ .env ตามวิธีใน README ตัวเลือกข้างล่างตั้งไว้ก่อนได้'}
        </Alert>
      )}
      <Switch
        label={SETTING_LABEL.notifyMorning}
        description="ใครเข้า ใครออก เก็บเงินเท่าไร และของใกล้หมด"
        checked={settings.notifyMorning}
        onCheckedChange={(notifyMorning) => set({ notifyMorning })}
      />
      <Switch
        label={SETTING_LABEL.notifyHold}
        description="ก่อนวันกลับมาว่าง 30 นาที"
        checked={settings.notifyHold}
        onCheckedChange={(notifyHold) => set({ notifyHold })}
      />
    </SectionCard>
  );
}

function Photos() {
  const photos = usePhotos();
  const upload = useUpload();
  const save = useSavePhotos();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const list = photos.data;
  const put = (next: SitePhoto[], text: string) =>
    save.mutate(next, { onSuccess: () => done(text), onError: failed });
  const move = (i: number) => {
    if (!list) return;
    const next = [...list];
    next.splice(i - 1, 2, ...next.slice(i - 1, i + 1).reverse());
    put(next, 'เลื่อนรูปแล้ว');
  };
  return (
    <SectionCard title="รูปบนเว็บลูกค้า" description="รูปแรกเป็นรูปหลัก">
      {!list ? (
        <Waiting error={photos.error} retry={() => void photos.refetch()} />
      ) : (
        list.length > 0 && (
          <ul className="grid gap-inline-lg sm:grid-cols-2">
            {list.map((p, i) => (
              <li key={p.id}>
                <form
                  className="flex flex-col gap-stack-sm"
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
                  <Photo id={p.id} alt={p.caption || `รูปที่ ${i + 1}`} />
                  <Field label={`คำบรรยายรูปที่ ${i + 1}`}>
                    <Input
                      value={draft[p.id] ?? p.caption}
                      maxLength={200}
                      onChange={(e) => setDraft((d) => ({ ...d, [p.id]: e.target.value }))}
                    />
                  </Field>
                  <div className="flex flex-wrap items-center gap-inline-xs">
                    {(draft[p.id] ?? p.caption) !== p.caption && (
                      <Button type="submit" size="sm" disabled={save.isPending}>
                        บันทึก
                      </Button>
                    )}
                    {i > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`เลื่อนรูปที่ ${i + 1} ขึ้น`}
                        disabled={save.isPending}
                        onClick={() => move(i)}
                      >
                        เลื่อนขึ้น
                      </Button>
                    )}
                    <ConfirmButton
                      aria-label={`เอารูปที่ ${i + 1} ออก`}
                      title={`เอารูปที่ ${i + 1} ออก`}
                      description="รูปนี้จะไม่ขึ้นบนเว็บลูกค้า ถ้าจะใช้อีกต้องใส่ใหม่"
                      confirm="เอาออก"
                      disabled={save.isPending}
                      onConfirm={() => save.mutateAsync(list.filter((x) => x.id !== p.id))}
                    >
                      เอาออก
                    </ConfirmButton>
                  </div>
                </form>
              </li>
            ))}
          </ul>
        )
      )}
      {list && list.length < 40 && (
        <PhotoField
          label="เพิ่มรูป"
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
        />
      )}
    </SectionCard>
  );
}

function People() {
  const people = usePeople();
  return (
    <SectionCard
      title="คนที่เคยเข้ามาแก้ข้อมูล"
      description="เพิ่มหรือเอาคนออกทำที่ Cloudflare Access เมื่อขึ้นใช้จริง"
    >
      {!people.data ? (
        <Waiting error={people.error} retry={() => void people.refetch()} />
      ) : people.data.length === 0 ? (
        <Muted>ยังไม่มี</Muted>
      ) : (
        <ul className={ruled}>
          {people.data.map((p) => (
            <li key={p.actor} className={row}>
              <span className="min-w-0 break-words">{p.actor}</span>
              <Muted>ล่าสุด {dateTime(p.lastAt)}</Muted>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function RecentHistory() {
  const activity = useActivity();
  return (
    <SectionCard title="ประวัติการแก้ล่าสุด">
      {activity.data ? (
        <History activity={activity.data} limit={10} withBooking />
      ) : (
        <Waiting error={activity.error} retry={() => void activity.refetch()} />
      )}
    </SectionCard>
  );
}

const TABS = [
  ['rates', 'ราคาและมัดจำ'],
  ['bank', 'รับโอนและแจ้งเตือน'],
  ['holidays', 'วันหยุด'],
  ['site', 'เว็บลูกค้า'],
  ['log', 'คนและประวัติ'],
] as const;

export default function SettingsPage() {
  const asked = useSearchParams().get('tab');
  const settings = useSettings();
  const data = settings.data;
  return (
    <Page>
      <PageHeader className="mb-0" title="ตั้งค่า" />
      {!data ? (
        <Waiting error={settings.error} retry={() => void settings.refetch()} />
      ) : (
        <Tabs defaultValue={TABS.some(([k]) => k === asked) && asked ? asked : 'rates'}>
          <TabsList aria-label="หมวดตั้งค่า">
            {TABS.map(([value, label]) => (
              <TabsTrigger key={value} value={value}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="rates">
            <Column>
              <Section settings={data} section={SECTIONS.rates} />
              <Section settings={data} section={SECTIONS.deposit} />
            </Column>
          </TabsContent>
          <TabsContent value="bank">
            <Split>
              <Section settings={data} section={SECTIONS.bank} />
              <Line settings={data} />
            </Split>
          </TabsContent>
          <TabsContent value="holidays">
            <Holidays />
          </TabsContent>
          <TabsContent value="site">
            <Split>
              <Section settings={data} section={SECTIONS.site} />
              <Photos />
            </Split>
          </TabsContent>
          <TabsContent value="log">
            <Split>
              <RecentHistory />
              <People />
            </Split>
          </TabsContent>
        </Tabs>
      )}
    </Page>
  );
}
