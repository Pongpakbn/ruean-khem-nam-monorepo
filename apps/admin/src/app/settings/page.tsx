'use client';

import {
  AlertTriangleIcon,
  CalendarIcon,
  CheckCircleIcon,
  EyeIcon,
  GlobeIcon,
  ImageIcon,
  SendIcon,
  SettingsIcon,
} from '@pongpakbn/icons';
import {
  Alert,
  Button,
  cn,
  DatePicker,
  Field,
  Input,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from '@pongpakbn/ui';
import {
  addMonths,
  missingForWeb,
  type Settings,
  type SitePhoto,
  settingsUpdateSchema,
  todayInThailand,
} from '@rkn/shared';
import { useSearchParams } from 'next/navigation';
import { type FormEvent, type ReactNode, useState } from 'react';
import { Header } from '../_components/Header';
import {
  CARD,
  Column,
  ConfirmButton,
  done,
  failed,
  Muted,
  Page,
  Panel,
  Photo,
  PhotoField,
  Problem,
  ruled,
  TextLink,
  Waiting,
} from '../_components/ui';
import {
  messageOf,
  useBotCheck,
  useHolidays,
  useLine,
  usePhotos,
  useRemoveHoliday,
  useSavePhotos,
  useSaveSettings,
  useSetHoliday,
  useSettings,
  useTestLine,
  useUpload,
} from '../_lib/api';
import { baht, longDate, SETTING_LABEL, useNow } from '../_lib/format';
import { useWide } from '../_lib/useWide';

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
const TEXT_KEYS: Key[] = [
  'bankName',
  'bankAccountName',
  'bankAccountNumber',
  'promptPayId',
  ...SITE_KEYS,
];
const NUMBER_TEXT: Key[] = ['bankAccountNumber', 'promptPayId'];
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
      {
        key: 'extraBedPrice',
        unit: 'บาท',
        hint: 'การจองที่ยังรอราคาเตียงเสริมจะคิดราคานี้ให้เอง มัดจำเท่าเดิม',
      },
      { key: 'extraBedCount', unit: 'เตียง' },
      { key: 'campMaxGuests', unit: 'คน' },
    ],
  },
  deposit: {
    title: 'มัดจำและการยกเลิก',
    fields: [
      {
        key: 'depositAmount',
        unit: 'บาท',
        hint: 'เก็บเท่ากันทุกการจองใหม่ ถ้ายอดรวมน้อยกว่านี้เก็บเท่ายอดรวม',
      },
      { key: 'holdHours', unit: 'ชั่วโมง' },
      { key: 'holdHoursSoon', unit: 'ชั่วโมง' },
      { key: 'fullRefundDays', unit: 'วัน' },
      { key: 'moveWithinMonths', unit: 'เดือน' },
    ],
  },
  bank: {
    title: 'บัญชีรับโอน',
    note: 'ใช้ในข้อความส่งลูกค้าและหน้าโอนมัดจำบนเว็บ',
    fields: [
      { key: 'bankName' },
      { key: 'bankAccountNumber' },
      { key: 'bankAccountName' },
      {
        key: 'promptPayId',
        hint: 'หน้าโอนจะมี QR พร้อมยอดมัดจำ เลขนี้อ่านได้จาก QR จึงควรใช้เบอร์มือถือ ไม่ใช้เลขบัตรประชาชน เว้นว่างได้',
      },
    ],
  },
  webLimit: {
    title: 'เพดานการจองบนเว็บ',
    note: 'นับรายการที่รอโอนหรือรอตรวจสลิป เต็มแล้วเว็บหยุดรับจองจนกว่าจะตรวจ กันคนจองเล่นจนวันเต็ม',
    fields: [{ key: 'webOpenMax', unit: 'รายการ' }],
  },
  site: {
    title: 'ข้อความบนเว็บลูกค้า',
    note: 'บันทึกแล้วขึ้นหน้าแรกทันที',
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
          ? key === 'promptPayId'
            ? 'พร้อมเพย์ใส่เบอร์มือถือ 10 หลักหรือเลข 13 หลัก'
            : `ค่า "${SETTING_LABEL[key]}" ใช้ไม่ได้${link ? ' ลิงก์ต้องขึ้นต้นด้วย https://' : ''}`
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
    <Panel icon={<SettingsIcon />} title={section.title} hint={section.note}>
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
                    inputMode={text && !NUMBER_TEXT.includes(key) ? 'text' : 'numeric'}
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
    </Panel>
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
    <Panel
      icon={<CalendarIcon />}
      title="วันหยุดยาว"
      hint="คืนวันหยุดใช้ราคาขั้นต่ำของลานแบบเดียวกับศุกร์และเสาร์"
    >
      <form
        noValidate
        className="grid items-end gap-inline-md sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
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
    </Panel>
  );
}

/** ข้อมูลที่ต้องครบก่อนเปิดรับจอง และอยู่หมวดไหน */
const REQUIRED: [keyof Settings, string][] = [
  ['bankName', 'bank'],
  ['bankAccountName', 'bank'],
  ['bankAccountNumber', 'bank'],
  ['campMaxGuests', 'rates'],
];

function Readiness({ missing }: { missing: (keyof Settings)[] }) {
  return (
    <ul aria-label="ความพร้อมก่อนเปิดรับจอง" className={ruled}>
      {REQUIRED.map(([key, tab]) => (
        <li key={key} className={row}>
          <span className="flex items-center gap-inline-sm">
            {missing.includes(key) ? (
              <AlertTriangleIcon size="sm" className="shrink-0 text-feedback-warning-icon" />
            ) : (
              <CheckCircleIcon size="sm" className="shrink-0 text-feedback-success-icon" />
            )}
            {SETTING_LABEL[key]}
          </span>
          {missing.includes(key) ? (
            <TextLink href={`/settings?tab=${tab}`}>ไปใส่ตอนนี้</TextLink>
          ) : (
            <Muted>ใส่แล้ว</Muted>
          )}
        </li>
      ))}
    </ul>
  );
}

/** เลขบัญชีผิดหนึ่งตัวเงินไปผิดคน จึงให้เห็นแบบที่ลูกค้าจะเห็น */
function BankPreview({ settings: s }: { settings: Settings }) {
  return (
    <Panel icon={<EyeIcon />} title="ลูกค้าจะเห็นแบบนี้">
      {s.bankAccountNumber ? (
        <div className="flex flex-col gap-stack-xs rounded-control-md border border-border-default bg-background-subtle p-inset-md">
          <span className="text-body-sm text-text-secondary">
            โอนมัดจำ {baht(s.depositAmount)} เข้าบัญชี {s.bankName}
          </span>
          <b className="text-heading-sm tabular-nums">{s.bankAccountNumber}</b>
          <span className="text-body-sm">{s.bankAccountName}</span>
        </div>
      ) : (
        <Muted>ยังไม่ได้ใส่เลขบัญชี</Muted>
      )}
    </Panel>
  );
}

/** เปิดไม่ได้จนกว่าข้อมูลที่ลูกค้าต้องใช้จะครบ API ตรวจซ้ำอีกชั้น */
function WebBooking({ settings }: { settings: Settings }) {
  const save = useSaveSettings();
  const missing = missingForWeb(settings);
  const botCheck = useBotCheck();
  const bot = botCheck.data?.state;
  const { webBooking } = settings;
  // ยังไม่รู้ผลก็ยังไม่ให้เปิด ส่วนปิดทำได้เสมอ
  const ready = missing.length === 0 && (bot === 'on' || bot === 'dev');
  return (
    <Panel icon={<GlobeIcon />} title="จองบนเว็บ">
      <Switch
        label={SETTING_LABEL.webBooking}
        description="ลูกค้าเลือกวัน โอนมัดจำ และแนบสลิปเอง ปิดแล้วเว็บเป็นแบบโทรจอง คนที่จองไว้แล้วยังแนบสลิปได้"
        checked={webBooking}
        disabled={save.isPending || (!webBooking && !ready)}
        onCheckedChange={(on) =>
          save.mutate(
            { webBooking: on },
            {
              onSuccess: () => done(on ? 'เปิดรับจองบนเว็บแล้ว' : 'ปิดรับจองบนเว็บแล้ว'),
              onError: failed,
            },
          )
        }
      />
      <Readiness missing={missing} />
      {botCheck.error && <Waiting error={botCheck.error} retry={() => void botCheck.refetch()} />}
      {bot === 'missing' && (
        <Alert
          tone={webBooking ? 'danger' : 'warning'}
          title={
            webBooking ? 'เว็บหยุดรับจองอยู่ เพราะไม่พบกุญแจของตัวกันบอต' : 'ยังเปิดไม่ได้ ยังไม่ได้ตั้งค่าตัวกันบอต'
          }
        >
          ไม่มีตัวกันบอต โปรแกรมอัตโนมัติจะจองจนวันเต็มได้ ใส่ TURNSTILE_SITE_KEY และ TURNSTILE_SECRET_KEY
          ของจริงในไฟล์ .env แล้วเปิดระบบใหม่ วิธีทำอยู่ใน README
        </Alert>
      )}
      {bot === 'dev' && (
        <Alert tone="info" variant="outline" title="ตอนนี้ไม่มีตัวกันบอต ลองจองในเครื่องนี้ได้">
          ข้ามให้เฉพาะตอนรัน pnpm dev ตัวที่ใช้จริงต้องใส่กุญแจ Turnstile ก่อนจึงเปิดรับจองได้
        </Alert>
      )}
      {settings.campPeakMinimum < settings.cabinPrice && (
        <Alert
          tone="info"
          variant="outline"
          title={`คืนศุกร์เสาร์ คนกางเต็นท์คนเดียวจองทั้งที่ได้ในราคา ${baht(Math.max(settings.campPrice, settings.campPeakMinimum))}`}
        >
          รับคืนละกลุ่มเดียว คืนนั้นจึงขายบ้านพัก {baht(settings.cabinPrice)} ไม่ได้ ถ้าไม่ต้องการ ให้เพิ่ม “
          {SETTING_LABEL.campPeakMinimum}” ในหน้าราคา
        </Alert>
      )}
    </Panel>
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
    <Panel
      icon={<SendIcon />}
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
      {line.data?.quota && (
        <Muted>
          เดือนนี้ส่งไปแล้ว {line.data.quota.used} จาก {line.data.quota.limit} ข้อความ นับแยกตามจำนวนคนรับ
        </Muted>
      )}
      <Switch
        label={SETTING_LABEL.notifyMorning}
        description="ใครเข้า ใครออก เก็บเงินเท่าไร และสลิปที่รอตรวจ"
        checked={settings.notifyMorning}
        onCheckedChange={(notifyMorning) => set({ notifyMorning })}
      />
      <Switch
        label={SETTING_LABEL.notifyHold}
        description="ก่อนวันกลับมาว่าง 30 นาที"
        checked={settings.notifyHold}
        onCheckedChange={(notifyHold) => set({ notifyHold })}
      />
      <Switch
        label={SETTING_LABEL.notifyEvening}
        description="คืนไหนว่าง คืนไหนมีคนจอง ไว้รับสายตอนเน็ตหรือไฟที่บ้านดับ"
        checked={settings.notifyEvening}
        onCheckedChange={(notifyEvening) => set({ notifyEvening })}
      />
    </Panel>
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
    <Panel icon={<ImageIcon />} title="รูปบนเว็บลูกค้า" hint="รูปแรกเป็นรูปหลัก">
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
    </Panel>
  );
}

const TABS: { id: string; label: string; content: (settings: Settings) => ReactNode }[] = [
  {
    id: 'site',
    label: 'เว็บลูกค้าและเปิดจอง',
    content: (s) => (
      <>
        {!s.sitePhone && !s.siteLine && (
          <Alert tone="warning" title="ลูกค้ายังติดต่อจองไม่ได้">
            ใส่เบอร์โทรหรือลิงก์ LINE ปุ่มติดต่อจะขึ้นบนเว็บทันที
          </Alert>
        )}
        <WebBooking settings={s} />
        <Section settings={s} section={SECTIONS.webLimit} />
        <Section settings={s} section={SECTIONS.site} />
        <Photos />
      </>
    ),
  },
  {
    id: 'rates',
    label: 'ราคาและมัดจำ',
    content: (s) => (
      <>
        <Section settings={s} section={SECTIONS.rates} />
        <Section settings={s} section={SECTIONS.deposit} />
      </>
    ),
  },
  {
    id: 'bank',
    label: 'รับโอนและ LINE',
    content: (s) => (
      <>
        <Section settings={s} section={SECTIONS.bank} />
        <BankPreview settings={s} />
        <Line settings={s} />
      </>
    ),
  },
  { id: 'holidays', label: 'วันหยุดยาว', content: () => <Holidays /> },
];
const DEFAULT_TAB = 'site';

/** อันที่เลือกมีขีดสีกับตัวหนา ต่างจากอันที่เมาส์ชี้ซึ่งมีแค่พื้นจาง และเว้นช่องไม่ให้พื้นสองอันติดกันจนดูเป็นเลือกสองอัน */
function MenuButton({
  current,
  onClick,
  children,
}: {
  current: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-current={current ? 'page' : undefined}
      onClick={onClick}
      className={cn(
        'wds-focus-ring flex min-h-control-lg items-center gap-inline-sm rounded-control-md px-inline-sm text-start',
        current
          ? 'bg-interactive-selected text-label-lg'
          : 'text-body-md hover:bg-interactive-hover',
      )}
    >
      <span
        aria-hidden="true"
        className={cn('h-icon-md w-inline-xs shrink-0 rounded-pill', current && 'bg-nav-indicator')}
      />
      {children}
    </button>
  );
}

/** จอคอมเมนูอยู่ซ้าย เนื้อหาอยู่ขวา มือถือเป็นแท็บด้านบน */
function Sections({ settings }: { settings: Settings }) {
  const asked = useSearchParams().get('tab');
  const wide = useWide();
  const tab = TABS.find((t) => t.id === asked)?.id ?? DEFAULT_TAB;
  const open = (id: string) => window.history.replaceState(null, '', `/settings?tab=${id}`);
  if (!wide)
    return (
      <Tabs value={tab} onValueChange={open}>
        <TabsList aria-label="หมวดตั้งค่า">
          {TABS.map(({ id, label }) => (
            <TabsTrigger key={id} value={id}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map(({ id, content }) => (
          <TabsContent key={id} value={id}>
            <Column>{content(settings)}</Column>
          </TabsContent>
        ))}
      </Tabs>
    );
  return (
    <div className="grid grid-cols-[16rem_minmax(0,1fr)] items-start gap-inline-lg">
      <div className={cn(CARD, 'p-inset-sm')}>
        <nav aria-label="หมวดตั้งค่า" className="flex flex-col gap-stack-xs">
          {TABS.map(({ id, label }) => (
            <MenuButton key={id} current={id === tab} onClick={() => open(id)}>
              {label}
            </MenuButton>
          ))}
        </nav>
      </div>
      <div key={tab} data-enter="">
        <Column>{TABS.find((t) => t.id === tab)?.content(settings)}</Column>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const settings = useSettings();
  return (
    <Page>
      <Header title="ตั้งค่า" />
      {settings.data ? (
        <Sections settings={settings.data} />
      ) : (
        <Waiting error={settings.error} retry={() => void settings.refetch()} />
      )}
    </Page>
  );
}
