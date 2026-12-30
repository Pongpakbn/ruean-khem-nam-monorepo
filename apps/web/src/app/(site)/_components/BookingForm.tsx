'use client';

import {
  baht,
  commonFeeOf,
  HEARD_LABEL,
  type HeardFrom,
  type PublicSite,
  WEB_HOLD,
  type WebBookingRequest,
  type WebQuote,
  type WebStay,
  webBookingSchema,
  webStayProblem,
} from '@rkn/shared';
import { ApiError, messageOf, request } from '@rkn/shared/client';
import {
  Alert,
  Button,
  Field,
  IconButton,
  Input,
  Radio,
  RadioGroup,
  SectionCard,
  Select,
} from '@rkn/ui';
import { MinusIcon, PlusIcon } from '@rkn/ui/icons';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { longDate, nightsText } from '../_lib/dates';
import { saveBooking } from '../_lib/saved';
import { BotCheck } from './BotCheck';
import { NoStay, TAKEN } from './NoStay';

type Kind = 'cabin' | 'camp' | 'both';

const SKIP = 'skip';
const HEARD = [
  { value: SKIP, label: 'ไม่ระบุ' },
  ...Object.entries(HEARD_LABEL).map(([value, label]) => ({ value, label })),
];

/** อยู่นอกคอมโพเนนต์ จะได้โฟกัสครั้งเดียวตอนหัวเรื่องขึ้นมา */
const focusOnShow = (el: HTMLElement | null) => el?.focus();

function Count({
  label,
  hint,
  value,
  min = 0,
  max,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min?: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <fieldset className="flex items-center justify-between gap-inline-md">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden="true" className="grid">
        <span className="text-label-md">{label}</span>
        {hint && <span className="text-caption text-text-secondary">{hint}</span>}
      </span>
      <span className="inline-flex items-center gap-inline-xs">
        <IconButton
          variant="secondary"
          tooltip={false}
          label={`ลด${label}`}
          icon={<MinusIcon />}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        />
        <output aria-live="polite" className="w-control-sm text-center text-label-lg tabular-nums">
          {value}
        </output>
        <IconButton
          variant="secondary"
          tooltip={false}
          label={`เพิ่ม${label}`}
          icon={<PlusIcon />}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        />
      </span>
    </fieldset>
  );
}

type Priced = { of: string; quote?: WebQuote; error?: string };

/** ราคาของที่เลือกอยู่ รอให้หยุดกดก่อนค่อยถาม คืน undefined ระหว่างรอ */
function useQuote(stay: WebStay | null, round: number): Priced | undefined {
  const [priced, setPriced] = useState<Priced>();
  const wanted = stay && `${round} ${JSON.stringify(stay)}`;
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    const timer = setTimeout(async () => {
      const result = await request<WebQuote>(
        'POST',
        '/quote',
        JSON.parse(wanted.slice(wanted.indexOf(' '))),
      ).then(
        (quote) => ({ quote }),
        (error) => ({ error: messageOf(error) }),
      );
      // ระหว่างรอคำตอบลูกค้าเลือกใหม่ไปแล้ว ราคานี้ไม่ใช่ของที่เลือกอยู่
      if (current) setPriced({ of: wanted, ...result });
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [wanted]);
  return priced?.of === wanted ? priced : undefined;
}

export function BookingForm({
  today,
  checkIn,
  checkOut,
  prices,
  options,
  phone: sitePhone,
}: {
  today: string;
  checkIn: string;
  checkOut: string;
  prices: PublicSite['prices'];
  options: NonNullable<PublicSite['webBooking']>;
  /** เบอร์ของที่พัก */
  phone: string;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>('cabin');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [campers, setCampers] = useState(1);
  const [extraBeds, setExtraBeds] = useState(0);
  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [heardFrom, setHeardFrom] = useState<HeardFrom>();
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [bot, setBot] = useState<string>();
  const [botRound, setBotRound] = useState(0);
  const [priceRound, setPriceRound] = useState(0);
  /** มีคนจองวันนี้ไปก่อนตอนกดส่ง */
  const [taken, setTaken] = useState(false);
  /** รหัสของการกดครั้งนี้ ข้อมูลเดิมส่งซ้ำใช้รหัสเดิม เน็ตหลุดแล้วกดใหม่จึงไม่จองซ้ำ */
  const attempt = useRef({ of: '', key: '' });
  const form = useRef<HTMLFormElement>(null);

  const people = adults + children;
  const bedMax = options.extraBedCount ?? 0;
  const stay: WebStay = {
    checkIn,
    checkOut,
    cabin: kind !== 'camp',
    campGuests: { cabin: 0, camp: people, both: Math.min(campers, people) }[kind],
    extraBeds: kind === 'camp' ? 0 : extraBeds,
    adults,
    children,
  };
  const problem = webStayProblem(stay, today, { ...options, ...prices });
  const priced = useQuote(problem ? null : stay, priceRound);
  const quote = priced?.quote;
  const commonFee = commonFeeOf(stay, prices);

  useEffect(() => {
    if (error?.field) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus();
  }, [error]);

  function failed(e: unknown) {
    setSaving(false);
    // คำตอบกันบอตใช้ได้ครั้งเดียว
    setBotRound((n) => n + 1);
    setError({ message: messageOf(e), field: e instanceof ApiError ? e.field : undefined });
    if (!(e instanceof ApiError)) return;
    if (e.code === 'night_taken') setTaken(true);
    if (e.code === 'stale') setPriceRound((n) => n + 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (problem) return setError(problem);
    if (!quote) return setError({ message: 'รอราคาสักครู่ แล้วกดอีกครั้ง' });
    const fields = { ...stay, guestName, phone, total: quote.total };
    const same = JSON.stringify(fields);
    if (attempt.current.of !== same) attempt.current = { of: same, key: crypto.randomUUID() };
    const input: WebBookingRequest = {
      ...fields,
      requestKey: attempt.current.key,
      heardFrom,
      botCheck: bot,
    };
    // ตรวจด้วยกติกาชุดเดียวกับ api จะได้รู้ก่อนส่ง
    const issue = webBookingSchema.safeParse(input).error?.issues[0];
    if (issue) return setError({ message: issue.message, field: String(issue.path[0] ?? '') });
    if (options.botKey && !bot) return setError({ message: 'รอตรวจว่าไม่ใช่บอตสักครู่ แล้วกดอีกครั้ง' });
    setError(null);
    setSaving(true);
    try {
      const { token } = await request<{ token: string }>('POST', '/bookings', input);
      saveBooking(token);
      // แทนที่หน้าฟอร์ม กดย้อนกลับจากหน้าโอนจะได้ไม่เจอฟอร์มของวันที่เพิ่งจอง
      router.replace(`/booking/${token}`);
    } catch (e) {
      failed(e);
    }
  }

  const wrong = (field: string) => (error?.field === field ? error.message : undefined);
  const general = error && !['guestName', 'phone'].includes(error.field ?? '') && error.message;
  if (taken) return <NoStay {...TAKEN} phone={sitePhone} titleRef={focusOnShow} />;
  return (
    <form ref={form} onSubmit={submit} noValidate className="grid gap-stack-lg">
      <h1 className="wabi-title">จองที่พัก</h1>
      <SectionCard
        title="รายละเอียดการจอง"
        action={
          <Link
            href="/#dates"
            className="wds-focus-ring inline-flex min-h-touch-target items-center rounded-control-sm underline"
          >
            เปลี่ยนวัน
          </Link>
        }
      >
        <p className="text-body-md">
          เข้า <b className="text-label-lg">{longDate(checkIn)}</b>
          <br />
          ออก <b className="text-label-lg">{longDate(checkOut)}</b> ({nightsText(checkIn, checkOut)}
          )
        </p>
        <RadioGroup
          legend="พักแบบไหน"
          variant="card"
          value={kind}
          onValueChange={(v) => setKind(v as Kind)}
        >
          <Radio value="cabin" label="บ้านพัก" />
          <Radio value="camp" label="ลานกางเต็นท์" />
          <Radio value="both" label="ทั้งบ้านและลาน" />
        </RadioGroup>
        <Count label="ผู้ใหญ่" value={adults} min={1} max={200} onChange={setAdults} />
        <Count label="เด็ก" value={children} max={200} onChange={setChildren} />
        {kind === 'both' && (
          <Count
            label="คนกางเต็นท์"
            hint="จากจำนวนคนทั้งหมด"
            value={Math.min(campers, people)}
            min={1}
            max={people}
            onChange={setCampers}
          />
        )}
        {kind !== 'camp' && bedMax > 0 && prices.extraBedPrice !== null && (
          <Count
            label="เตียงเสริม"
            hint={`เตียงละ ${baht(prices.extraBedPrice)} ต่อคืน`}
            value={extraBeds}
            max={bedMax}
            onChange={setExtraBeds}
          />
        )}
        {kind === 'camp' && (
          <p className="text-body-sm text-text-secondary">ลานกางเต็นท์คิดราคาตามจำนวนคน รวมเด็ก</p>
        )}
        {problem && <Alert tone="warning" title={problem.message} />}
        <Field label="ชื่อผู้จอง" error={wrong('guestName')}>
          <Input
            value={guestName}
            maxLength={100}
            autoComplete="name"
            onChange={(e) => setGuestName(e.target.value)}
          />
        </Field>
        <Field label="เบอร์โทร" hint="ใช้ติดต่อเรื่องการจองนี้เท่านั้น" error={wrong('phone')}>
          <Input
            type="tel"
            value={phone}
            autoComplete="tel"
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>
        <Field label="รู้จักเราจากไหน" hint="ไม่บังคับ">
          <Select
            options={HEARD}
            value={heardFrom ?? SKIP}
            onValueChange={(v) => setHeardFrom(v === SKIP ? undefined : (v as HeardFrom))}
          />
        </Field>
        <dl
          aria-live="polite"
          className="grid gap-stack-xs border-t border-border-subtle pt-inset-md"
        >
          {quote ? (
            <>
              <div className="flex justify-between gap-inline-md">
                <dt>ราคารวม</dt>
                <dd className="text-label-lg">{baht(quote.total)}</dd>
              </div>
              {commonFee > 0 && (
                <div className="text-body-sm text-text-secondary">
                  <dt className="sr-only">ค่าส่วนกลาง</dt>
                  <dd>รวมค่าส่วนกลาง {baht(commonFee)} สำหรับใช้ศาลาครัวกลางแล้ว</dd>
                </div>
              )}
              <div className="flex justify-between gap-inline-md">
                <dt>มัดจำที่ต้องโอนตอนนี้</dt>
                <dd className="text-heading-md">{baht(quote.deposit)}</dd>
              </div>
            </>
          ) : (
            <div className="text-text-secondary">
              <dt className="sr-only">ราคา</dt>
              <dd>{priced?.error ?? (problem ? 'ยังคิดราคาไม่ได้' : 'กำลังคิดราคา')}</dd>
            </div>
          )}
        </dl>
        {options.botKey && <BotCheck key={botRound} siteKey={options.botKey} onAnswer={setBot} />}
        {general && <Alert tone="danger" role="alert" title={general} />}
        <Button type="submit" size="lg" fullWidth loading={saving} loadingLabel="กำลังจอง">
          จองและไปหน้าโอนมัดจำ
        </Button>
        <p className="text-body-sm text-text-secondary">
          กดแล้วเรากันวันไว้ให้ {WEB_HOLD / 60_000} นาที เพื่อโอนและแนบสลิป อ่าน
          <Link href="/privacy" className="wds-focus-ring underline">
            นโยบายข้อมูลส่วนตัว
          </Link>
        </p>
      </SectionCard>
    </form>
  );
}
