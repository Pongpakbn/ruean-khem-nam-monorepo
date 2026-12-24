import { donutOf, type Part } from '../_lib/donut';
import { baht } from '../_lib/format';
import { Muted } from './ui';

// สีตามลำดับของ token ข้ามสีแดงไปไว้หลังม่วง ส้มกับแดงติดกันแยกยาก ชิ้นที่ 6 คือที่เหลือจึงเป็นสีเทา
const COLORS = [1, 2, 3, 5, 4, 6].map((n) => `var(--wds-color-chart-categorical-${n})`);
const RADIUS = 40;
/** ช่องว่างระหว่างชิ้น เป็นร้อยละของวง */
const GAP = 0.8;

/** จุดบนวงกลม at คือร้อยละของวง เริ่มจากด้านบน */
const pointOn = (at: number, radius: number) => {
  const angle = (at / 100) * 2 * Math.PI - Math.PI / 2;
  return { x: 60 + radius * Math.cos(angle), y: 60 + radius * Math.sin(angle) };
};

/** สัดส่วนเป็นวง มีชื่อ ยอด และร้อยละข้างกราฟ เลขกำกับชิ้นตรงกับในรายการ จึงไม่ต้องอ่านจากสีอย่างเดียว */
export function Donut({ parts, empty }: { parts: Part[]; empty: string }) {
  const { total, slices, negative } = donutOf(parts);
  if (slices.length === 0 && negative.length === 0) return <Muted>{empty}</Muted>;
  const many = slices.length > 1;
  return (
    <div className="flex flex-wrap items-center justify-center gap-inline-lg">
      {slices.length > 0 && (
        <svg viewBox="0 0 120 120" className="size-40 shrink-0" aria-hidden="true">
          {slices.map((s, i) => (
            <circle
              key={s.label}
              cx="60"
              cy="60"
              r={RADIUS}
              fill="none"
              strokeWidth="14"
              pathLength="100"
              stroke={COLORS[i]}
              strokeDasharray={`${many ? Math.max(0.2, s.size - GAP) : 100} 100`}
              strokeDashoffset={-s.start}
              transform="rotate(-90 60 60)"
            >
              <title>{`${s.label} ${baht(s.amount)} (${s.percent}%)`}</title>
            </circle>
          ))}
          {many &&
            slices.map(
              (s, i) =>
                s.percent >= 6 && (
                  <text
                    key={s.label}
                    {...pointOn(s.start + s.size / 2, 54)}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="fill-text-secondary text-caption"
                  >
                    {i + 1}
                  </text>
                ),
            )}
          <text x="60" y="52" textAnchor="middle" className="fill-text-secondary text-caption">
            รวม
          </text>
          <text x="60" y="67" textAnchor="middle" className="fill-text-primary text-label-md">
            {total.toLocaleString('th-TH')}
          </text>
        </svg>
      )}
      <ol className="flex min-w-0 flex-1 basis-48 flex-col gap-stack-xs text-body-sm">
        {slices.map((s, i) => (
          <li key={s.label} className="flex items-start gap-inline-sm">
            <span
              aria-hidden="true"
              className="mt-inset-xs size-icon-sm shrink-0 rounded-control-sm"
              style={{ background: COLORS[i] }}
            />
            <span className="min-w-0 flex-1 break-words">
              {many && `${i + 1}. `}
              {s.label}
              {s.folded && (
                <span className="block text-caption text-text-secondary">
                  {s.folded.map((f) => `${f.label} ${baht(f.amount)}`).join(', ')}
                </span>
              )}
            </span>
            <span className="whitespace-nowrap tabular-nums">{baht(s.amount)}</span>
            <span className="min-w-icon-lg shrink-0 text-end text-text-secondary tabular-nums">
              {s.percent}%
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
  );
}
