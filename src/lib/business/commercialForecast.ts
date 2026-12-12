import { commercialOutcome, commerceMetrics, commerceProbability, type CommercialOpportunityMetric, type CommercialOrganizationMetric } from "./commerceMetrics.ts";
import { p6MeasuredNumber } from "../p6-ui/formatters.ts";
import { dateDay } from "./calendar.ts";

export type ForecastOpportunity = CommercialOpportunityMetric & { code: string };

export type ForecastDateQuery = { forecastFrom?: string | null; forecastTo?: string | null; forecastDateMode?: string | null; forecastMonth?: string | null };

function forecastDay(value: string | null | undefined) {
  if (!value) return "";
  try {
    dateDay(value);
    return value;
  } catch {
    return "";
  }
}

export function commercialForecastDateScope(query: ForecastDateQuery = {}) {
  if (query.forecastDateMode === "undated") return { from: "", to: "", month: "", undated: true, active: true, invalid: false };
  const from = forecastDay(query.forecastFrom);
  const to = forecastDay(query.forecastTo);
  const month = query.forecastMonth && /^\d{4}-\d{2}$/.test(query.forecastMonth) && forecastDay(query.forecastMonth+"-01") ? query.forecastMonth : "";
  const invalid = Boolean((query.forecastMonth && !month) || (query.forecastFrom && !from) || (query.forecastTo && !to) || (from && to && from > to));
  return { from, to, month, undated: false, active: Boolean(from || to || month || invalid), invalid };
}

export function commercialForecastDateMatches(targetDate: string | null, scope: ReturnType<typeof commercialForecastDateScope>) {
  if (scope.invalid) return false;
  if (!scope.active) return true;
  const date = forecastDay(targetDate);
  if (scope.undated) return !date;
  return Boolean(date && (!scope.month || date.startsWith(scope.month+"-")) && (!scope.from || date >= scope.from) && (!scope.to || date <= scope.to));
}

export function commercialForecastOpportunityIsOpen(row:Pick<CommercialOpportunityMetric,'status'|'stage'|'commercial_outcome'>){
  return !["archived", "cancelled"].includes(row.status.toLowerCase()) && commercialOutcome(row) === null;
}
/** Use the Commerce aggregation and preserve its missing measurements in the forecast presentation. */
export function commercialForecast<T extends CommercialOpportunityMetric>(opportunities: readonly T[], organizations: readonly CommercialOrganizationMetric[]) {
  const normalized = opportunities.map((row) => ({ ...row, target_date: forecastDay(row.target_date) || null }));
  const open = normalized.filter((row) =>
    (row.currency ?? "EUR") === "EUR" && commercialForecastOpportunityIsOpen(row),
  );
  const rows = open.map((row) => {
    const measuredAmount = p6MeasuredNumber(row.estimated_revenue);
    const amount = measuredAmount !== null && measuredAmount >= 0 ? measuredAmount : null;
    const probability = commerceProbability(row.probability_percent);
    const weighted = amount === null || probability === null ? null : amount * probability / 100;
    return { ...row, probability_percent:probability, amount, weighted };
  });
  const metrics = commerceMetrics(normalized, organizations);

  return {
    rows,
    forecast: metrics.forecast,
    metrics,
    pipeline: metrics.pipeline,
    weighted: metrics.weighted,
    hasMissingAmounts: rows.some((row) => row.amount === null || row.weighted === null),
  };
}
