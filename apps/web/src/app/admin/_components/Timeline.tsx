import { CheckIcon } from '@pongpakbn/icons';
import { cn } from '@pongpakbn/ui';
import type { ReactNode } from 'react';

export interface TimelineStep {
  label: string;
  /** เกิดเมื่อไร หรือกำหนดไว้เมื่อไร */
  when: string;
  state: 'done' | 'current' | 'next';
}

const SAY = { done: 'ทำแล้ว', current: 'ตอนนี้', next: 'ยังไม่ถึง' };

const Line = ({ on, hidden }: { on: boolean; hidden: boolean }) => (
  <span
    className={cn(
      'h-px flex-1',
      hidden ? 'bg-transparent' : on ? 'bg-action-primary-default' : 'bg-border-strong',
    )}
  />
);

/** เส้นเดียวต่อกันทุกขั้น จุดทึบคือผ่านแล้ว วงคือตอนนี้ */
export const StepTimeline = ({ label, steps }: { label: string; steps: TimelineStep[] }) => (
  <ol aria-label={label} className="flex">
    {steps.map((s, i) => (
      <li
        key={s.label}
        aria-current={s.state === 'current' ? 'step' : undefined}
        className="flex min-w-0 flex-1 flex-col items-center gap-stack-xs text-center"
      >
        <span aria-hidden="true" className="flex w-full items-center">
          <Line hidden={i === 0} on={s.state !== 'next'} />
          <span
            className={cn(
              'flex size-icon-lg shrink-0 items-center justify-center rounded-pill border',
              s.state === 'done' &&
                'border-action-primary-default bg-action-primary-default text-action-primary-foreground',
              s.state === 'current' && 'border-action-primary-default',
              s.state === 'next' && 'border-border-strong',
            )}
          >
            {s.state === 'done' && <CheckIcon size="sm" />}
            {s.state === 'current' && (
              <span className="size-inset-sm rounded-pill bg-action-primary-default" />
            )}
          </span>
          <Line hidden={i === steps.length - 1} on={steps[i + 1]?.state !== 'next'} />
        </span>
        <span
          className={cn('text-label-md', s.state === 'next' ? 'text-text-secondary' : undefined)}
        >
          {s.label}
          <span className="sr-only"> ({SAY[s.state]})</span>
        </span>
        <span className="text-caption text-text-secondary">{s.when}</span>
      </li>
    ))}
  </ol>
);

/** เหตุการณ์เรียงลงมา มีจุดกับเส้นต่อกัน */
export const EventTimeline = ({ children }: { children: ReactNode }) => (
  <ol className="flex flex-col">{children}</ol>
);

export const TimelineEvent = ({ last, children }: { last: boolean; children: ReactNode }) => (
  <li className="flex gap-inline-md">
    <span aria-hidden="true" className="flex w-inset-sm shrink-0 flex-col items-center">
      <span className="mt-inset-xs size-inset-sm shrink-0 rounded-pill bg-border-strong" />
      {!last && <span className="w-px flex-1 bg-border-strong" />}
    </span>
    <div className={cn('min-w-0', !last && 'pb-stack-md')}>{children}</div>
  </li>
);
