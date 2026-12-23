'use client';

import { CalendarIcon } from '@pongpakbn/icons';
import {
  Alert,
  Button,
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  Field,
  Input,
  SectionCard,
  Switch,
  Textarea,
} from '@pongpakbn/ui';
import {
  addDays,
  addMonths,
  type BookingDetail,
  editBookingSchema,
  hasLateMoney,
  newBookingSchema,
  nightsOf,
  type People,
  phoneSchema,
  quote,
  type Rates,
  ratesOf,
  type Settings,
  type Stay,
  todayInThailand,
} from '@rkn/shared';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  messageOf,
  useCalendar,
  useCreateBooking,
  useCustomers,
  useEditBooking,
} from '../_lib/api';
import { baht, monthName, nightsText, shortDate, useNow } from '../_lib/format';
import { monthRange, monthStart, type NightRange, pickNight } from '../_lib/nights';
import { useWide } from '../_lib/useWide';
import { MonthCard, MonthGrid, MonthNav } from './Month';
import { ActionBar, Choices, Column, CountField, done } from './ui';

export type StayDates = Pick<Stay, 'checkIn' | 'checkOut'>;

interface Draft extends Omit<Stay, 'checkIn' | 'checkOut'>, People {
  checkIn: string | null;
  checkOut: string | null;
  guestName: string;
  phone: string;
  note: string;
}

const SOURCES = [
  ['phone', 'โทรหรือแชต'],
  ['walk_in', 'มาที่หน้างาน'],
  ['other', 'อื่น ๆ'],
] as const;

/** เลือกคืนในปฏิทิน เห็นว่าคืนไหนมีคนจองแล้ว */
function useNightPicker(
  range: NightRange | null,
  onRange: (range: NightRange | null) => void,
  booking?: BookingDetail,
) {
  const today = todayInThailand(useNow());
  const [month, setMonth] = useState(monthStart(range?.from ?? today));
  const calendar = useCalendar(addMonths(month, -1), monthRange(addMonths(month, 1)).to);
  // คืนของรายการนี้เองนับว่าว่าง เลื่อนเหลื่อมกันได้
  const nights = calendar.data?.nights.filter((n) => !booking || n.bookingId !== booking.id) ?? [];
  const taken = new Set(nights.map((n) => n.night));
  const staying = booking?.status === 'checked_in';
  const free = (night: string) =>
    !!calendar.data &&
    !taken.has(night) &&
    (night >= today || (staying && night >= (booking?.checkIn ?? night)));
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
    today,
    data: calendar.data && { ...calendar.data, nights },
    press: (night: string) => (free(night) ? () => pick(night) : null),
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
          <MonthNav month={p.month} onMonth={p.setMonth} today={p.today} />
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
        },
  );
  const [source, setSource] = useState<'phone' | 'walk_in' | 'other'>('phone');
  const [waiveDeposit, setWaive] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const create = useCreateBooking();
  const edit = useEditBooking(booking?.id ?? '');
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
  const range = checkIn && checkOut ? { from: checkIn, to: addDays(checkOut, -1) } : null;
  const setRange = (r: NightRange | null) =>
    up({ checkIn: r?.from ?? null, checkOut: r && addDays(r.to, 1) });
  const holidays = useCalendar(checkIn ?? '2000-01-01', checkOut ?? '2000-01-01').data?.holidays;
  const rates: Rates = booking
    ? { ...booking.rates, extraBedPrice: booking.rates.extraBedPrice ?? settings.extraBedPrice }
    : ratesOf(settings);
  const price =
    checkIn && checkOut && (draft.cabin || draft.campGuests > 0)
      ? quote({ ...draft, checkIn, checkOut }, rates, new Set(holidays?.map((h) => h.date)))
      : null;
  const stayKeys = ['checkIn', 'checkOut', 'cabin', 'campGuests', 'extraBeds'] as const;
  const stayChanged = !booking || stayKeys.some((k) => booking[k] !== draft[k]);
  const total = stayChanged ? price?.total : booking.total;
  const people = (draft.adults ?? 0) + (draft.children ?? 0);
  const saving = create.isPending || edit.isPending;

  // พาไปช่องที่ผิด
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (error?.field) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus();
  }, [error]);

  const failed = (e: unknown) =>
    setError({ message: messageOf(e), field: e instanceof ApiError ? e.field : undefined });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!checkIn || !checkOut) return setError({ message: 'เลือกวันก่อน', field: 'checkIn' });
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
    };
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
        {
          onSuccess: (b) => {
            done(waiveDeposit ? 'จองแล้ว' : 'กันวันไว้แล้ว รอมัดจำ');
            onSaved(b);
          },
          onError: failed,
        },
      );
  }

  const wrong = (field: string) => (error?.field === field ? error.message : undefined);
  const dateWrong = wrong('checkIn') ?? wrong('checkOut');
  const general =
    error && !dateWrong && !wrong('guestName') && !wrong('phone') && !wrong('note')
      ? error.message
      : null;
  const dates =
    checkIn && checkOut ? (
      <span className="flex flex-wrap items-baseline gap-x-inline-lg gap-y-stack-xs">
        <span>
          เข้า <b className="text-label-lg">{shortDate(checkIn)}</b>
        </span>
        <span>
          ออก <b className="text-label-lg">{shortDate(checkOut)}</b>
        </span>
        <span className="text-text-secondary">{nightsText(checkIn, checkOut)}</span>
      </span>
    ) : (
      <span className="text-text-secondary">{wide ? 'เลือกคืนในปฏิทินก่อน' : 'ยังไม่ได้เลือกวัน'}</span>
    );
  const history = known && (
    <>
      ลูกค้าเก่า {known.name} เคยมา {known.visits} ครั้ง
      {known.noShows > 0 && ` เคยไม่มา ${known.noShows} ครั้ง`}
      {known.note && ` โน้ต: ${known.note}`}
    </>
  );
  const fields = (
    <>
      <SectionCard
        title="วันเข้าพัก"
        action={
          !wide && (
            <Button variant="secondary" size="sm" onClick={() => setPicking(true)}>
              <CalendarIcon size="sm" />
              {range ? 'เปลี่ยนวัน' : 'เลือกวัน'}
            </Button>
          )
        }
      >
        <div aria-live="polite" className="text-body-md">
          {dates}
        </div>
        {dateWrong && <Alert tone="danger" role="alert" title={dateWrong} />}
      </SectionCard>
      <SectionCard title="พักแบบไหน">
        <Switch
          label="บ้านพัก"
          description={`2 คน คืนละ ${baht(rates.cabinPrice)}`}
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
      </SectionCard>
      <SectionCard
        title="มากี่คน"
        description={people > 0 ? `รวม ${people} คน` : 'ไม่มีผลกับราคา ยังไม่รู้ก็มาใส่ทีหลังได้'}
      >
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
      </SectionCard>
      <SectionCard title="ผู้จอง">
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
      </SectionCard>
      {!booking && (
        <SectionCard title="มัดจำ">
          <Switch
            label="ไม่ต้องมัดจำ"
            description="ลูกค้าประจำหรือคนรู้จัก ยืนยันเลย"
            checked={waiveDeposit}
            onCheckedChange={setWaive}
          />
        </SectionCard>
      )}
      {general && (
        <Alert tone="danger" role="alert" title="ยังไม่ได้บันทึก">
          {general}
        </Alert>
      )}
      <ActionBar
        inDrawer
        title={total === undefined ? 'ยอดรวม' : `รวม ${baht(total)}`}
        hint={
          <>
            {total === undefined
              ? 'เลือกวันและแบบที่พักก่อน'
              : booking
                ? total === booking.total
                  ? 'ยอดเท่าเดิม'
                  : `เดิม ${baht(booking.total)}`
                : waiveDeposit
                  ? 'ไม่มัดจำ'
                  : `มัดจำ ${baht(price?.deposit ?? 0)}`}
            {price?.extraBedPricePending && ' ยังไม่รวมเตียงเสริม'}
          </>
        }
      >
        <Button type="submit" loading={saving}>
          {late ? 'ย้ายและยืนยัน' : booking ? 'บันทึก' : waiveDeposit ? 'จองเลย' : 'กันวันไว้'}
        </Button>
      </ActionBar>
    </>
  );
  return (
    <form ref={form} onSubmit={submit} noValidate>
      <Column>
        {wide && <DateCard range={range} onRange={setRange} booking={booking} />}
        {fields}
      </Column>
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
