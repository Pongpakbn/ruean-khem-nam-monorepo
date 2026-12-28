'use client';
// Chart — contract: docs/architecture/05 §Chart. Recharts wrapped so that
//   - colors come only from chart.* tokens (categorical 1–6, axis, grid, label),
//   - at most 6 series (more is unreadable and exceeds the palette; extras are dropped with a warning),
//   - the SAME data is always available as a real table ("View as table"), the accessible
//     alternative for screen readers, low-vision users and anyone who needs exact values,
//   - a legend is always shown (color is never the only identifier).
import { useEffect, useId, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWdsI18n } from '../i18n/provider.tsx';
import { cn } from '../lib/cn.ts';
import { Button } from './button.tsx';
import { EmptyState } from './empty-state.tsx';

export const MAX_CHART_SERIES = 6;

export interface ChartSeries {
  key: string;
  label: string;
}
export type ChartDatum = Record<string, string | number>;

export interface ChartProps {
  /** Accessible name and visible caption. Describe the takeaway, not just the topic. */
  title: string;
  description?: string;
  data: ChartDatum[];
  /** Key of the category (x) field. */
  xKey: string;
  /** Header for the category column in the table view (default: xKey). */
  xLabel?: string;
  series: ChartSeries[];
  type?: 'line' | 'bar' | 'area';
  /** Chart height in px (default 240). Width is always fluid. */
  height?: number;
  /** Format numbers in tooltip, axis and table (e.g. Intl.NumberFormat). */
  formatValue?: (value: number) => string;
  /** Hide the "View as table" toggle. Only for charts that already sit next to a table of the same data. */
  hideTableToggle?: boolean;
  className?: string;
}

const color = (i: number) => `var(--wds-color-chart-categorical-${i + 1})`;
const axisText = { fill: 'var(--wds-color-chart-label)', fontSize: 12 };

export function Chart({
  title,
  description,
  data,
  xKey,
  xLabel,
  series: allSeries,
  type = 'line',
  height = 240,
  formatValue = String,
  hideTableToggle,
  className,
}: ChartProps) {
  const { t } = useWdsI18n();
  const id = useId();
  const [asTable, setAsTable] = useState(false);

  useEffect(() => {
    if (allSeries.length > MAX_CHART_SERIES && typeof console !== 'undefined') {
      console.warn(
        `@rkn/ui Chart: ${allSeries.length} series given; only the first ${MAX_CHART_SERIES} are drawn. Group the rest into "Other" or split the chart.`,
      );
    }
  }, [allSeries.length]);
  const series = allSeries.slice(0, MAX_CHART_SERIES);

  const formatDatum = (v: unknown) => {
    if (v == null || v === '') return '—';
    const n = Number(v);
    return Number.isFinite(n) ? formatValue(n) : String(v);
  };

  const axes = (
    <>
      <CartesianGrid stroke="var(--wds-color-chart-grid)" vertical={false} />
      <XAxis dataKey={xKey} tick={axisText} stroke="var(--wds-color-chart-axis)" tickLine={false} />
      <YAxis
        tick={axisText}
        stroke="var(--wds-color-chart-axis)"
        tickLine={false}
        axisLine={false}
        tickFormatter={(v: number) => formatValue(v)}
        width={56}
      />
      <Tooltip
        formatter={(v) => formatDatum(v)}
        contentStyle={{
          background: 'var(--wds-color-surface-overlay)',
          border: '1px solid var(--wds-color-border-subtle)',
          borderRadius: 'var(--wds-radius-container-sm)',
          color: 'var(--wds-color-text-primary)',
        }}
      />
    </>
  );

  const margin = { top: 8, right: 8, bottom: 0, left: 0 };
  const plot =
    type === 'bar' ? (
      <BarChart data={data} margin={margin} accessibilityLayer={false}>
        {axes}
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            fill={color(i)}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    ) : type === 'area' ? (
      <AreaChart data={data} margin={margin} accessibilityLayer={false}>
        {axes}
        {series.map((s, i) => (
          <Area
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stroke={color(i)}
            fill={color(i)}
            fillOpacity={0.15}
            strokeWidth={2}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    ) : (
      <LineChart data={data} margin={margin} accessibilityLayer={false}>
        {axes}
        {series.map((s, i) => (
          <Line
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stroke={color(i)}
            strokeWidth={2}
            dot={{ r: 3 }}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    );

  return (
    <figure
      data-slot="chart"
      aria-labelledby={`${id}-title`}
      className={cn('m-0 flex flex-col gap-stack-sm', className)}
    >
      <figcaption className="flex flex-wrap items-start justify-between gap-stack-xs">
        <span className="flex flex-col">
          <span id={`${id}-title`} className="text-label-lg text-text-primary">
            {title}
          </span>
          {description && <span className="text-body-sm text-text-secondary">{description}</span>}
        </span>
        {!hideTableToggle && data.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            aria-controls={`${id}-view`}
            onClick={() => setAsTable((v) => !v)}
          >
            {asTable ? t.chartViewAsChart : t.chartViewAsTable}
          </Button>
        )}
      </figcaption>

      <div id={`${id}-view`}>
        {data.length === 0 ? (
          <EmptyState title={t.noRows} size="sm" />
        ) : asTable ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-body-md text-text-primary">
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr className="border-b border-border-default text-start">
                  <th
                    scope="col"
                    className="px-inline-md py-inset-xs text-start text-label-md text-text-secondary"
                  >
                    {xLabel ?? xKey}
                  </th>
                  {series.map((s) => (
                    <th
                      key={s.key}
                      scope="col"
                      className="px-inline-md py-inset-xs text-end text-label-md text-text-secondary"
                    >
                      {s.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((row, i) => (
                  <tr key={i} className="border-b border-border-subtle">
                    <th scope="row" className="px-inline-md py-inset-xs text-start text-label-md">
                      {String(row[xKey] ?? '')}
                    </th>
                    {series.map((s) => (
                      <td key={s.key} className="px-inline-md py-inset-xs text-end tabular-nums">
                        {formatDatum(row[s.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          // The drawing is decorative for assistive tech: the table is the accessible equivalent.
          <div aria-hidden="true" data-testid="chart-plot">
            <ResponsiveContainer width="100%" height={height}>
              {plot}
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <ul className="m-0 flex list-none flex-wrap gap-x-inline-md gap-y-stack-xs p-0 text-body-sm text-text-secondary">
        {series.map((s, i) => (
          <li key={s.key} className="flex items-center gap-inline-xs">
            <span
              aria-hidden="true"
              data-slot="chart-swatch"
              className="size-icon-sm rounded-control-sm"
              style={{ background: color(i) }}
            />
            {s.label}
          </li>
        ))}
      </ul>
    </figure>
  );
}
