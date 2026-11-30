"use client";

import {Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer} from "recharts";
import {P6ChartXAxis as XAxis, P6ChartYAxis as YAxis, P6ChartTooltip as Tooltip} from "@/components/p6/P6ChartFormatting";
import {HrChartCard} from "@/components/hr/HrReferenceUi";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {P6Button, P6CoverageNotice, P6EmptyState, P6EntityCard, P6PropertyGrid} from "@/components/p6/P6Primitives";
import {P6WorkflowSelector} from "@/components/p6/P6LocalSectionSelect";
import {financeProfitability} from "@/lib/finance/profitability";
import {p6ChartGrid, p6ChartMetrics, p6ChartMotion} from "@/lib/p6-ui/chartStyle";
import {formatP6Currency, formatP6Percent} from "@/lib/p6-ui/formatters";
import {financeDecisionCopy} from "./financeDecisionCopy";

type Props = {
  sources: Parameters<typeof financeProfitability>[0];
  dimension: "project" | "client";
  onDimensionChange: (value: Props["dimension"]) => void;
  onOpenPeriods: (entityId: string, currency: string | null) => void;
  searchControl: {value: string; onChange: (value: string) => void; rowsAlreadyFiltered: true};
  viewControl: {value: "table" | "cards"; onChange: (value: "table" | "cards" | "kanban") => void};
  locale: "en" | "fr";
  chartMode: boolean;
  canCopy: boolean;
  canExport: boolean;
};

export function FinanceProfitability({sources, dimension, onDimensionChange, onOpenPeriods, searchControl, viewControl, locale, chartMode, canCopy, canExport}: Props) {
  const copy = financeDecisionCopy[locale === "en" ? "EN" : "FR"].profitability;
  const rows = financeProfitability(sources, dimension, copy.unassigned);
  const visibleCurrencies = [...new Set(rows.flatMap(row => row.currency ? [row.currency] : []))].sort();
  const chartCurrencies = visibleCurrencies.filter(currency => rows.some(row => row.currency === currency && (row.production !== null || row.costs !== null)));
  const hasUnknown = rows.some(row => row.production === null || row.costs === null);
  const money = (amount: number | null, currency: string | null) =>
    currency ? formatP6Currency(amount, {locale, currency, precision: 2}) : "—";
  const marginRate = (value: number | null) => formatP6Percent(value, {locale, precision: 1});
  const label = (row: typeof rows[number]) => row.currency ? `${row.label} · ${row.currency}` : row.label;
  const openPeriods = (row: typeof rows[number]) => row.entityId
    ? <P6Button variant="secondary" onClick={() => onOpenPeriods(row.entityId, row.currency)}>{copy.openPeriods}</P6Button> : null;
  const series = [
    {key: "production", label: copy.production, color: p6ChartMetrics.revenue},
    {key: "costs", label: copy.costs, color: p6ChartMetrics.cost},
    {key: "margin", label: copy.margin, color: p6ChartMetrics.margin},
  ];
  return <div className="space-y-4">
    <P6WorkflowSelector<Props["dimension"]> label={copy.dimension} value={dimension} onChange={onDimensionChange}
      items={[{key: "project", label: copy.project}, {key: "client", label: copy.client}]} />
    {hasUnknown && <P6CoverageNotice title={copy.coverage} tone="info">{copy.coverageDetails}</P6CoverageNotice>}
    {chartMode ? chartCurrencies.length > 0 ? <P6ChartGrid>
      {chartCurrencies.map(currency => {
        const data = rows.filter(row => row.currency === currency)
          .map(row => ({...row, category: row.label}));
        const axis = new Intl.NumberFormat(locale, {style: "currency", currency, notation: "compact", maximumFractionDigits: 1});
        return <HrChartCard key={currency} title={`${copy.title} · ${currency}`} description={copy.description}
          exportConfig={{type: "bar", data, nameKey: "category", series, unit: currency}}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} accessibilityLayer>
              <CartesianGrid {...p6ChartGrid} />
              <XAxis dataKey="category" />
              <YAxis tickFormatter={value => axis.format(value)} />
              <Tooltip formatter={value => money(typeof value === "number" ? value : null, currency)} />
              <Legend />
              {series.map(({key, label, color}) => <Bar {...p6ChartMotion} key={key} dataKey={key} name={label} fill={color} radius={[4,4,0,0]} />)}
            </BarChart>
          </ResponsiveContainer>
        </HrChartCard>;
      })}
    </P6ChartGrid> : <P6EmptyState title={copy.empty} /> : <P6DataTable
      contextKey={`finance-profitability-${dimension}`} label={copy.title} legend={copy.description}
      rows={rows} actions={openPeriods} searchControl={searchControl} viewControl={viewControl}
      renderCard={row => <P6EntityCard title={label(row)} density="compact" actions={openPeriods(row)}>
        <P6PropertyGrid columns={2} items={[
          {label: copy.production, value: money(row.production, row.currency)}, {label: copy.costs, value: money(row.costs, row.currency)},
          {label: copy.margin, value: money(row.margin, row.currency)}, {label: copy.marginRate, value: marginRate(row.marginRate)},
        ]}/>
      </P6EntityCard>}
      canCopy={canCopy} canExport={canExport} initialDensity="compact" selectablePageSize
      exportConfig={{fileName: `onepilot-finance-profitability-${dimension}`}}
      emptyTitle={copy.empty} columns={[
        {key: "label", label: dimension === "project" ? copy.project : copy.client, value: label},
        {key: "periods", label: copy.periods, value: row => row.periodCount},
        {key: "production", label: copy.production, value: row => row.production, displayValue: row => money(row.production, row.currency), sortable: visibleCurrencies.length === 1},
        {key: "costs", label: copy.costs, value: row => row.costs, displayValue: row => money(row.costs, row.currency), sortable: visibleCurrencies.length === 1},
        {key: "margin", label: copy.margin, value: row => row.margin, displayValue: row => money(row.margin, row.currency), sortable: visibleCurrencies.length === 1},
        {key: "marginRate", label: copy.marginRate, value: row => row.marginRate, displayValue: row => marginRate(row.marginRate)},
      ]} />}
  </div>;
}
