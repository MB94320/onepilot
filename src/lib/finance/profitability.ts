import {summarizeFinancePeriods, type FinancePeriod} from "../business/financePeriods.ts";
import {financialMarginRate} from "../business/financialMargin.ts";
import {financeCollectionCurrencyCode} from "./collectionCurrencyCoverage.ts";

type ProfitabilitySource = {
  projectId: string;
  projectLabel: string;
  clientId: string;
  clientLabel: string;
  currency: string | null;
  period: FinancePeriod;
};

export function financeProfitability(
  sources: readonly ProfitabilitySource[],
  dimension: "project" | "client",
  unassignedLabel: string,
) {
  const groups = new Map<string, {entityId: string; label: string; currency: string | null; periods: FinancePeriod[]}>();
  for (const source of sources) {
    const entityId = dimension === "project" ? source.projectId : source.clientId;
    const entityLabel = dimension === "project" ? source.projectLabel : source.clientLabel;
    const currency = financeCollectionCurrencyCode(source.currency);
    const id = JSON.stringify([entityId, currency]);
    const group = groups.get(id) ?? {entityId, label: entityId && entityLabel ? entityLabel : unassignedLabel, currency, periods: []};
    group.periods.push(source.period);
    groups.set(id, group);
  }
  return [...groups].map(([id, {entityId, label, currency, periods}]) => {
    const {totals, margin} = summarizeFinancePeriods(periods);
    return {
      id, entityId, label, currency,
      periodCount: periods.length,
      production: currency ? totals.production : null,
      costs: currency ? totals.costs : null,
      margin: currency ? margin : null,
      marginRate: currency ? financialMarginRate(totals.production, totals.costs) : null,
    };
  });
}
