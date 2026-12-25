'use client';

import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from '@pongpakbn/icons';
import { Alert, Button, cn, IconButton, Select } from '@pongpakbn/ui';
import {
  type AdminCalendar,
  addDays,
  addMonths,
  type CalendarNight,
  isWeekendNight,
  type NightRange,
  nightsOf,
  STATUS_LABEL,
} from '@rkn/shared';
import type { UseQueryResult } from '@tanstack/react-query';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { countPeople, describeStay, longDate, monthName, monthOnly } from '../_lib/format';
import { monthInYear, monthRange, monthStart, monthsFrom } from '../_lib/nights';
import { BLOCK_OF, CLOSED_BLOCK, toneOf } from '../_lib/statusLook';
import { Panel } from './ui';

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const FRIDAY = WEEKDAYS.indexOf('ศ');

const PICKED = 'border border-action-primary-default bg-surface-card text-text-primary';
/** คืนศุกร์ เสาร์ และวันหยุด รองพื้นให้เห็นว่าเป็นคืนที่คนอยากมา */
const PEAK = 'bg-background-subtle';

/** สีของคืนที่ไม่ว่าง */
const nightLook = ({ status }: CalendarNight) => (status ? BLOCK_OF[toneOf(status)] : CLOSED_BLOCK);

const LEGEND = [
  ['รอมัดจำ', BLOCK_OF.waiting],
  ['จองแล้ว', BLOCK_OF.booked],
  ['เข้าพัก', BLOCK_OF.staying],
  ['ออกแล้ว', BLOCK_OF.done],
  ['ปิด', CLOSED_BLOCK],
  ['คืนศุกร์ เสาร์ หรือวันหยุด', `border border-border-default ${PEAK}`],
] as const;

export function MonthNav({
  month,
  onMonth,
  today,
  first,
  last,
}: {
  month: string;
  onMonth: (month: string) => void;
  today: string;
  /** เดือนแรกและเดือนสุดท้ายที่เลื่อนไปได้ */
  first?: string;
  last?: string;
}) {
  const now = monthStart(today);
  return (
    <div className="flex items-center gap-inline-xs">
      {month !== now && (
        <Button variant="ghost" size="sm" onClick={() => onMonth(now)}>
          เดือนนี้
        </Button>
      )}
      <IconButton
        size="sm"
        label="เดือนก่อน"
        icon={<ChevronLeftIcon />}
        disabled={!!first && month <= first}
        onClick={() => onMonth(addMonths(month, -1))}
      />
      <IconButton
        size="sm"
        label="เดือนถัดไป"
        icon={<ChevronRightIcon />}
        disabled={!!last && month >= last}
        onClick={() => onMonth(addMonths(month, 1))}
      />
    </div>
  );
}

/** เลือกเดือนแบบเดียวกันทุกหน้า months กับ month เป็น YYYY-MM */
export function MonthSelect({
  month,
  months,
  onMonth,
}: {
  month: string;
  months: string[];
  onMonth: (month: string) => void;
}) {
  const year = month.slice(0, 4);
  const inYear = months.filter((m) => m.startsWith(year)).sort();
  const years = [...new Set(months.map((m) => m.slice(0, 4)))].sort().reverse();
  return (
    <div className="flex items-center gap-inline-xs">
      <Select
        aria-label="เดือน"
        className="w-36"
        value={month}
        onValueChange={onMonth}
        options={inYear.map((m) => ({ value: m, label: monthOnly(`${m}-01`) }))}
      />
      <Select
        aria-label="ปี"
        className="w-24"
        value={year}
        onValueChange={(y) => onMonth(monthInYear(months, y, month))}
        options={years.map((y) => ({ value: y, label: String(Number(y) + 543) }))}
      />
    </div>
  );
}

export interface MonthGridProps {
  month: string;
  calendar: AdminCalendar | undefined;
  loading?: boolean;
  today: string;
  /** กดคืนนั้นแล้วไปไหนหรือทำอะไร null คือกดไม่ได้ */
  press: (night: string, taken: CalendarNight | undefined) => string | (() => void) | null;
  range?: NightRange | null;
  /** การจองที่กำลังเปิดดูอยู่ */
  openId?: string | null;
  /** จอคอมบอกจำนวนคนและที่พักใต้ชื่อด้วย */
  detailed?: boolean;
}

interface Band {
  first: number;
  length: number;
  look: string;
  text: string;
  detail?: string;
}

function stayText({ stay }: CalendarNight): string {
  if (!stay) return '';
  const { total } = countPeople([stay]);
  return total > 0 ? `${total} คน ${describeStay(stay)}` : describeStay(stay);
}

/** ทั้งเดือน คืนติดกันของกลุ่มเดียวกันเป็นแถบเดียว */
export function MonthGrid({
  month,
  calendar,
  loading = false,
  today,
  press,
  range,
  openId,
  detailed = false,
}: MonthGridProps) {
  const taken = new Map(calendar?.nights.map((n) => [n.night, n]));
  const holidays = new Map(calendar?.holidays.map((h) => [h.date, h.name]));
  const { from, to } = monthRange(month);
  const blanks = new Date(`${month}T00:00:00Z`).getUTCDay();
  const nights = nightsOf(from, addDays(to, 1));
  const picked = (night: string) => !!range && night >= range.from && night <= range.to;
  const place = (i: number) => ({
    gridRow: Math.floor((blanks + i) / 7) + 1,
    gridColumnStart: ((blanks + i) % 7) + 1,
  });

  const bands: Band[] = [];
  let previous = '';
  nights.forEach((date, i) => {
    const t = taken.get(date);
    const free = !t && picked(date);
    const key = t ? `${t.bookingId}/${t.closedReason}` : free ? 'picked' : '';
    const last = bands.at(-1);
    // ขึ้นสัปดาห์ใหม่แล้วเริ่มแถบใหม่
    if (key && key === previous && last && (blanks + i) % 7 > 0) last.length++;
    else if (t)
      bands.push({
        first: i,
        length: 1,
        look: nightLook(t),
        text: t.guestName ?? t.closedReason ?? '',
        detail: detailed ? stayText(t) : undefined,
      });
    else if (free) bands.push({ first: i, length: 1, look: PICKED, text: 'เลือกไว้' });
    previous = key;
  });

  return (
    <div>
      <div aria-hidden="true" className="grid grid-cols-7 text-label-sm text-text-secondary">
        {WEEKDAYS.map((d, i) => (
          <span
            key={d}
            className={cn(
              'px-inset-xs pb-inset-xs',
              i >= FRIDAY && 'text-feedback-warning-foreground',
            )}
          >
            <span className="block w-icon-lg text-center">{d}</span>
          </span>
        ))}
      </div>
      <ul
        aria-label={`ปฏิทิน ${monthName(month)}`}
        aria-busy={loading}
        className="grid grid-cols-7 border-b border-l border-border-subtle"
      >
        {WEEKDAYS.slice(0, blanks).map((d, i) => (
          <li
            key={d}
            aria-hidden="true"
            style={{ gridRow: 1, gridColumnStart: i + 1 }}
            className="border-t border-r border-border-subtle bg-background-subtle"
          />
        ))}
        {nights.map((night, i) => {
          const t = taken.get(night);
          const holiday = holidays.get(night);
          const text = t?.bookingId ? t.guestName : t?.closedReason;
          const action = press(night, t);
          const on = picked(night) || (!!openId && t?.bookingId === openId);
          const cell = cn(
            'block aspect-[3/4] w-full border-t border-r border-border-subtle py-inset-xs text-start align-top sm:aspect-[4/3]',
            (holiday || isWeekendNight(night)) && PEAK,
            // จอกว้างใช้ความสูงคงที่ ไม่งั้นช่องสูงตามความกว้างจนเห็นไม่ครบเดือนในจอเดียว
            detailed && 'lg:aspect-auto lg:h-24',
            action &&
              'wds-focus-ring transition-colors duration-fast hover:bg-interactive-hover active:bg-interactive-pressed',
            on && 'bg-interactive-selected',
          );
          const body = (
            <span className="flex h-full min-w-0 items-start">
              <span className="flex min-w-0 items-center gap-inline-xs px-inset-xs text-caption text-text-secondary">
                <span
                  className={cn(
                    'flex size-icon-lg shrink-0 items-center justify-center rounded-pill text-label-md tabular-nums',
                    // สีแบบปิดใช้งานจางจนอ่านไม่ออกในโหมดมืด
                    night >= today ? 'text-text-primary' : 'text-text-muted',
                    night === today && 'bg-action-primary-default text-action-primary-foreground',
                  )}
                >
                  {Number(night.slice(8))}
                </span>
                {holiday && (
                  <span className="hidden truncate text-feedback-warning-foreground sm:block">
                    {holiday}
                  </span>
                )}
              </span>
            </span>
          );
          const label = [
            longDate(night),
            holiday,
            t ? (t.status ? `${STATUS_LABEL[t.status]} ${text}` : `ปิด ${text}`) : 'ว่าง',
            t && detailed && stayText(t),
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <li key={night} style={place(i)}>
              {typeof action === 'string' ? (
                <Link href={action} aria-label={label} className={cell}>
                  {body}
                </Link>
              ) : action ? (
                <button
                  type="button"
                  aria-label={label}
                  aria-pressed={on}
                  onClick={action}
                  className={cell}
                >
                  {body}
                </button>
              ) : (
                <div className={cell}>{body}</div>
              )}
            </li>
          );
        })}
        {bands.map(({ first, length, look, text, detail }) => (
          <li
            key={first}
            aria-hidden="true"
            style={{ ...place(first), gridColumnEnd: `span ${length}` }}
            className={cn(
              'pointer-events-none mx-inset-xs mt-inset-xl flex min-h-icon-lg min-w-0 flex-col justify-center self-start rounded-control-sm px-inset-xs text-label-sm',
              detail && 'lg:p-inset-xs',
              look,
            )}
          >
            <span className="truncate">{text}</span>
            {detail && <span className="truncate text-caption max-lg:hidden">{detail}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export const MonthLegend = () => (
  <ul
    aria-label="ความหมายของสี"
    className="flex flex-wrap gap-x-inline-lg gap-y-stack-xs text-body-sm text-text-secondary"
  >
    {LEGEND.map(([text, look]) => (
      <li key={text} className="flex items-center gap-inline-xs">
        <span aria-hidden="true" className={cn('size-icon-sm rounded-control-sm', look)} />
        {text}
      </li>
    ))}
  </ul>
);

/** ย้อนหลัง 1 ปี (หรือเท่าที่ from กำหนด) ล่วงหน้า 1 ปีครึ่ง และต้องมีเดือนที่ดูอยู่ด้วยถ้าเลื่อนออกไปไกลกว่านั้น */
function monthChoices(month: string, today: string, from?: string) {
  const shown = month.slice(0, 7);
  const now = monthStart(today);
  const first = [(from ?? addMonths(now, -12)).slice(0, 7), shown].sort()[0] as string;
  const last = [addMonths(now, 18).slice(0, 7), shown].sort()[1] as string;
  return monthsFrom(first, last).reverse();
}

export function MonthCard({
  calendar,
  data = calendar.data,
  onMonth,
  hint,
  summary,
  first,
  ...grid
}: Omit<MonthGridProps, 'calendar' | 'loading'> & {
  /** เดือนแรกที่เลือกได้ ไม่ใส่คือย้อนดูได้ 1 ปี */
  first?: string;
  calendar: UseQueryResult<AdminCalendar>;
  /** ข้อมูลที่กรองแล้ว ถ้าต่างจากที่โหลดมา */
  data?: AdminCalendar;
  onMonth: (month: string) => void;
  hint?: string;
  summary?: ReactNode;
}) {
  return (
    <Panel
      // จอมือถือซ่อนไอคอน ไม่อย่างนั้นช่องเดือนกับปีตกลงบรรทัดใหม่ ทิ้งไอคอนไว้บรรทัดเดียว
      icon={<CalendarIcon className="max-sm:hidden" />}
      title={
        <MonthSelect
          month={grid.month.slice(0, 7)}
          months={monthChoices(grid.month, grid.today, first)}
          onMonth={(m) => onMonth(`${m}-01`)}
        />
      }
      hint={hint}
      action={<MonthNav month={grid.month} onMonth={onMonth} today={grid.today} first={first} />}
    >
      {calendar.isError && (
        <Alert
          tone="danger"
          role="alert"
          title="โหลดปฏิทินไม่ได้"
          action={
            <Button variant="secondary" size="sm" onClick={() => void calendar.refetch()}>
              ลองใหม่
            </Button>
          }
        >
          {calendar.error.message}
        </Alert>
      )}
      {summary}
      <MonthGrid
        {...grid}
        calendar={data}
        loading={calendar.isPending || calendar.isPlaceholderData}
      />
      <MonthLegend />
    </Panel>
  );
}
