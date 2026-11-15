import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {financeReceivable,type FinancePeriod} from '../business/financePeriods.ts';
import {financeReceivableReconciliation} from './receivableReconciliation.ts';

export const financeValuationAlerts = ['valuation-receivables', 'valuation-billing', 'valuation-margin'] as const;
export type FinanceValuationAlert = typeof financeValuationAlerts[number];

type ValuationAlertPeriod = FinancePeriod & {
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

function openReceivable(period:ValuationAlertPeriod):boolean|null {
  const {outstanding,terminalAttested}=financeReceivable(period);
  if(terminalAttested===true)return false;
  if(terminalAttested===false||outstanding===null)return null;
  const reconciliation=financeReceivableReconciliation({
    outstandingAmount:outstanding,invoiced:period.invoiced_amount,collected:period.collected_amount,
  });
  return reconciliation.state==='complete'?outstanding>0:null;
}

export function financeValuationAlertStatus(period: ValuationAlertPeriod, alert: FinanceValuationAlert) {
  if (alert === 'valuation-receivables') return openReceivable(period);
  if (alert === 'valuation-margin') {
    if (period.marginAmount === null) return null;
    return period.marginAmount < 0 || (period.marginRate !== null && period.marginRate < 10);
  }
  const unbilled = positiveMeasure(period.unbilled_revenue_amount);
  const deferred = positiveMeasure(period.pca_amount);
  if (unbilled === true || deferred === true) return true;
  return unbilled === null || deferred === null ? null : false;
}
