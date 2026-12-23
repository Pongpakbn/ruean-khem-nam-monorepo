import {
  type AdminCalendar,
  addDays,
  addMonths,
  type CalendarNight,
  isWeekendNight,
  nightsOf,
  STATUS_LABEL,
} from '@rkn/shared';
import { longDate, monthName } from '../_lib/format';

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
export const monthRange = (month: string) => ({
  from: month,
  to: addDays(addMonths(month, 1), -1),
});

/** ช่วงคืนที่เลือก รวมคืนสุดท้าย */
export interface NightRange {
  from: string;
  to: string;
}

/** แตะคืนแรกแล้วแตะคืนสุดท้าย ถ้ามีคืนที่เลือกไม่ได้คั่นอยู่ ให้เริ่มนับใหม่จากคืนที่แตะ */
export function pickNight(
  range: NightRange | null,
  night: string,
  selectable: (night: string) => boolean,
): NightRange | null {
  if (range && range.from === range.to) {
    if (night === range.from) return null;
    if (night > range.from && nightsOf(range.from, addDays(night, 1)).every(selectable))
      return { from: range.from, to: night };
  }
  return { from: night, to: night };
}

export function MonthGrid({
  month,
  onMonth,
  calendar,
  today,
  range,
  openId,
  canPick,
  onPick,
}: {
  month: string;
  onMonth: (month: string) => void;
  calendar: AdminCalendar | undefined;
  today: string;
  range: NightRange | null;
  /** การจองที่กำลังเปิดดูอยู่ */
  openId?: string | null;
  canPick: (night: string, taken: CalendarNight | undefined) => boolean;
  onPick: (night: string, taken: CalendarNight | undefined) => void;
}) {
  const taken = new Map(calendar?.nights.map((n) => [n.night, n]));
  const holidays = new Map(calendar?.holidays.map((h) => [h.date, h.name]));
  const { to } = monthRange(month);
  const blanks = new Date(`${month}T00:00:00Z`).getUTCDay();
  const same = (a?: CalendarNight, b?: CalendarNight) =>
    !!a && !!b && a.bookingId === b.bookingId && a.closedReason === b.closedReason;

  return (
    <section className="month" aria-label="ปฏิทิน">
      <header>
        <button type="button" aria-label="เดือนก่อน" onClick={() => onMonth(addMonths(month, -1))}>
          ‹
        </button>
        <h2 aria-live="polite">{monthName(month)}</h2>
        <button type="button" aria-label="เดือนถัดไป" onClick={() => onMonth(addMonths(month, 1))}>
          ›
        </button>
      </header>
      <div className="grid head" aria-hidden="true">
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="grid">
        {nightsOf(month, addDays(to, 1)).map((night, i) => {
          const t = taken.get(night);
          const column = (blanks + i) % 7;
          const joinsLeft = column > 0 && same(taken.get(addDays(night, -1)), t);
          const joinsRight = column < 6 && same(taken.get(addDays(night, 1)), t);
          const holiday = holidays.get(night);
          const text = t?.bookingId ? t.guestName : t?.closedReason;
          const selected = range && night >= range.from && night <= range.to;
          return (
            <button
              key={night}
              type="button"
              style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
              className={[
                'day',
                night < today && 'past',
                night === today && 'today',
                !!openId && t?.bookingId === openId && 'open',
                (isWeekendNight(night) || holiday) && 'peak',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-pressed={!!selected}
              aria-label={[
                longDate(night),
                holiday,
                t ? (t.status ? `${STATUS_LABEL[t.status]} ${text}` : `ปิด ${text}`) : 'ว่าง',
              ]
                .filter(Boolean)
                .join(' ')}
              disabled={!canPick(night, t)}
              onClick={() => onPick(night, t)}
            >
              <b>{Number(night.slice(8))}</b>
              {holiday && <i title={holiday} />}
              {t && (
                <span
                  className={`band ${t.status ?? 'closed'}${joinsLeft ? ' left' : ''}${joinsRight ? ' right' : ''}`}
                >
                  {!joinsLeft && text}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
