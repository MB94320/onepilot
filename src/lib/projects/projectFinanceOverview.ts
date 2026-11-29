import {p6MeasuredNumber,p6SumMeasuredNumbers} from '../p6-ui/formatters.ts';
import {measuredIndex,measuredVariance} from './projectHealthProjection.ts';
import {financePeriodEconomics,financePeriodForecast,type FinancePeriod} from '../business/financePeriods.ts';

export function projectActualMarginPercent(period: FinancePeriod): number | null {
 const measure=financePeriodEconomics(period);
 return measure.production!==null&&measure.production>0?measure.marginRate:null;
}

type Period={project_id?:string|null;forecast_production_amount?:number|null;forecast_cost_amount?:number|null};
/** Read-only adapter of Finance periods. Never use legacy project defaults as actuals. */
export function projectFinanceOverview(projectId:string,periods:readonly Period[]){
 const source=periods.filter(period=>period.project_id===projectId);
 // A partially missing series is not a complete total. An explicit zero is kept.
 const sum=(key:'forecast_production_amount'|'forecast_cost_amount')=>source.length&&source.every(period=>period[key]!=null)
  ?p6SumMeasuredNumbers(source.map(period=>period[key])):null;
 return {forecast_revenue:sum('forecast_production_amount'),forecast_cost:sum('forecast_cost_amount')};
}

/** The earned value snapshot follows the rows already selected by the Finance scope. */
export function projectScopedEarnedValue(periods: readonly Record<string, unknown>[]) {
 const latest = periods.reduce<Record<string, unknown> | undefined>((current, row) => {
  if (typeof row.period_start !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.period_start)) return current;
  return !current || row.period_start > String(current.period_start) ? row : current;
 }, undefined);
 const cost = latest?.ac ?? latest?.actual_cost;
 const planned = latest?.pv ?? latest?.planned_value;
 const earned = latest?.ev ?? latest?.earned_value;
 return {
  periodStart: typeof latest?.period_start === 'string' ? latest.period_start : null,
  bac: p6MeasuredNumber(latest?.bac),
  cpi: measuredIndex(latest?.cpi, cost),
  spi: measuredIndex(latest?.spi, planned),
  eac: p6MeasuredNumber(latest?.estimate_at_completion),
  costVariance: measuredVariance(latest?.cost_variance, cost, earned),
  scheduleVariance: measuredVariance(latest?.schedule_variance, planned, earned),
  fae: p6MeasuredNumber(latest?.fae),
  pca: p6MeasuredNumber(latest?.pca),
 };
}

/** Use the canonical monthly record. The EVM forecast is a separate estimate. */
export function projectManagementForecast(
 periodStart: string | null,
 canonicalPeriods: readonly FinancePeriod[] | null,
) {
 if (!periodStart || !canonicalPeriods) return financePeriodForecast({});
 const matching = canonicalPeriods.filter(row => row.period_start === periodStart);
 return financePeriodForecast(matching.length === 1 ? matching[0] : {});
}

/** Aggregate the monthly metrics view for a single reporting currency.
 * One unknown contribution invalidates that measure, without hiding the other series.
 */
export function monthlyProjectFinancialSeries(rows: readonly Record<string, unknown>[]) {
  const keys = ["pv", "ev", "ac", "production_amount"] as const;
  type Amounts = Record<(typeof keys)[number], number | null>;
  const empty = (): Amounts => ({ pv: 0, ev: 0, ac: 0, production_amount: 0 });
  const add = (left: number | null, right: number | null) =>
    left === null || right === null ? null : left + right;
  const months = new Map<string, Amounts>();
  for (const row of rows) {
    if (typeof row.period_start !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.period_start)) continue;
    const month = row.period_start.slice(0, 7);
    const totals = months.get(month) ?? empty();
    for (const key of keys) {
      const value = p6MeasuredNumber(row[key]);
      totals[key] = add(totals[key], value === null ? null : Math.round(value * 100));
    }
    months.set(month, totals);
  }
  const cumulative = empty();
  const euros = (cents: number | null) => cents === null ? null : cents / 100;
  return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, value]) => {
    cumulative.pv = add(cumulative.pv, value.pv);
    cumulative.ev = add(cumulative.ev, value.ev);
    cumulative.ac = add(cumulative.ac, value.ac);
    return {
      month,
      VP: euros(cumulative.pv),
      VA: euros(cumulative.ev),
      CR: euros(cumulative.ac),
      costs: euros(value.ac),
      production: euros(value.production_amount),
      margin: value.production_amount !== null && value.production_amount > 0 && value.ac !== null
        ? Math.round((1 - value.ac / value.production_amount) * 1000) / 10 : null,
    };
  });
}
