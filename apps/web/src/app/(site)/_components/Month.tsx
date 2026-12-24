'use client';

import { addDays, type NightRange } from '@rkn/shared';
import { longDate } from '../_lib/dates';
import { monthDaysOf, type NightState, nightState } from '../_lib/month';

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const TEXT: Record<NightState, string> = { past: '', unknown: '', full: 'เต็ม', free: 'ว่าง' };
const SPOKEN: Record<NightState, string> = {
  past: 'ผ่านไปแล้ว',
  unknown: 'ยังไม่มีข้อมูล',
  full: 'เต็ม',
  free: 'ว่าง',
};

/** คืนนี้อยู่ตรงไหนของช่วงที่เลือก ใช้วาดเป็นแถบต่อกัน */
function placeIn(range: NightRange | null | undefined, night: string) {
  if (!range || night < range.from || night > range.to) return undefined;
  if (range.from === range.to) return 'single';
  return night === range.from ? 'start' : night === range.to ? 'end' : 'middle';
}

export function Month({
  month,
  today,
  full,
  press,
  picked,
  compact = false,
}: {
  month: string;
  today: string;
  full: ReadonlySet<string> | null;
  /** กดคืนนั้นแล้วทำอะไร undefined คือกดไม่ได้ */
  press: (night: string) => ((button: HTMLButtonElement) => void) | undefined;
  /** ใส่มาคือปฏิทินในหน้าต่างเลือกคืน ไม่ใส่คือกดแล้วเปิดหน้าต่าง */
  picked?: NightRange | null;
  /** ในหน้าต่างมีที่น้อย ช่องเตี้ยและชิดกว่า */
  compact?: boolean;
}) {
  const { blanks, nights } = monthDaysOf(month);
  const gap = compact ? 'gap-inline-xs' : 'gap-inline-sm';
  const choosing = picked !== undefined;
  return (
    <div className="grid gap-stack-sm">
      <div
        className={`grid grid-cols-7 ${gap} text-center text-body-sm text-text-secondary`}
        aria-hidden="true"
      >
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <ul
        className={`nights ${compact ? 'nights-compact' : ''} grid grid-cols-7 ${gap} text-center tabular-nums`}
        aria-busy={!full}
      >
        {nights.map((night, i) => {
          const state = nightState(night, today, full);
          const onClick = press(night);
          const place = placeIn(picked, night);
          // เชื่อมกับคืนถัดไปในแถวเดียวกัน วันเสาร์คือช่องสุดท้ายของแถว
          const joins =
            !!place &&
            i < nights.length - 1 &&
            (blanks + i) % 7 < 6 &&
            !!placeIn(picked, addDays(night, 1));
          const body = (
            <>
              <span className="sr-only">{`${longDate(night)} ${SPOKEN[state]}`}</span>
              <b className="text-label-lg" aria-hidden="true">
                {Number(night.slice(8))}
              </b>
              <small className="text-caption" aria-hidden="true">
                {place ? 'เลือก' : TEXT[state]}
              </small>
            </>
          );
          return (
            <li
              key={night}
              data-state={state}
              data-today={night === today || undefined}
              data-picked={place}
              data-join={joins || undefined}
              style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
            >
              {onClick ? (
                <button
                  type="button"
                  data-night={night}
                  aria-haspopup={choosing ? undefined : 'dialog'}
                  aria-pressed={choosing ? !!place : undefined}
                  className="wds-focus-ring"
                  onClick={(e) => {
                    // ลากเสร็จแล้วเบราว์เซอร์ยังส่งการกดตามมา คีย์บอร์ดส่งมาด้วย detail 0
                    if (e.detail !== 0 && e.currentTarget.closest('[data-dragged]')) return;
                    onClick(e.currentTarget);
                  }}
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
