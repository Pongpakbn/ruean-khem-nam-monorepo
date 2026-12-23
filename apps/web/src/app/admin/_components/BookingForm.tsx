import {
  addDays,
  addMonths,
  type BookingDetail,
  editBookingSchema,
  isDate,
  newBookingSchema,
  nightsOf,
  phoneSchema,
  quote,
  type Rates,
  ratesOf,
  type Settings,
  type Stay,
  todayInThailand,
} from '@rkn/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import {
  ApiError,
  messageOf,
  useCalendar,
  useCreateBooking,
  useCustomers,
  useEditBooking,
} from '../_lib/api';
import { baht, nightsText, shortDate, useNow } from '../_lib/format';
import { useWide } from '../_lib/useWide';
import { MonthGrid, monthRange, monthStart, type NightRange, pickNight } from './MonthGrid';
import { Choices, ErrorText, Sheet, Stepper, Switch, useToast } from './ui';

interface Draft extends Omit<Stay, 'checkIn' | 'checkOut'> {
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

function DatePicker({
  range,
  onRange,
  booking,
}: {
  range: NightRange | null;
  onRange: (range: NightRange | null) => void;
  booking?: BookingDetail;
}) {
  const today = todayInThailand(useNow());
  const [month, setMonth] = useState(monthStart(range?.from ?? today));
  const calendar = useCalendar(addMonths(month, -1), monthRange(addMonths(month, 1)).to);
  // คืนของรายการนี้เองนับว่าว่าง เลื่อนเหลื่อมกันได้
  const nights = calendar.data?.nights.filter((n) => !booking || n.bookingId !== booking.id);
  const taken = new Set(nights?.map((n) => n.night));
  const staying = booking?.status === 'checked_in';
  const free = (night: string) =>
    !taken.has(night) && (night >= today || (staying && night >= (booking?.checkIn ?? night)));
  const pick = (night: string) => {
    if (!staying || !booking) return onRange(pickNight(range, night, free));
    if (nightsOf(booking.checkIn, addDays(night, 1)).every(free))
      onRange({ from: booking.checkIn, to: night });
  };
  return (
    <>
      <p className="muted">{staying ? 'แตะคืนสุดท้ายที่พัก' : 'แตะคืนแรก ถ้าพักหลายคืนให้แตะคืนสุดท้ายต่อ'}</p>
      <MonthGrid
        month={month}
        onMonth={setMonth}
        calendar={calendar.data && { ...calendar.data, nights: nights ?? [] }}
        today={today}
        range={range}
        canPick={free}
        onPick={pick}
      />
    </>
  );
}

/** มือถือเลือกวันในแผ่นที่เลื่อนขึ้นมา แล้วกดยืนยัน */
function DateSheet({
  start,
  booking,
  onPick,
  onClose,
}: {
  start: NightRange | null;
  booking?: BookingDetail;
  onPick: (range: NightRange) => void;
  onClose: () => void;
}) {
  const [range, setRange] = useState(start);
  return (
    <Sheet title={booking?.status === 'checked_in' ? 'เปลี่ยนวันออก' : 'เลือกวัน'} onClose={onClose}>
      <DatePicker range={range} onRange={setRange} booking={booking} />
      <button
        type="button"
        className="primary"
        disabled={!range}
        onClick={() => range && onPick(range)}
      >
        {range
          ? `เข้า ${shortDate(range.from)} ออก ${shortDate(addDays(range.to, 1))}`
          : 'ยังไม่ได้เลือกวัน'}
      </button>
    </Sheet>
  );
}

export function BookingForm({
  settings,
  booking,
}: {
  settings: Settings;
  booking?: BookingDetail;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [asked] = useState(() => {
    const checkIn = searchParams.get('in') ?? '';
    const checkOut = searchParams.get('out') ?? '';
    const ok = isDate(checkIn) && isDate(checkOut) && checkOut > checkIn;
    return ok ? { checkIn, checkOut } : { checkIn: null, checkOut: null };
  });
  const [draft, setDraft] = useState<Draft>(
    booking ?? {
      ...asked,
      cabin: true,
      campGuests: 0,
      extraBeds: 0,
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
  const toast = useToast();
  const up = (o: Partial<Draft>) => {
    setError(null);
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
  const saving = create.isPending || edit.isPending;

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
          onSuccess: () => {
            toast('บันทึกแล้ว');
            router.replace(`/admin/bookings/${booking.id}`);
          },
          onError: failed,
        },
      );
    else
      create.mutate(
        { ...fields, source, waiveDeposit },
        {
          onSuccess: (b) => {
            toast(waiveDeposit ? 'จองแล้ว' : 'กันวันไว้แล้ว รอมัดจำ');
            router.replace(`/admin/bookings/${b.id}`);
          },
          onError: failed,
        },
      );
  }

  const invalid = (field: string) => (error?.field === field ? true : undefined);
  const dateInvalid = invalid('checkIn') ?? invalid('checkOut');
  const dates =
    checkIn && checkOut ? (
      <>
        <span>
          <small>เข้าพัก</small>
          <b>{shortDate(checkIn)}</b>
        </span>
        <span>
          <small>ออก</small>
          <b>{shortDate(checkOut)}</b>
        </span>
        <span>{nightsText(checkIn, checkOut)}</span>
      </>
    ) : (
      <b>{wide ? 'เลือกวันในปฏิทินก่อน' : 'เลือกวันเข้าพักและวันออก'}</b>
    );
  return (
    <form onSubmit={submit} noValidate className="booking-form">
      {wide && (
        <div className="picker">
          <DatePicker range={range} onRange={setRange} booking={booking} />
        </div>
      )}
      <div className="fields">
        {wide ? (
          <div className="datepick" aria-live="polite" data-invalid={dateInvalid}>
            {dates}
          </div>
        ) : (
          <button
            type="button"
            className="datepick"
            aria-invalid={dateInvalid}
            onClick={() => setPicking(true)}
          >
            {dates}
          </button>
        )}
        <fieldset className="group">
          <legend>พักแบบไหน</legend>
          <Switch
            label="บ้านพัก"
            hint={`2 คน คืนละ ${baht(rates.cabinPrice)}`}
            checked={draft.cabin}
            onChange={(cabin) => up({ cabin })}
          />
          {draft.cabin && (
            <Stepper
              label="เตียงเสริม"
              hint={
                rates.extraBedPrice === null
                  ? 'ยังไม่ได้ตั้งราคา'
                  : `เตียงละ ${baht(rates.extraBedPrice)}`
              }
              value={draft.extraBeds}
              max={settings.extraBedCount ?? 20}
              onChange={(extraBeds) => up({ extraBeds })}
            />
          )}
          <Stepper
            label="คนกางเต็นท์"
            hint={`คนละ ${baht(rates.campPrice)}`}
            value={draft.campGuests}
            max={settings.campMaxGuests ?? 200}
            onChange={(campGuests) => up({ campGuests })}
          />
        </fieldset>
        <fieldset className="group who">
          <legend>ผู้จอง</legend>
          <label className="field">
            ชื่อ
            <input
              value={draft.guestName}
              maxLength={100}
              autoComplete="off"
              aria-invalid={invalid('guestName')}
              onChange={(e) => up({ guestName: e.target.value })}
            />
          </label>
          <label className="field">
            เบอร์โทร
            <input
              type="tel"
              value={draft.phone}
              autoComplete="off"
              aria-invalid={invalid('phone')}
              onChange={(e) => up({ phone: e.target.value })}
            />
            {known && (
              <small>
                ลูกค้าเก่า {known.name} เคยมา {known.visits} ครั้ง
                {known.noShows > 0 && ` เคยไม่มา ${known.noShows} ครั้ง`}
                {known.note && ` โน้ต: ${known.note}`}
              </small>
            )}
          </label>
          <label className="field">
            โน้ต
            <textarea
              rows={2}
              maxLength={1000}
              placeholder="เช่น มาถึงค่ำ มีเด็กเล็ก"
              value={draft.note}
              onChange={(e) => up({ note: e.target.value })}
            />
          </label>
          {!booking && (
            <Choices label="จองมาทางไหน" options={SOURCES} value={source} onChange={setSource} />
          )}
        </fieldset>
        {!booking && (
          <fieldset className="group">
            <legend>มัดจำ</legend>
            <Switch
              label="ไม่ต้องมัดจำ"
              hint="ลูกค้าประจำหรือคนรู้จัก ยืนยันเลย"
              checked={waiveDeposit}
              onChange={setWaive}
            />
          </fieldset>
        )}
        <ErrorText>{error?.message}</ErrorText>
        <div className="actionbar">
          <p>
            <b>{total === undefined ? 'ยอดรวม' : `รวม ${baht(total)}`}</b>
            <small>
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
            </small>
          </p>
          <button type="submit" className="primary" disabled={saving}>
            {saving ? 'กำลังบันทึก' : booking ? 'บันทึก' : waiveDeposit ? 'จองเลย' : 'กันวันไว้'}
          </button>
        </div>
      </div>
      {picking && !wide && (
        <DateSheet
          start={range}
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
