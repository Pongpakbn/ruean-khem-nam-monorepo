import type { MonthTotals } from '@rkn/shared';
import { baht, monthName, shortMonth } from '../_lib/format';

/** เพดานของแกน ปัดขึ้นเป็นเลขกลม */
export function axisTop(max: number): number {
  if (max <= 0) return 1000;
  const unit = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((n) => n * unit).find((n) => n >= max) ?? max;
}

/** รับและจ่ายย้อนหลัง 12 เดือน กดเดือนเพื่อดูเดือนนั้น */
export function MonthChart({
  months,
  month,
  onMonth,
}: {
  months: MonthTotals[];
  month: string;
  onMonth: (m: string) => void;
}) {
  const top = axisTop(Math.max(...months.flatMap((m) => [m.income, m.expense])));
  const height = (n: number) => `${(Math.max(0, n) / top) * 100}%`;
  return (
    <figure className="chart">
      <figcaption>
        <b>รับและจ่าย 12 เดือน (บาท)</b>
        <span className="key income">รับ</span>
        <span className="key expense">จ่าย</span>
      </figcaption>
      <div className="plot">
        <ol className="axis" aria-hidden="true">
          {[top, top / 2, 0].map((n) => (
            <li key={n}>{n.toLocaleString('th-TH')}</li>
          ))}
        </ol>
        <div className="columns">
          {months.map((m) => (
            <button
              key={m.month}
              type="button"
              aria-pressed={m.month === month}
              aria-label={`${monthName(`${m.month}-01`)} รับ ${baht(m.income)} จ่าย ${baht(m.expense)}`}
              onClick={() => onMonth(m.month)}
            >
              <span className="bars">
                <i className="income" style={{ height: height(m.income) }} />
                <i className="expense" style={{ height: height(m.expense) }} />
              </span>
              <span className="tick">{shortMonth(`${m.month}-01`).replace(/ .*/, '')}</span>
              <span className="tip" aria-hidden="true">
                <b>{monthName(`${m.month}-01`)}</b>
                รับ {baht(m.income)}
                <br />
                จ่าย {baht(m.expense)}
                <br />
                เหลือ {baht(m.income - m.expense)}
              </span>
            </button>
          ))}
        </div>
      </div>
      <details>
        <summary>ดูเป็นตาราง</summary>
        <table className="bookings">
          <thead>
            <tr>
              <th scope="col">เดือน</th>
              <th scope="col" className="number">
                รับ
              </th>
              <th scope="col" className="number">
                จ่าย
              </th>
              <th scope="col" className="number">
                เหลือ
              </th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month}>
                <td>{monthName(`${m.month}-01`)}</td>
                <td className="number">{m.income.toLocaleString('th-TH')}</td>
                <td className="number">{m.expense.toLocaleString('th-TH')}</td>
                <td className="number">{(m.income - m.expense).toLocaleString('th-TH')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
