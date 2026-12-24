'use client';

import { ChevronLeftIcon, ChevronRightIcon } from '@pongpakbn/icons';
import { Alert, Button, IconButton, SectionCard } from '@pongpakbn/ui';
import {
  addDays,
  addMonths,
  type NightRange,
  type PublicCalendar,
  pickNight,
  WEB_MAX_NIGHTS,
  webCheckInRange,
} from '@rkn/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { longDate, monthName } from '../_lib/dates';
import { monthDaysOf, monthEnd, monthOf, type NightState, nightState } from '../_lib/month';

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
  range,
  press,
}: {
  month: string;
  today: string;
  full: Full | null;
  range?: NightRange | null;
  /** กดคืนนั้นแล้วทำอะไร undefined คือกดไม่ได้ */
  press: (night: string) => (() => void) | undefined;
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
          const picked = !!range && night >= range.from && night <= range.to;
          const onClick = press(night);
          const body = (
            <>
              <span className="sr-only">{`${longDate(night)} ${SPOKEN[state]}`}</span>
              <b className="text-label-lg" aria-hidden="true">
                {Number(night.slice(8))}
              </b>
              <small className="text-caption" aria-hidden="true">
                {picked ? 'เลือก' : TEXT[state]}
              </small>
            </>
          );
          return (
            <li
              key={night}
              data-state={state}
              data-today={night === today || undefined}
              data-picked={picked || undefined}
              style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
            >
              {onClick ? (
                <button
                  type="button"
                  aria-pressed={picked}
                  className="wds-focus-ring"
                  onClick={onClick}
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

/** ปฏิทินบอกคืนว่างทีละเดือน เปิดรับจองบนเว็บอยู่จะแตะเลือกคืนได้ด้วย */
export function Availability({
  today,
  initial,
  round,
  picking,
}: {
  today: string;
  /** สองเดือนแรกที่เซิร์ฟเวอร์อ่านมาให้แล้ว */
  initial: PublicCalendar | null;
  /** เปลี่ยนเลขนี้เพื่อโหลดวันว่างใหม่ */
  round: number;
  /** ไม่ใส่คือเลือกคืนไม่ได้ */
  picking?: { range: NightRange | null; onRange: (range: NightRange | null) => void };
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

  const seen = useRef(round);
  useEffect(() => {
    if (seen.current === round) return;
    seen.current = round;
    // เดือนอื่นที่โหลดไว้แล้วอาจเก่าด้วย เลื่อนไปดูจะโหลดใหม่เอง
    setLoaded({});
    void load(month);
  }, [round, load, month]);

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

  const { from, to } = webCheckInRange(today);
  const lastNight = addDays(to, WEB_MAX_NIGHTS - 1);
  const selectable = (night: string) => {
    const known = loaded[monthOf(night)];
    return known instanceof Set && night >= from && night <= lastNight && !known.has(night);
  };
  const press = (night: string) => {
    if (!picking || !selectable(night)) return undefined;
    return () => picking.onRange(pickNight(picking.range, night, selectable));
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
      <Month
        month={month}
        today={today}
        full={full instanceof Set ? full : null}
        range={picking?.range}
        press={press}
      />
    </SectionCard>
  );
}
