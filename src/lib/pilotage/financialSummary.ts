import {financialMarginRate} from "../business/financialMargin.ts";
import {financeLatestPortfolioForecast, summarizeFinancePeriods, type FinancePeriod} from "../business/financePeriods.ts";

type SourceRead = "complete" | "partial" | "unavailable";

export function pilotageFinancialSummary(rows: readonly FinancePeriod[], source: SourceRead) {
  const scopedRows = source === "complete" ? rows : [];
  const {totals, months, undatedPeriodCount} = summarizeFinancePeriods(scopedRows);
  const forecast = financeLatestPortfolioForecast(scopedRows);
  return {
    status: source === "complete" && rows.length === 0 ? "empty" : source,
    production: totals.production,
    cost: totals.costs,
    margin: financialMarginRate(totals.production, totals.costs),
    months,
    undatedPeriodCount,
    etc: forecast.etc,
    eac: forecast.eac,
    forecastProjectCount: forecast.projectCount,
    forecastIncompleteProjectCount: forecast.incompleteProjectCount,
    forecastExcludedPeriodCount: forecast.excludedPeriodCount,
  };
}
