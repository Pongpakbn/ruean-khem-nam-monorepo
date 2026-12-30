'use client';

import {
  addDays,
  addMonths,
  type BookingDetail,
  CABIN_GUESTS,
  editBookingSchema,
  hasLateMoney,
  METHOD_LABEL,
  type NightRange,
  newBookingSchema,
  nightsOf,
  type PaymentMethod,
  type People,
  phoneSchema,
  pickNight,
  quote,
  type Rates,
  ratesOf,
  type Settings,
  SOURCE_LABEL,
  type Stay,
  sleeps,
  todayInThailand,
} from '@rkn/shared';
import {
  Alert,
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  Field,
  Input,
  Radio,
  RadioGroup,
  Switch,
  Textarea,
} from '@rkn/ui';
import { BedDoubleIcon, CalendarIcon, DatabaseIcon, TagsIcon, UserIcon } from '@rkn/ui/icons';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  messageOf,
  useCalendar,
  useCreateBooking,
  useCustomers,
  useEditBooking,
  useRecordDeposit,
} from '../_lib/api';
import { baht, monthName, nightsText, shortDate, useNow } from '../_lib/format';
import { monthRange, monthStart } from '../_lib/nights';
import { useWide } from '../_lib/useWide';
import { MonthCard, MonthGrid, MonthNav } from './Month';
import { AmountField, Choices, Column, CountField, done, Panel, failed as toastFailed } from './ui';

export type StayDates = Pick<Stay, 'checkIn' | 'checkOut'>;

interface Draft extends Omit<Stay, 'checkIn' | 'checkOut'>, People {
  checkIn: string | null;
  checkOut: string | null;
  guestName: string;
  phone: string;
  note: string;
  /** ยอดที่ตกลงกันนอกราคาปกติ ติดลบคือลดให้ */
  adjustment: number;
}

/** ช่องที่บอกข้อผิดพลาดไว้ตรงช่องเอง */
const SHOWN_AT_FIELD = ['guestName', 'phone', 'note', 'adults', 'adjustment'];

type Adjust = 'none' | 'less' | 'more';
const ADJUSTS: [Adjust, string][] = [
  ['none', 'ราคาปกติ'],
  ['less', 'ลดให้'],
  ['more', 'คิดเพิ่ม'],
];

const SOURCES = (['phone', 'walk_in', 'other'] as const).map((s) => [s, SOURCE_LABEL[s]] as const);

const METHODS = Object.entries(METHOD_LABEL) as [PaymentMethod, string][];

/** มัดจำของรายการใหม่: รับมาแล้ว กันวันรอโอน หรือไม่เก็บ */
type Deposit = 'paid' | 'hold' | 'none';

/** เลือกรูปสลิปไว้ก่อน ส่งพร้อมตอนบันทึก */
function SlipPick({ file, onPick }: { file: File | null; onPick: (file: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-inline-sm">
      <Button type="button" variant="secondary" size="sm" onClick={() => input.current?.click()}>
        {file ? 'เปลี่ยนรูปสลิป' : 'แนบรูปสลิป (ไม่บังคับ)'}
      </Button>
      {file && (
        <span className="min-w-0 truncate text-body-sm text-text-secondary">{file.name}</span>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label="รูปสลิป"
        onChange={(e) => onPick(e.target.files?.[0] ?? null)}
      />
    </div>
  );
}

/** เลือกคืนในปฏิทิน เห็นว่าคืนไหนมีคนจองแล้ว */
function useNightPicker(
  range: NightRange | null,
  onRange: (range: NightRange | null) => void,
  booking?: BookingDetail,
) {
  const today = todayInThailand(useNow());
  const staying = booking?.status === 'checked_in';
  // คืนที่ผ่านไปแล้วเลือกไม่ได้ ยกเว้นเมื่อคืน ไว้ให้แขกที่พักอยู่แจ้งออกวันนี้
  const earliest = staying ? addDays(today, -1) : today;
  const first = monthStart(earliest);
  // วันที่เป็นข้อความ เรียงแล้วตัวหลังคือเดือนที่ใหม่กว่า
  const [month, setMonth] = useState(
    () => [monthStart(range?.from ?? today), first].sort()[1] as string,
  );
  const calendar = useCalendar(addMonths(month, -1), monthRange(addMonths(month, 1)).to);
  // คืนของรายการนี้เองนับว่าว่าง เลื่อนเหลื่อมกันได้
  const nights = calendar.data?.nights.filter((n) => !booking || n.bookingId !== booking.id) ?? [];
  const taken = new Set(nights.map((n) => n.night));
  // ช่วงของแขกที่พักอยู่เริ่มในอดีตได้ เพราะวันเข้าถูกตรึงไว้แล้ว
  const free = (night: string) =>
    !!calendar.data && !taken.has(night) && night >= (staying ? booking.checkIn : today);
  const pick = (night: string) => {
    if (!staying || !booking) return onRange(pickNight(range, night, free));
    if (nightsOf(booking.checkIn, addDays(night, 1)).every(free))
      onRange({ from: booking.checkIn, to: night });
  };
  return {
    hint: staying ? 'กดคืนสุดท้ายที่พัก' : 'กดคืนแรก ถ้าพักหลายคืนให้กดคืนสุดท้ายต่อ',
    calendar,
    month,
    setMonth,
    first,
    today,
    data: calendar.data && { ...calendar.data, nights },
    press: (night: string) => (night >= earliest && free(night) ? () => pick(night) : null),
  };
}

interface PickerProps {
  range: NightRange | null;
  booking?: BookingDetail;
}

function DateCard({
  range,
  onRange,
  booking,
}: PickerProps & { onRange: (range: NightRange | null) => void }) {
  const { setMonth, ...picker } = useNightPicker(range, onRange, booking);
  return <MonthCard {...picker} onMonth={setMonth} range={range} />;
}

/** มือถือเลือกวันในแผ่นที่เลื่อนขึ้นมา แล้วกดยืนยัน */
function DateDrawer({
  range: start,
  booking,
  onPick,
  onClose,
}: PickerProps & { onPick: (range: NightRange) => void; onClose: () => void }) {
  const [range, setRange] = useState(start);
  const p = useNightPicker(range, setRange, booking);
  return (
    <Drawer open onOpenChange={(open) => !open && onClose()}>
      <DrawerContent side="bottom" aria-describedby={undefined}>
        <DrawerHeader>
          <DrawerTitle>
            {booking?.status === 'checked_in' ? 'เปลี่ยนวันออก' : 'เลือกวันเข้าพัก'}
          </DrawerTitle>
          <p className="text-body-sm text-text-secondary">{p.hint}</p>
        </DrawerHeader>
        <div className="flex items-center justify-between">
          <p aria-live="polite" className="text-label-lg">
            {monthName(p.month)}
          </p>
          <MonthNav month={p.month} onMonth={p.setMonth} today={p.today} first={p.first} />
        </div>
        {p.calendar.isError && (
          <Alert tone="danger" role="alert" title="โหลดปฏิทินไม่ได้">
            {p.calendar.error.message}
          </Alert>
        )}
        <MonthGrid
          month={p.month}
          calendar={p.data}
          loading={p.calendar.isPending || p.calendar.isPlaceholderData}
          today={p.today}
          press={p.press}
          range={range}
        />
        <DrawerFooter>
          <Button fullWidth disabled={!range} onClick={() => range && onPick(range)}>
            {range
              ? `เข้า ${shortDate(range.from)} ออก ${shortDate(addDays(range.to, 1))}`
              : 'ยังไม่ได้เลือกวัน'}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

export function BookingForm({
  settings,
  booking,
  dates: asked = null,
  onSaved,
  onDirty,
}: {
  settings: Settings;
  booking?: BookingDetail;
  /** วันที่เลือกมาจากปฏิทินแล้ว */
  dates?: StayDates | null;
  onSaved: (b: BookingDetail) => void;
  onDirty: () => void;
}) {
  // โอนช้า วันเดิมอาจเป็นของคนอื่นแล้ว ให้เลือกวันใหม่เอง
  const late = !!booking && hasLateMoney(booking);
  const [draft, setDraft] = useState<Draft>(
    booking
      ? { ...booking, ...(late && { checkIn: null, checkOut: null }) }
      : {
          checkIn: asked?.checkIn ?? null,
          checkOut: asked?.checkOut ?? null,
          cabin: true,
          campGuests: 0,
          extraBeds: 0,
          adults: null,
          children: null,
          guestName: '',
          phone: '',
          note: '',
          adjustment: 0,
        },
  );
  const [source, setSource] = useState<'phone' | 'walk_in' | 'other'>('phone');
  // null คือยังไม่ได้เลือกเอง ใช้ค่าตามช่องทางที่จอง
  const [picked, setPicked] = useState<Deposit | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('transfer');
  const [slip, setSlip] = useState<File | null>(null);
  const [adjust, setAdjust] = useState<Adjust>(
    !booking?.adjustment ? 'none' : booking.adjustment < 0 ? 'less' : 'more',
  );
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const create = useCreateBooking();
  const edit = useEditBooking(booking?.id ?? '');
  const record = useRecordDeposit();
  const up = (o: Partial<Draft>) => {
    setError(null);
    onDirty();
    setDraft((d) => {
      const next = { ...d, ...o };
      return next.cabin ? next : { ...next, extraBeds: 0 };
    });
  };

  // เบอร์ที่เคยจองแล้ว บอกประวัติก่อนรับจอง
  const typed = phoneSchema.safeParse(draft.phone).data;
  const known = useCustomers(typed, !booking && !!typed).data?.find((c) => c.phone === typed);

  const { checkIn, checkOut } = draft;
  const wide = useWide();
  // มาถึงหน้างานแล้ว ไม่มีอะไรให้กันวันรอโอน
  const deposit: Deposit = picked ?? (source === 'walk_in' ? 'none' : 'hold');
  const waiveDeposit = deposit === 'none';
  const range = checkIn && checkOut ? { from: checkIn, to: addDays(checkOut, -1) } : null;
  const setRange = (r: NightRange | null) =>
    up({ checkIn: r?.from ?? null, checkOut: r && addDays(r.to, 1) });
  const holidays = useCalendar(checkIn ?? '2000-01-01', checkOut ?? '2000-01-01').data?.holidays;
  const rates: Rates = booking
    ? { ...booking.rates, extraBedPrice: booking.rates.extraBedPrice ?? settings.extraBedPrice }
    : ratesOf(settings);
  const price =
    checkIn && checkOut && (draft.cabin || draft.campGuests > 0)
      ? quote(
          { ...draft, checkIn, checkOut },
          rates,
          new Set(holidays?.map((h) => h.date)),
          draft.adjustment,
        )
      : null;
  const stayKeys = ['checkIn', 'checkOut', 'cabin', 'campGuests', 'extraBeds'] as const;
  const stayChanged = !booking || stayKeys.some((k) => booking[k] !== draft[k]);
  const total = stayChanged ? price?.total : booking.total - booking.adjustment + draft.adjustment;
  const people = (draft.adults ?? 0) + (draft.children ?? 0);
  const beds = sleeps(draft);
  const saving = create.isPending || edit.isPending || record.isPending;

  // พาไปช่องที่ผิด
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!error?.field) return;
    const field = form.current?.querySelector<HTMLElement>('[aria-invalid=true]');
    if (field) field.focus();
    // วันเข้าพักไม่มีช่องให้โฟกัส ข้อความอยู่บนสุด กดปุ่มที่ footer แล้วจะดูเหมือนไม่มีอะไรเกิดขึ้น
    else form.current?.querySelector('[role=alert]')?.scrollIntoView({ block: 'center' });
  }, [error]);

  const failed = (e: unknown) =>
    setError({ message: messageOf(e), field: e instanceof ApiError ? e.field : undefined });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!checkIn || !checkOut) return setError({ message: 'เลือกวันก่อน', field: 'checkIn' });
    // ฟอร์มที่เปิดค้างข้ามเที่ยงคืน วันที่เลือกไว้กลายเป็นเมื่อวาน
    if (!booking && checkIn < todayInThailand())
      return setError({ message: 'วันเข้าพักผ่านไปแล้ว เลือกวันใหม่', field: 'checkIn' });
    const fields = {
      checkIn,
      checkOut,
      cabin: draft.cabin,
      campGuests: draft.campGuests,
      extraBeds: draft.extraBeds,
      // 0 คนคือยังไม่ได้ใส่
      ...(people > 0
        ? { adults: draft.adults ?? 0, children: draft.children ?? 0 }
        : { adults: null, children: null }),
      guestName: draft.guestName,
      phone: draft.phone,
      note: draft.note,
      adjustment: draft.adjustment,
    };
    if (total !== undefined && total < 0)
      return setError({ message: 'ลดเกินยอดรวม', field: 'adjustment' });
    // ตรวจด้วยกติกาชุดเดียวกับ api จะได้รู้ก่อนส่ง
    const input = booking
      ? { version: booking.version, ...fields }
      : { ...fields, source, waiveDeposit };
    const checked = (booking ? editBookingSchema : newBookingSchema).safeParse(input);
    if (!checked.success) {
      const issue = checked.error.issues[0];
      return setError({
        message: issue?.message ?? 'ข้อมูลไม่ถูกต้อง',
        field: String(issue?.path[0] ?? ''),
      });
    }
    if (booking)
      edit.mutate(
        { version: booking.version, ...fields },
        {
          onSuccess: (b) => {
            done(late ? 'ย้ายวันและยืนยันการจองแล้ว' : 'บันทึกแล้ว');
            onSaved(b);
          },
          onError: failed,
        },
      );
    else
      create.mutate(
        { ...fields, source, waiveDeposit },
        { onSuccess: (b) => void created(b), onError: failed },
      );
  }

  /** รับมัดจำมาแล้วให้ลงต่อเลย ถ้าลงไม่ผ่าน การจองยังอยู่ เปิดให้กดรับมัดจำเองต่อ */
  async function created(b: BookingDetail) {
    // ไม่ต้องมัดจำหรือยอด 0 บาท จองแล้วเลย ไม่มีเงินให้ลง
    if (b.status === 'confirmed' || deposit !== 'paid') {
      done(b.status === 'confirmed' ? 'จองแล้ว' : 'กันวันไว้แล้ว รอมัดจำ');
      return onSaved(b);
    }
    try {
      const saved = await record.mutateAsync({ booking: b, method, slip });
      done('จองแล้ว ลงมัดจำเรียบร้อย');
      onSaved(saved);
    } catch (error) {
      toastFailed(error);
      onSaved(b);
    }
  }

  const wrong = (field: string) => (error?.field === field ? error.message : undefined);
  const dateWrong = wrong('checkIn') ?? wrong('checkOut');
  const general =
    error && !dateWrong && !SHOWN_AT_FIELD.includes(error.field ?? '') ? error.message : null;
  const dateBox = (label: string, date: string | null) => (
    <div className="rounded-control-md border border-border-default p-inset-sm">
      <p className="text-caption text-text-secondary">{label}</p>
      <p className="text-label-lg">{date ? shortDate(date) : 'ยังไม่ได้เลือก'}</p>
    </div>
  );
  const dates = (
    <div className="flex flex-col gap-stack-xs">
      <div className="grid grid-cols-2 gap-inline-sm">
        {dateBox('เข้า', checkIn)}
        {dateBox('ออก', checkOut)}
      </div>
      <p className="text-body-sm text-text-secondary">
        {checkIn && checkOut
          ? nightsText(checkIn, checkOut)
          : wide
            ? 'เลือกคืนในปฏิทินก่อน'
            : 'กดเลือกวันก่อน'}
      </p>
    </div>
  );
  const history = known && (
    <>
      ลูกค้าเก่า {known.name} เคยมา {known.visits} ครั้ง
      {known.noShows > 0 && ` เคยไม่มา ${known.noShows} ครั้ง`}
      {known.note && ` โน้ต: ${known.note}`}
    </>
  );
  const dateSection = (
    <Panel
      icon={<CalendarIcon />}
      title="1. วันเข้าพัก"
      action={
        !wide && (
          <Button variant="secondary" size="sm" onClick={() => setPicking(true)}>
            <CalendarIcon size="sm" />
            {range ? 'เปลี่ยนวัน' : 'เลือกวัน'}
          </Button>
        )
      }
    >
      <div aria-live="polite">{dates}</div>
      {dateWrong && <Alert tone="danger" role="alert" title={dateWrong} />}
    </Panel>
  );
  const fields = (
    <>
      <Panel icon={<BedDoubleIcon />} title="2. พักแบบไหน">
        <Switch
          label="บ้านพัก"
          description={`${CABIN_GUESTS} คน คืนละ ${baht(rates.cabinPrice)}`}
          checked={draft.cabin}
          onCheckedChange={(cabin) => up({ cabin })}
        />
        {draft.cabin && (
          <CountField
            label="เตียงเสริม"
            hint={
              rates.extraBedPrice === null ? 'ยังไม่ได้ตั้งราคา' : `เตียงละ ${baht(rates.extraBedPrice)}`
            }
            value={draft.extraBeds}
            max={settings.extraBedCount ?? 20}
            onChange={(extraBeds) => up({ extraBeds })}
          />
        )}
        <CountField
          label="คนกางเต็นท์"
          hint={`คนละ ${baht(rates.campPrice)}`}
          value={draft.campGuests}
          max={settings.campMaxGuests ?? 200}
          onChange={(campGuests) => up({ campGuests })}
        />
        {!!rates.commonFee && (
          <p className="text-body-sm text-text-secondary">
            รวมค่าส่วนกลางคืนละ {baht(rates.commonFee)} ให้แล้ว
          </p>
        )}
        <p className="border-t border-border-subtle pt-inset-sm text-body-sm text-text-secondary">
          {people > 0 ? `มา ${people} คน` : 'มากี่คน ไม่มีผลกับราคา ยังไม่รู้ก็มาใส่ทีหลังได้'}
        </p>
        <CountField
          label="ผู้ใหญ่"
          value={draft.adults ?? 0}
          max={200}
          onChange={(adults) => up({ adults })}
        />
        <CountField
          label="เด็ก"
          value={draft.children ?? 0}
          max={200}
          onChange={(children) => up({ children })}
        />
        {people > beds && beds > 0 && (
          <Alert tone="warning" title={`มา ${people} คน แต่ที่จองไว้พอสำหรับ ${beds} คน`}>
            เพิ่มเตียงเสริมหรือคนกางเต็นท์ ถ้านอนด้วยกันได้ก็บันทึกต่อได้เลย
          </Alert>
        )}
        {wrong('adults') && <Alert tone="danger" role="alert" title={wrong('adults')} />}
      </Panel>
      <Panel icon={<UserIcon />} title="3. ผู้จอง">
        <Field label="ชื่อ" error={wrong('guestName')}>
          <Input
            value={draft.guestName}
            maxLength={100}
            autoComplete="off"
            onChange={(e) => up({ guestName: e.target.value })}
          />
        </Field>
        <Field label="เบอร์โทร" error={wrong('phone')} hint={history}>
          <Input
            type="tel"
            value={draft.phone}
            autoComplete="off"
            onChange={(e) => up({ phone: e.target.value })}
          />
        </Field>
        <Field label="โน้ต" markOptional error={wrong('note')}>
          <Textarea
            rows={2}
            maxLength={1000}
            placeholder="เช่น มาถึงค่ำ มีเด็กเล็ก"
            value={draft.note}
            onChange={(e) => up({ note: e.target.value })}
          />
        </Field>
        {!booking && (
          <Choices label="จองมาทางไหน" options={SOURCES} value={source} onChange={setSource} />
        )}
      </Panel>
      <Panel icon={<TagsIcon />} title="ส่วนลดหรือค่าเพิ่ม">
        <Choices
          label="คิดราคายังไง"
          options={ADJUSTS}
          value={adjust}
          onChange={(v) => {
            const amount = Math.abs(draft.adjustment);
            setAdjust(v);
            up({ adjustment: v === 'none' ? 0 : v === 'less' ? -amount : amount });
          }}
        />
        {adjust !== 'none' && (
          <AmountField
            label={adjust === 'less' ? 'ลดทั้งหมด' : 'คิดเพิ่มทั้งหมด'}
            hint="รวมทุกคืน เหตุผลใส่ในโน้ตได้"
            value={draft.adjustment ? String(Math.abs(draft.adjustment)) : ''}
            onChange={(v) => up({ adjustment: Number(v) * (adjust === 'less' ? -1 : 1) || 0 })}
          />
        )}
        {wrong('adjustment') && <Alert tone="danger" role="alert" title={wrong('adjustment')} />}
      </Panel>
      {!booking && (
        <Panel icon={<DatabaseIcon />} title="4. มัดจำ">
          <RadioGroup
            legend="สถานะมัดจำ"
            legendHidden
            variant="card"
            value={deposit}
            onValueChange={(v) => {
              onDirty();
              setPicked(v as Deposit);
            }}
          >
            <Radio value="paid" label="โอนหรือจ่ายมัดจำแล้ว" description="ลงรับเงินให้และจองทันที" />
            <Radio value="hold" label="ยังไม่โอน กันวันไว้" description="รอมัดจำ ถ้าเลยเวลาวันจะกลับมาว่าง" />
            <Radio
              value="none"
              label="ไม่ต้องมัดจำ"
              description={
                source === 'walk_in' ? 'ลูกค้ามาถึงแล้ว เก็บเงินตอนเข้าพัก' : 'ลูกค้าประจำหรือคนรู้จัก ยืนยันเลย'
              }
            />
          </RadioGroup>
          {deposit === 'paid' && (
            <>
              <Choices label="วิธีจ่าย" options={METHODS} value={method} onChange={setMethod} />
              <SlipPick file={slip} onPick={setSlip} />
            </>
          )}
        </Panel>
      )}
      {general && (
        <Alert tone="danger" role="alert" title="ยังไม่ได้บันทึก">
          {general}
        </Alert>
      )}
    </>
  );
  return (
    <form
      ref={form}
      onSubmit={submit}
      noValidate
      className="flex min-h-0 flex-1 flex-col gap-stack-md"
    >
      {/* ช่องติ๊กที่ซ่อนอยู่วางแบบ absolute ถ้าไม่ยึดกับตรงนี้จะดันแผ่นนอกจนเลื่อนไปเจอหน้าขาว */}
      <DrawerBody className="relative">
        <Column>
          {dateSection}
          {wide && <DateCard range={range} onRange={setRange} booking={booking} />}
          {fields}
        </Column>
      </DrawerBody>
      <DrawerFooter>
        <div className="flex w-full items-center justify-between gap-inline-md border-t border-border-default pt-inset-md">
          <p aria-live="polite" className="flex min-w-0 flex-col">
            <b className="text-label-lg tabular-nums">
              {total === undefined ? 'ยอดรวม' : `รวม ${baht(total)}`}
            </b>
            <span className="text-body-sm text-text-secondary">
              {total === undefined
                ? 'เลือกวันและแบบที่พักก่อน'
                : booking
                  ? total === booking.total
                    ? 'ยอดเท่าเดิม'
                    : `เดิม ${baht(booking.total)}`
                  : waiveDeposit
                    ? 'ไม่มัดจำ'
                    : `${deposit === 'paid' ? 'รับมัดจำแล้ว' : 'มัดจำ'} ${baht(price?.deposit ?? 0)}`}
              {price?.extraBedPricePending && ' ยังไม่รวมเตียงเสริม'}
            </span>
          </p>
          <Button type="submit" loading={saving}>
            {late
              ? 'ย้ายและยืนยัน'
              : booking
                ? 'บันทึก'
                : deposit === 'hold'
                  ? 'กันวันไว้'
                  : 'บันทึกและจองเลย'}
          </Button>
        </div>
      </DrawerFooter>
      {picking && !wide && (
        <DateDrawer
          range={range}
          booking={booking}
          onClose={() => setPicking(false)}
          onPick={(r) => {
            setRange(r);
            setPicking(false);
          }}
        />
      )}
    </form>
  );
}
