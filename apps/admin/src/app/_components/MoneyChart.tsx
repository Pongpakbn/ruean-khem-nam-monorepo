'use client';

import { Card, Chart, ErrorState, Skeleton } from '@pongpakbn/ui';
import { useMoney } from '../_lib/api';
import { baht, shortMonth } from '../_lib/format';

/** เงินเข้าและเงินออก 12 เดือน นับถึงเดือนที่ดูอยู่ */
export function MoneyChart({ month }: { month: string }) {
  const money = useMoney(month);
  const months = money.data?.months;
  const left = months?.reduce((total, m) => total + m.income - m.expense, 0) ?? 0;
  return (
    <Card variant="outlined">
      {months ? (
        <Chart
          type="bar"
          title={
            left >= 0
              ? `12 เดือนที่ผ่านมาคงเหลือ ${baht(left)}`
              : `12 เดือนที่ผ่านมาเงินออกมากกว่าเงินเข้า ${baht(-left)}`
          }
          description="เงินเข้าและเงินออกจริงในแต่ละเดือน (บาท)"
          data={months.map((m) => ({
            month: shortMonth(`${m.month}-01`),
            income: m.income,
            expense: m.expense,
          }))}
          xKey="month"
          xLabel="เดือน"
          series={[
            { key: 'income', label: 'เงินเข้า' },
            { key: 'expense', label: 'เงินออก' },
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
