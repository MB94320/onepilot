"use client";

import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer } from "recharts";
import { P6ChartCard, type P6ChartSeries } from "@/components/p6/P6ChartCard";
import { P6ChartTooltip as Tooltip, P6ChartXAxis as XAxis, P6ChartYAxis as YAxis } from "@/components/p6/P6ChartFormatting";
import { financeSeriesCoverage } from "@/lib/business/financePeriods";
import { p6ChartGrid, p6ChartMotion } from "@/lib/p6-ui/chartStyle";

type CutOffMeasure = "production" | "invoiced" | "unbilled" | "pca";
type CutOffRow = { month: string } & Record<CutOffMeasure, number | null>;
type CutOffSeries = P6ChartSeries & { key: CutOffMeasure };

export function FinanceCutOffChart({ title, description, rows, currency, series, axisAmount, amount }: {
  title: string;
  description: string;
  rows: CutOffRow[];
  currency: string;
  series: [CutOffSeries, CutOffSeries];
  axisAmount: (value: number) => string;
  amount: (value: unknown) => string;
}) {
  const keys = series.map(item => item.key);
  const measured = rows.filter(row => financeSeriesCoverage([row], keys).hasValues);
  if (!measured.length) return null;

  const singleMonth = measured.length === 1;
  const data = (singleMonth ? measured : rows)
    .map(({ month, ...measures }) => ({ month, [keys[0]]: measures[keys[0]], [keys[1]]: measures[keys[1]] }));
  const axes = <>
    <CartesianGrid {...p6ChartGrid} />
    <XAxis dataKey="month" />
    <YAxis width={76} tickFormatter={axisAmount} />
    <Tooltip formatter={amount} />
    <Legend />
  </>;

  return <P6ChartCard
    title={title}
    description={description}
    contentClassName={singleMonth ? "h-48 min-h-48" : "h-64 min-h-64"}
    exportConfig={{ type: singleMonth ? "bar" : "line", data, nameKey: "month", unit: currency, series }}
  >
    <ResponsiveContainer width="100%" height="100%">
      {singleMonth ? <BarChart data={data} accessibilityLayer>
        {axes}
        {series.map(({ key, label, color }) => <Bar {...p6ChartMotion} key={key} dataKey={key} name={label}
          fill={color} maxBarSize={48} radius={[5, 5, 0, 0]} />)}
      </BarChart> : <LineChart data={data} accessibilityLayer>
        {axes}
        {series.map(({ key, label, color }) => <Line {...p6ChartMotion} key={key} dataKey={key} name={label}
          stroke={color} strokeWidth={2} dot connectNulls={false} />)}
      </LineChart>}
    </ResponsiveContainer>
  </P6ChartCard>;
}
