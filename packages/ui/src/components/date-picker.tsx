'use client';
// DatePicker / DateRangePicker / Calendar — contract: docs/architecture/05 §DatePicker.
//   - Values are ISO strings ("2026-11-16"). In Thai the user sees and types พ.ศ. (2569); the
//     value and onValueChange always carry the Gregorian ISO date.
//   - The text field is the primary input (typing works, Thai digits accepted); the calendar is a
//     helper. Desktop: popover. Mobile (≤ 40rem): bottom sheet.
//   - Calendar is an ARIA grid: arrows move by day/week, Home/End by week edge, PageUp/PageDown by
//     month (Shift = year), Enter/Space selects, Esc closes.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useWdsI18n, type WdsLang } from '../i18n/provider.tsx';
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from '../icons/index.ts';
import { cn } from '../lib/cn.ts';
import { Button } from './button.tsx';
import {
  addDays,
  addMonths,
  compare,
  daysInMonth,
  formatInput,
  fullDate,
  monthTitle,
  parseInput,
  parseISO,
  parseMonthOrISO,
  todayISO,
  toISO,
  weekday,
  weekdayNames,
  type YMD,
} from './date-utils.ts';
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from './dialog.tsx';
import { useField } from './field.tsx';
import { Input } from './input.tsx';
import { Popover, PopoverContent, PopoverTrigger } from './popover.tsx';

function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 40rem)');
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);
  return mobile;
}

// ---------------------------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------------------------
export interface CalendarProps {
  /** Selected date (single) — ISO. */
  value?: string | null;
  /** Selected range — ISO. Start-only while the user is choosing the end. */
  range?: { start: string | null; end: string | null };
  onSelect: (iso: string) => void;
  min?: string;
  max?: string;
  /** Month shown first (default: selected date or today). */
  defaultMonth?: string;
  className?: string;
  /** Focus the grid on mount (when it opens in a popover). */
  autoFocus?: boolean;
  /** Always draw six week rows, so the calendar keeps its height from month to month (a popover does not jump). */
  fixedWeeks?: boolean;
}

export function Calendar({
  value,
  range,
  onSelect,
  min,
  max,
  defaultMonth,
  className,
  autoFocus,
  fixedWeeks,
}: CalendarProps) {
  const { lang, t } = useWdsI18n();
  const gridId = useId();
  const minYmd = parseISO(min);
  const maxYmd = parseISO(max);
  const clamp = (v: YMD): YMD => {
    const iso = toISO(v);
    if (minYmd && min && compare(iso, min) < 0) return minYmd;
    if (maxYmd && max && compare(iso, max) > 0) return maxYmd;
    return v;
  };

  const initial = clamp(
    parseISO(value) ??
      parseISO(range?.start) ??
      parseMonthOrISO(defaultMonth) ??
      parseISO(todayISO())!,
  );
  const [focus, setFocus] = useState<YMD>(initial);
  const hasFocus = useRef(false);
  const moveFocus = useRef(false);
  const weekStart = lang === 'th' ? 0 : 1;
  const names = weekdayNames(lang, weekStart);
  const today = todayISO();

  // Follow external value changes without stealing focus.
  const lastValue = useRef(value);
  useEffect(() => {
    if (value !== lastValue.current) {
      lastValue.current = value;
      const parsed = parseISO(value);
      if (parsed) setFocus(clamp(parsed));
    }
  }, [value, min, max]);

  const weeks = useMemo(() => {
    const first: YMD = { y: focus.y, m: focus.m, d: 1 };
    const lead = (weekday(first) - weekStart + 7) % 7;
    const total = fixedWeeks ? 42 : Math.ceil((lead + daysInMonth(focus.y, focus.m)) / 7) * 7;
    const days = Array.from({ length: total }, (_, i) => addDays(first, i - lead));
    return Array.from({ length: total / 7 }, (_, w) => days.slice(w * 7, w * 7 + 7));
  }, [focus.y, focus.m, weekStart, fixedWeeks]);

  const disabled = (iso: string) =>
    Boolean((min && compare(iso, min) < 0) || (max && compare(iso, max) > 0));

  // Move DOM focus to the focused day on initial autoFocus mount or after keyboard navigation in the grid.
  const gridRef = useRef<HTMLTableElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      if (autoFocus)
        gridRef.current?.querySelector<HTMLElement>(`[data-iso="${toISO(focus)}"]`)?.focus();
      return;
    }
    if (moveFocus.current || hasFocus.current) {
      moveFocus.current = false;
      gridRef.current?.querySelector<HTMLElement>(`[data-iso="${toISO(focus)}"]`)?.focus();
    }
  }, [focus, autoFocus]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step: Record<string, YMD | undefined> = {
      ArrowLeft: addDays(focus, -1),
      ArrowRight: addDays(focus, 1),
      ArrowUp: addDays(focus, -7),
      ArrowDown: addDays(focus, 7),
      Home: addDays(focus, -((weekday(focus) - weekStart + 7) % 7)),
      End: addDays(focus, 6 - ((weekday(focus) - weekStart + 7) % 7)),
      PageUp: addMonths(focus, e.shiftKey ? -12 : -1),
      PageDown: addMonths(focus, e.shiftKey ? 12 : 1),
    };
    const next = step[e.key];
    if (next) {
      e.preventDefault();
      moveFocus.current = true;
      setFocus(clamp(next));
    }
  };

  const inRange = (iso: string) =>
    range?.start && range.end && compare(iso, range.start) >= 0 && compare(iso, range.end) <= 0;
  const title = monthTitle(focus, lang);

  return (
    <div data-slot="calendar" className={cn('flex w-full flex-col gap-stack-sm', className)}>
      <div className="flex items-center justify-between gap-inline-sm">
        <Button
          variant="ghost"
          size="sm"
          aria-label={t.previousMonth}
          onClick={() => setFocus(clamp(addMonths(focus, -1)))}
        >
          <ChevronLeftIcon size="sm" />
        </Button>
        <h3 id={`${gridId}-title`} aria-live="polite" className="text-label-lg text-text-primary">
          {title}
        </h3>
        <Button
          variant="ghost"
          size="sm"
          aria-label={t.nextMonth}
          onClick={() => setFocus(clamp(addMonths(focus, 1)))}
        >
          <ChevronRightIcon size="sm" />
        </Button>
      </div>
      <table
        ref={gridRef}
        role="grid"
        aria-labelledby={`${gridId}-title`}
        onKeyDown={onKeyDown}
        onFocus={() => {
          hasFocus.current = true;
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hasFocus.current = false;
        }}
        className="w-full border-collapse"
      >
        <thead>
          <tr>
            {names.map((n) => (
              <th
                key={n.long}
                scope="col"
                abbr={n.long}
                className="py-inset-xs text-center text-label-sm text-text-secondary"
              >
                {n.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={toISO(week[0]!)}>
              {week.map((day) => {
                const iso = toISO(day);
                const outside = day.m !== focus.m;
                const selected = iso === value || iso === range?.start || iso === range?.end;
                const isFocus = iso === toISO(focus);
                const off = disabled(iso);
                return (
                  <td
                    key={iso}
                    role="gridcell"
                    aria-selected={selected || undefined}
                    className={cn(
                      'p-0 text-center',
                      inRange(iso) && !selected && 'bg-interactive-selected',
                    )}
                  >
                    <button
                      type="button"
                      data-iso={iso}
                      tabIndex={isFocus ? 0 : -1}
                      disabled={off}
                      aria-label={fullDate(day, lang)}
                      aria-current={iso === today ? 'date' : undefined}
                      onClick={() => {
                        setFocus(day);
                        onSelect(iso);
                      }}
                      className={cn(
                        'wds-focus-ring mx-auto flex size-control-md items-center justify-center rounded-control-md text-body-md tabular-nums pointer-coarse:size-touch-target',
                        'hover:bg-interactive-hover disabled:cursor-not-allowed disabled:text-disabled-foreground',
                        outside && 'text-text-muted',
                        iso === today && !selected && 'border border-border-strong',
                        selected &&
                          'bg-interactive-selected-foreground text-text-inverse hover:bg-interactive-selected-foreground',
                      )}
                    >
                      {day.d}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Typed input with commit-on-blur
// ---------------------------------------------------------------------------------------------
function useDateText(
  iso: string | null | undefined,
  lang: WdsLang,
  min: string | undefined,
  max: string | undefined,
  commit: (iso: string | null) => void,
) {
  const [text, setText] = useState(() => formatInput(iso ?? null, lang));
  const [bad, setBad] = useState(false);
  const editing = useRef(false);
  // Follow external changes (calendar pick, reset, language switch) unless the user is mid-typing.
  useEffect(() => {
    if (!editing.current) {
      setText(formatInput(iso ?? null, lang));
      setBad(false);
    }
  }, [iso, lang]);

  const finish = () => {
    editing.current = false;
    if (!text.trim()) {
      setBad(false);
      commit(null);
      return;
    }
    const parsed = parseInput(text);
    const out = !parsed || (min && compare(parsed, min) < 0) || (max && compare(parsed, max) > 0);
    if (out) {
      setBad(true);
      return;
    }
    setBad(false);
    setText(formatInput(parsed, lang));
    commit(parsed);
  };
  const sync = (nextIso: string | null) => {
    editing.current = false;
    setBad(false);
    setText(formatInput(nextIso, lang));
  };
  return {
    text,
    bad,
    sync,
    onChange: (v: string) => {
      editing.current = true;
      setText(v);
      setBad(false);
    },
    onBlur: finish,
    onEnter: finish,
  };
}

interface CommonProps {
  /** Keep the calendar six weeks tall in every month. */
  fixedWeeks?: boolean;
  min?: string;
  max?: string;
  invalid?: boolean;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  className?: string;
  'aria-label'?: string;
}

function Surface({
  open,
  onOpenChange,
  trigger,
  children,
  title,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  trigger: React.ReactNode;
  children: React.ReactNode;
  title: string;
}) {
  const mobile = useIsMobile();
  if (mobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerTrigger asChild>{trigger}</DrawerTrigger>
        <DrawerContent side="bottom" hideCloseButton aria-describedby={undefined}>
          <DrawerTitle className="sr-only">{title}</DrawerTitle>
          {children}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="end" aria-label={title} className="w-auto">
        {children}
      </PopoverContent>
    </Popover>
  );
}

// ---------------------------------------------------------------------------------------------
// DatePicker
// ---------------------------------------------------------------------------------------------
export interface DatePickerProps extends CommonProps {
  /** ISO date ("2026-11-16") or null. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
}

export function DatePicker({
  value,
  defaultValue = null,
  onValueChange,
  min,
  max,
  fixedWeeks,
  invalid,
  disabled,
  required,
  name,
  id,
  className,
  ...aria
}: DatePickerProps) {
  const { lang, t } = useWdsI18n();
  const field = useField();
  const auto = useId();
  const [inner, setInner] = useState<string | null>(defaultValue);
  const current = value !== undefined ? value : inner;
  const [open, setOpen] = useState(false);
  const set = (v: string | null) => {
    if (value === undefined) setInner(v);
    onValueChange?.(v);
  };
  const input = useDateText(current, lang, min, max, set);
  const errId = `${id ?? field?.id ?? auto}-date-error`;

  return (
    <div className={cn('flex flex-col gap-stack-xs', className)}>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        placeholder={t.dateFormatHint}
        aria-label={aria['aria-label']}
        value={input.text}
        invalid={invalid || input.bad}
        describedBy={input.bad ? errId : undefined}
        disabled={disabled}
        required={required}
        onChange={(e) => input.onChange(e.target.value)}
        onBlur={input.onBlur}
        onKeyDown={(e) => {
          if (e.key === 'Enter') input.onEnter();
        }}
        suffix={
          <Surface
            open={open}
            onOpenChange={setOpen}
            title={t.chooseDate}
            trigger={
              <button
                type="button"
                disabled={disabled ?? field?.disabled}
                aria-label={t.openCalendar}
                className="wds-focus-ring -me-(--wds-space-inline-xs) flex size-control-sm items-center justify-center rounded-control-sm text-text-secondary hover:text-text-primary pointer-coarse:size-touch-target"
              >
                <CalendarIcon size="sm" />
              </button>
            }
          >
            <Calendar
              value={current}
              min={min}
              max={max}
              fixedWeeks={fixedWeeks}
              autoFocus
              onSelect={(iso) => {
                set(iso);
                input.sync(iso);
                setOpen(false);
              }}
            />
          </Surface>
        }
      />
      {input.bad && (
        <p id={errId} role="alert" className="text-caption text-feedback-danger-foreground">
          {t.dateInvalid}
        </p>
      )}
      {name && <input type="hidden" name={name} value={current ?? ''} />}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// DateRangePicker
// ---------------------------------------------------------------------------------------------
export interface DateRange {
  start: string | null;
  end: string | null;
}
export interface DateRangePickerProps extends Omit<CommonProps, 'aria-label'> {
  value?: DateRange;
  defaultValue?: DateRange;
  onValueChange?: (value: DateRange) => void;
  startLabel?: string;
  endLabel?: string;
}

export function DateRangePicker({
  value,
  defaultValue = { start: null, end: null },
  onValueChange,
  min,
  max,
  fixedWeeks,
  invalid,
  disabled,
  required,
  name,
  id,
  className,
  startLabel,
  endLabel,
}: DateRangePickerProps) {
  const { lang, t } = useWdsI18n();
  const field = useField();
  const auto = useId();
  const baseId = id ?? field?.id ?? auto;
  const isInvalid = invalid ?? field?.invalid ?? false;
  const isDisabled = disabled ?? field?.disabled ?? false;
  const isRequired = required ?? field?.required ?? false;
  const errId = `${baseId}-date-error`;

  const [inner, setInner] = useState<DateRange>(defaultValue);
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState<'start' | 'end'>('start');
  const set = (r: DateRange) => {
    if (value === undefined) setInner(r);
    onValueChange?.(r);
  };

  // Typing a start after the end (or an end before the start) swaps them rather than erroring.
  const normalize = (r: DateRange): DateRange =>
    r.start && r.end && compare(r.start, r.end) > 0 ? { start: r.end, end: r.start } : r;
  const start = useDateText(current.start, lang, min, max, (v) =>
    set(normalize({ ...current, start: v })),
  );
  const end = useDateText(current.end, lang, min, max, (v) =>
    set(normalize({ ...current, end: v })),
  );

  const choose = (iso: string) => {
    if (picking === 'start') {
      const next = { start: iso, end: null };
      set(next);
      start.sync(next.start);
      end.sync(next.end);
      setPicking('end');
    } else {
      const next = normalize({ start: current.start, end: iso });
      set(next);
      start.sync(next.start);
      end.sync(next.end);
      setPicking('start');
      setOpen(false);
    }
  };

  return (
    <div
      role="group"
      aria-label={`${startLabel ?? t.startDate} – ${endLabel ?? t.endDate}`}
      className={cn('flex flex-wrap items-center gap-inline-sm', className)}
    >
      <Input
        id={baseId}
        inputMode="numeric"
        autoComplete="off"
        aria-label={startLabel ?? t.startDate}
        placeholder={t.dateFormatHint}
        value={start.text}
        invalid={isInvalid || start.bad}
        describedBy={start.bad ? errId : undefined}
        disabled={isDisabled}
        required={isRequired}
        className="w-auto flex-1"
        onChange={(e) => start.onChange(e.target.value)}
        onBlur={start.onBlur}
        onKeyDown={(e) => {
          if (e.key === 'Enter') start.onEnter();
        }}
      />
      <span aria-hidden="true" className="text-text-secondary">
        –
      </span>
      <Input
        id={`${baseId}-end`}
        inputMode="numeric"
        autoComplete="off"
        aria-label={endLabel ?? t.endDate}
        placeholder={t.dateFormatHint}
        value={end.text}
        invalid={isInvalid || end.bad}
        describedBy={end.bad ? errId : undefined}
        disabled={isDisabled}
        required={isRequired}
        className="w-auto flex-1"
        onChange={(e) => end.onChange(e.target.value)}
        onBlur={end.onBlur}
        onKeyDown={(e) => {
          if (e.key === 'Enter') end.onEnter();
        }}
        suffix={
          <Surface
            open={open}
            onOpenChange={(o) => {
              setOpen(o);
              if (o) setPicking('start');
            }}
            title={t.chooseDate}
            trigger={
              <button
                type="button"
                disabled={isDisabled}
                aria-label={t.openCalendar}
                className="wds-focus-ring -me-(--wds-space-inline-xs) flex size-control-sm items-center justify-center rounded-control-sm text-text-secondary hover:text-text-primary pointer-coarse:size-touch-target"
              >
                <CalendarIcon size="sm" />
              </button>
            }
          >
            <Calendar
              range={current}
              min={min}
              max={max}
              fixedWeeks={fixedWeeks}
              autoFocus
              onSelect={choose}
            />
          </Surface>
        }
      />
      {(start.bad || end.bad) && (
        <p id={errId} role="alert" className="w-full text-caption text-feedback-danger-foreground">
          {t.dateInvalid}
        </p>
      )}
      {name && (
        <>
          <input type="hidden" name={`${name}-start`} value={current.start ?? ''} />
          <input type="hidden" name={`${name}-end`} value={current.end ?? ''} />
        </>
      )}
    </div>
  );
}
