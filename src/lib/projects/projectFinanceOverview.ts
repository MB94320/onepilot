import {p6MeasuredNumber,p6SumMeasuredNumbers} from '../p6-ui/formatters.ts';
import {measuredIndex,measuredVariance} from './projectHealthProjection.ts';
import {financePeriodForecast,type FinancePeriod} from '../business/financePeriods.ts';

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
