import {p6MeasuredNumber} from '../p6-ui/formatters.ts';

export const financeValuationAlerts = ['valuation-receivables', 'valuation-billing', 'valuation-margin'] as const;
export type FinanceValuationAlert = typeof financeValuationAlerts[number];

type ValuationAlertPeriod = {
  outstanding: number | null;
  unbilled_revenue_amount: unknown;
  pca_amount: unknown;
  marginAmount: number | null;
  marginRate: number | null;
};

export function readFinanceValuationAlert(value: string): FinanceValuationAlert | null {
  return financeValuationAlerts.find(alert => alert === value) ?? null;
}

function positiveMeasure(value: unknown): boolean | null {
  const amount = p6MeasuredNumber(value);
  return amount === null ? null : amount > 0;
}

export function financeValuationAlertStatus(period: ValuationAlertPeriod, alert: FinanceValuationAlert) {
  if (alert === 'valuation-receivables') return positiveMeasure(period.outstanding);
  if (alert === 'valuation-margin') {
    if (period.marginAmount === null) return null;
    return period.marginAmount < 0 || (period.marginRate !== null && period.marginRate < 10);
  }
  const unbilled = positiveMeasure(period.unbilled_revenue_amount);
  const deferred = positiveMeasure(period.pca_amount);
  if (unbilled === true || deferred === true) return true;
  return unbilled === null || deferred === null ? null : false;
}
