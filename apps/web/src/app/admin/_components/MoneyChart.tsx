'use client';

import { Card, Chart, ErrorState, Skeleton } from '@pongpakbn/ui';
import { useMoney } from '../_lib/api';
import { baht, shortMonth } from '../_lib/format';

/** รับและจ่าย 12 เดือน นับถึงเดือนที่ดูอยู่ */
export function MoneyChart({ month }: { month: string }) {
  const money = useMoney(month);
  const months = money.data?.months;
  const left = months?.reduce((total, m) => total + m.income - m.expense, 0) ?? 0;
  return (
    <Card variant="outlined">
      {months ? (
        <Chart
          type="bar"
          title={left >= 0 ? `12 เดือนที่ผ่านมาเหลือ ${baht(left)}` : `12 เดือนที่ผ่านมาขาด ${baht(-left)}`}
          description="เงินรับและจ่ายจริงในแต่ละเดือน (บาท)"
          data={months.map((m) => ({
            month: shortMonth(`${m.month}-01`),
            income: m.income,
            expense: m.expense,
          }))}
          xKey="month"
          xLabel="เดือน"
          series={[
            { key: 'income', label: 'รับ' },
            { key: 'expense', label: 'จ่าย' },
          ]}
          formatValue={(n) => n.toLocaleString('th-TH')}
        />
      ) : money.isError ? (
        <ErrorState
          size="sm"
          title="โหลดกราฟไม่ได้"
          description={money.error.message}
          onRetry={() => void money.refetch()}
        />
      ) : (
        <Skeleton shape="rect" className="aspect-[3/1] w-full" />
      )}
    </Card>
  );
}
