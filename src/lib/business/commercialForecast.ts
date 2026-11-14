import { commercialOutcome, commerceMetrics, commerceProbability, type CommercialOpportunityMetric, type CommercialOrganizationMetric } from "./commerceMetrics.ts";
import { p6MeasuredNumber } from "../p6-ui/formatters.ts";

export type ForecastOpportunity = CommercialOpportunityMetric & { code: string };

/** Use the Commerce aggregation and preserve its missing measurements in the forecast presentation. */
export function commercialForecast<T extends CommercialOpportunityMetric>(opportunities: readonly T[], organizations: readonly CommercialOrganizationMetric[]) {
  const open = opportunities.filter((row) =>
    (row.currency ?? "EUR") === "EUR" &&
    !["archived", "cancelled"].includes(row.status.toLowerCase()) &&
    commercialOutcome(row) === null,
  );
  const rows = open.map((row) => {
    const measuredAmount = p6MeasuredNumber(row.estimated_revenue);
    const amount = measuredAmount !== null && measuredAmount >= 0 ? measuredAmount : null;
    const probability = commerceProbability(row.probability_percent);
    const weighted = amount === null || probability === null ? null : amount * probability / 100;
    return { ...row, probability_percent:probability, amount, weighted };
  });
  const metrics = commerceMetrics(opportunities, organizations);
  const observedMonths = new Map<string, { gross: number; weighted: number }>();
  for (const row of rows) {
    if (!row.target_date || !/^\d{4}-\d{2}-\d{2}$/.test(row.target_date)) continue;
    const month = row.target_date.slice(0, 7);
    const observed = observedMonths.get(month) ?? { gross: 0, weighted: 0 };
    if (row.amount !== null) observed.gross++;
    if (row.weighted !== null) observed.weighted++;
    observedMonths.set(month, observed);
  }
  const forecast = metrics.forecast.map((row) => {
    const observed = observedMonths.get(row.month);
    return {
      month: row.month,
      gross: observed?.gross ? row.gross : null,
      weighted: observed?.weighted ? row.weighted : null,
    };
  });

  return {
    rows,
    forecast,
    metrics,
    pipeline: rows.length && !rows.some((row) => row.amount !== null) ? null : metrics.pipeline,
    weighted: rows.length && !rows.some((row) => row.weighted !== null) ? null : metrics.weighted,
    hasMissingAmounts: rows.some((row) => row.amount === null || row.weighted === null),
  };
}
