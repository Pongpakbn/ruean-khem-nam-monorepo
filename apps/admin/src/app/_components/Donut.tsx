import { donutOf, type Part } from '../_lib/donut';
import { baht } from '../_lib/format';
import { Muted } from './ui';

/** ชิ้นละสี ตามลำดับสีกราฟของ design system จำนวนสีเท่ากับจำนวนชิ้นสูงสุด */
const colorOf = (i: number) => `var(--wds-color-chart-categorical-${i + 1})`;
// วงหนา 36% ของรัศมีตามกราฟใน vaultessed
const RADIUS = 49;
const WIDTH = 22;
/** ช่องว่างระหว่างชิ้น เป็นร้อยละของวง */
const GAP = 0.8;

/** สัดส่วนเป็นวง ยอดรวมอยู่กลาง ชื่อ ยอด และร้อยละอยู่ในรายการ ลำดับในรายการตรงกับชิ้นตามเข็มนาฬิกา */
export function Donut({
  title,
  parts,
  empty,
}: {
  /** ข้อความกลางวง */
  title: string;
  parts: Part[];
  empty: string;
}) {
  const { total, slices, negative } = donutOf(parts);
  if (slices.length === 0 && negative.length === 0) return <Muted>{empty}</Muted>;
  const many = slices.length > 1;
  return (
    // วางข้างกันเมื่อ "การ์ด" กว้างพอ ไม่ใช่จอกว้าง การ์ดนี้กินแค่หนึ่งในสามของหน้าบนจอใหญ่
    <div className="@container">
      <div className="grid items-center gap-inline-lg @lg:grid-cols-[auto_minmax(0,1fr)]">
        {slices.length > 0 && (
          <div className="relative mx-auto size-56">
            <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
              {slices.map((s, i) => (
                <circle
                  key={s.label}
                  cx="60"
                  cy="60"
                  r={RADIUS}
                  fill="none"
                  strokeWidth={WIDTH}
                  pathLength="100"
                  stroke={colorOf(i)}
                  strokeDasharray={`${many ? Math.max(0.2, s.size - GAP) : 100} 100`}
                  strokeDashoffset={-s.start}
                >
                  <title>{`${s.label} ${baht(s.amount)} (${s.percent}%)`}</title>
                </circle>
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-caption text-text-secondary">{title}</span>
              <span className="text-heading-sm tabular-nums">{total.toLocaleString('th-TH')}</span>
            </div>
          </div>
        )}
        <ol className="flex min-w-0 flex-col gap-stack-sm text-body-sm">
          {slices.map((s, i) => (
            <li key={s.label} className="flex items-start gap-inline-sm">
              <span
                aria-hidden="true"
                className="mt-inset-xs size-icon-sm shrink-0 rounded-full"
                style={{ background: colorOf(i) }}
              />
              <span className="min-w-0 flex-1 break-words">
                {s.label}
                {s.folded && (
                  <span className="block text-caption text-text-secondary">
                    {s.folded.map((f) => `${f.label} ${baht(f.amount)}`).join(', ')}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-end tabular-nums">
                <span className="block whitespace-nowrap text-label-md">{baht(s.amount)}</span>
                <span className="block text-caption text-text-secondary">{s.percent}%</span>
              </span>
            </li>
          ))}
          {negative.map((p) => (
            <li key={p.label} className="flex items-baseline justify-between gap-inline-sm">
              <span>{p.label} คืนเงินมากกว่าที่รับ</span>
              <span className="whitespace-nowrap tabular-nums">{baht(p.amount)}</span>
            </li>
          ))}
          {negative.length > 0 && (
            <li className="flex justify-between gap-inline-sm border-t border-border-subtle pt-inset-xs">
              <span>รวม</span>
              <span className="whitespace-nowrap tabular-nums">{baht(total)}</span>
            </li>
          )}
        </ol>
      </div>
    </div>
  );
}
