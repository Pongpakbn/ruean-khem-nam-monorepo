'use client';

import { ChevronLeftIcon, ChevronRightIcon } from '@pongpakbn/icons';
import { Alert, Button, IconButton, SectionCard } from '@pongpakbn/ui';
import {
  addDays,
  addMonths,
  type PublicCalendar,
  type PublicSite,
  WEB_MAX_NIGHTS,
  webCheckInRange,
} from '@rkn/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { longDate, monthName } from '../_lib/dates';
import { monthDaysOf, monthEnd, monthOf, type NightState, nightState } from '../_lib/month';
import { nightsFrom } from '../_lib/stay';
import { NightDialog } from './NightDialog';

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
/** ดูล่วงหน้าได้กี่เดือน */
const MONTHS_AHEAD = 11;

const TEXT: Record<NightState, string> = { past: '', unknown: '', full: 'เต็ม', free: 'ว่าง' };
const SPOKEN: Record<NightState, string> = {
  past: 'ผ่านไปแล้ว',
  unknown: 'ยังไม่มีข้อมูล',
  full: 'เต็ม',
  free: 'ว่าง',
};

type Full = ReadonlySet<string>;

function Month({
  month,
  today,
  full,
  press,
}: {
  month: string;
  today: string;
  full: Full | null;
  /** กดคืนนั้นแล้วทำอะไร undefined คือกดไม่ได้ */
  press: (night: string) => ((button: HTMLButtonElement) => void) | undefined;
}) {
  const { blanks, nights } = monthDaysOf(month);
  return (
    <div className="grid gap-stack-sm">
      <div
        className="grid grid-cols-7 gap-inline-sm text-center text-body-sm text-text-secondary"
        aria-hidden="true"
      >
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <ul
        className="nights grid grid-cols-7 gap-inline-sm text-center tabular-nums"
        aria-busy={!full}
      >
        {nights.map((night, i) => {
          const state = nightState(night, today, full);
          const onClick = press(night);
          const body = (
            <>
              <span className="sr-only">{`${longDate(night)} ${SPOKEN[state]}`}</span>
              <b className="text-label-lg" aria-hidden="true">
                {Number(night.slice(8))}
              </b>
              <small className="text-caption" aria-hidden="true">
                {TEXT[state]}
              </small>
            </>
          );
          return (
            <li
              key={night}
              data-state={state}
              data-today={night === today || undefined}
              style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
            >
              {onClick ? (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  className="wds-focus-ring"
                  onClick={(e) => onClick(e.currentTarget)}
                >
                  {body}
                </button>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** ปฏิทินบอกคืนว่างทีละเดือน เปิดรับจองบนเว็บอยู่จะแตะคืนว่างเพื่อจองได้ด้วย */
export function Availability({
  today,
  initial,
  prices,
}: {
  today: string;
  /** สองเดือนแรกที่เซิร์ฟเวอร์อ่านมาให้แล้ว */
  initial: PublicCalendar | null;
  /** ราคาที่บอกในหน้าต่างจอง ไม่ใส่คือปิดรับจองบนเว็บ แตะคืนไม่ได้ */
  prices?: PublicSite['prices'];
}) {
  const first = monthOf(today);
  const [month, setMonth] = useState(first);
  const [loaded, setLoaded] = useState<Record<string, Full | 'failed'>>(() => {
    const full = initial ? new Set(initial.unavailable) : 'failed';
    return { [first]: full, [addMonths(first, 1)]: full };
  });

  const load = useCallback(async (m: string) => {
    let result: Full | 'failed';
    try {
      const res = await fetch(`/api/calendar?from=${m}&to=${monthEnd(m)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      result = new Set(((await res.json()) as PublicCalendar).unavailable);
    } catch {
      // ข้อมูลเก่าอาจบอกว่าว่างทั้งที่เต็มแล้ว เอาออกดีกว่าให้ลูกค้าเข้าใจผิด
      result = 'failed';
    }
    setLoaded((all) => ({ ...all, [m]: result }));
  }, []);

  // กดย้อนกลับมาหน้านี้ Next ใช้ข้อมูลเดิมจากเซิร์ฟเวอร์ คืนที่เพิ่งจองจะยังขึ้นว่าว่าง
  useEffect(() => {
    void load(first);
    void load(addMonths(first, 1));
  }, [load, first]);

  // เปิดค้างไว้แล้วกลับมาดู ต้องเห็นวันว่างล่าสุด
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void load(month);
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [load, month]);

  const go = (by: number) => {
    const m = addMonths(month, by);
    setMonth(m);
    void load(m);
  };
  const full = loaded[month];

  const [picked, setPicked] = useState<string | null>(null);
  /** ปุ่มวันที่ที่แตะ ปิดหน้าต่างแล้วโฟกัสกลับไปที่เดิม */
  const opener = useRef<HTMLButtonElement | null>(null);
  const { from, to } = webCheckInRange(today);
  /** ว่างเท่าที่รู้ เดือนที่ยังโหลดไม่ได้ไม่นับว่าว่าง */
  const free = (night: string) => {
    const known = loaded[monthOf(night)];
    return known instanceof Set && !known.has(night);
  };
  /** เดือนของคืนสุดท้ายที่อาจพักต่อถึง คืนปลายเดือนจะเป็นเดือนถัดไป */
  const farMonth = (night: string) => monthOf(addDays(night, WEB_MAX_NIGHTS - 1));
  const press = (night: string) => {
    // เข้าพักได้ถึง to เท่านั้น ส่วนคืนที่พักต่อเลยไปได้อีก จึงไม่ใช้เงื่อนไขนี้นับจำนวนคืน
    if (!prices || night < from || night > to || !free(night)) return undefined;
    return (button: HTMLButtonElement) => {
      opener.current = button;
      if (!(loaded[farMonth(night)] instanceof Set)) void load(farMonth(night));
      setPicked(night);
    };
  };

  return (
    <SectionCard
      title={<span aria-live="polite">{monthName(month)}</span>}
      titleAs="h3"
      description="วันที่คือคืนที่นอน เช่น คืนวันที่ 5 คือเข้าวันที่ 5 ออกวันที่ 6"
      action={
        <div className="flex gap-inline-xs">
          <IconButton
            label="เดือนก่อน"
            icon={<ChevronLeftIcon />}
            disabled={month <= first}
            onClick={() => go(-1)}
          />
          <IconButton
            label="เดือนถัดไป"
            icon={<ChevronRightIcon />}
            disabled={month >= addMonths(first, MONTHS_AHEAD)}
            onClick={() => go(1)}
          />
        </div>
      }
    >
      {full === 'failed' && (
        <Alert
          tone="danger"
          role="alert"
          title="โหลดวันว่างไม่ได้"
          action={
            <Button variant="secondary" size="sm" onClick={() => void load(month)}>
              ลองใหม่
            </Button>
          }
        >
          โทรถามเราได้เลย
        </Alert>
      )}
      {prices && <p className="text-label-md">แตะคืนที่ว่างเพื่อจอง</p>}
      <Month month={month} today={today} full={full instanceof Set ? full : null} press={press} />
      {prices && picked && (
        <NightDialog
          key={picked}
          night={picked}
          max={Math.max(1, nightsFrom(picked, free))}
          checking={loaded[farMonth(picked)] === undefined}
          prices={prices}
          onClose={() => setPicked(null)}
          onCloseAutoFocus={(e) => {
            // หน้าต่างนี้ไม่มีปุ่มเปิดของตัวเอง ต้องคืนโฟกัสเอง
            e.preventDefault();
            opener.current?.focus();
          }}
        />
      )}
    </SectionCard>
  );
}
