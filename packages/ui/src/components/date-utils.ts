// Date helpers for DatePicker. Values are ISO calendar dates ("2026-11-16") everywhere in state
// and APIs; the Buddhist Era (พ.ศ. = ค.ศ. + 543) exists only in what the user sees and types.
// Everything is computed in UTC so the user's timezone/DST can never shift a calendar date.
import type { WdsLang } from '../i18n/provider.tsx';

export interface YMD {
  y: number;
  m: number;
  d: number;
}

export const BE_OFFSET = 543;
const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export const toISO = ({ y, m, d }: YMD) => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function parseISO(s: string | null | undefined): YMD | null {
  const match = s?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const ymd = { y: +match[1]!, m: +match[2]!, d: +match[3]! };
  return ymd.m >= 1 && ymd.m <= 12 && ymd.d >= 1 && ymd.d <= daysInMonth(ymd.y, ymd.m) ? ymd : null;
}

/** Accepts a full ISO date ("2026-11-16") or an ISO year-month ("2026-11" -> day 1). */
export function parseMonthOrISO(s: string | null | undefined): YMD | null {
  const full = parseISO(s);
  if (full) return full;
  const match = s?.match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const y = +match[1]!;
  const m = +match[2]!;
  return m >= 1 && m <= 12 ? { y, m, d: 1 } : null;
}

export const addDays = ({ y, m, d }: YMD, n: number): YMD => {
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};

export const addMonths = ({ y, m, d }: YMD, n: number): YMD => {
  const idx = y * 12 + (m - 1) + n;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  return { y: ny, m: nm, d: Math.min(d, daysInMonth(ny, nm)) };
};

export const weekday = ({ y, m, d }: YMD) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
export const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function todayISO(): string {
  const n = new Date();
  return toISO({ y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() });
}

/** Displayed year: พ.ศ. for Thai, ค.ศ. for English. */
export const displayYear = (y: number, lang: WdsLang) => (lang === 'th' ? y + BE_OFFSET : y);

/** "16/11/2569" (th) or "16/11/2026" (en) — the format the user types. */
export function formatInput(iso: string | null, lang: WdsLang): string {
  const v = parseISO(iso);
  return v ? `${pad(v.d)}/${pad(v.m)}/${pad(displayYear(v.y, lang), 4)}` : '';
}

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
const asciiDigits = (s: string) => s.replace(/[๐-๙]/g, (c) => String(THAI_DIGITS.indexOf(c)));

/**
 * Parse what a person typed. Accepts / - . or space separators and Thai digits.
 * A 4-digit year ≥ 2400 is read as พ.ศ. in either language (nobody means year 2400 CE); otherwise
 * it is ค.ศ. Two-digit years are rejected: too ambiguous between eras.
 */
export function parseInput(text: string): string | null {
  const match = asciiDigits(text.trim()).match(/^(\d{1,2})[\s/.-]+(\d{1,2})[\s/.-]+(\d{4})$/);
  if (!match) return null;
  const d = Number(match[1]);
  const m = Number(match[2]);
  const yRaw = Number(match[3]);
  const y = yRaw >= 2400 ? yRaw - BE_OFFSET : yRaw;
  const ymd = { y, m, d };
  return parseISO(toISO(ymd)) ? toISO(ymd) : null;
}

const intlLocale = (lang: WdsLang) => (lang === 'th' ? 'th-TH-u-ca-buddhist' : 'en-GB');

export const monthTitle = (ymd: YMD, lang: WdsLang) =>
  new Intl.DateTimeFormat(intlLocale(lang), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(Date.UTC(ymd.y, ymd.m - 1, 1));

export const fullDate = (ymd: YMD, lang: WdsLang) =>
  new Intl.DateTimeFormat(intlLocale(lang), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(Date.UTC(ymd.y, ymd.m - 1, ymd.d));

/** Short weekday names starting at `weekStart` (0 = Sunday). */
export function weekdayNames(lang: WdsLang, weekStart: number) {
  const f = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', timeZone: 'UTC' });
  const long = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'long', timeZone: 'UTC' });
  return Array.from({ length: 7 }, (_, i) => {
    const t = Date.UTC(2023, 0, 1 + ((weekStart + i) % 7)); // 2023-01-01 was a Sunday
    return { short: f.format(t), long: long.format(t) };
  });
}
