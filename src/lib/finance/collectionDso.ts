import { realizedDSO, type ReceiptFact } from '../business/metrics.ts';

type DsoOutcome = Readonly<{
  days: number | null;
  coveredPeriods: number;
  totalPeriods: number;
  observedReceipts: number;
  reason: 'available' | 'empty' | 'incomplete' | 'mixed_currency';
}>;

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** Reconcile the exact requested invoice-period cohort before measuring receipts. */
export function readFinanceCollectionDso(
  tenant: string, periodIds: readonly string[], responses: readonly unknown[],
): DsoOutcome {
  const requested = new Set(periodIds);
  if (!tenant || requested.size !== periodIds.length) throw Error('FINANCE_COLLECTION_SCOPE_UNCONFIRMED');
  const returned = new Set<string>();
  const receipts: ReceiptFact[] = [];
  const currencies = new Set<string>();
  let coveredPeriods = 0;
  for (const body of responses) {
    if (!record(body) || body.organizationId !== tenant || !Array.isArray(body.periods)) throw Error('FINANCE_COLLECTION_SCOPE_UNCONFIRMED');
    for (const period of body.periods) {
      if (!record(period) || typeof period.id !== 'string' || !requested.has(period.id) ||
        returned.has(period.id) || !Array.isArray(period.facts) ||
        !['empty','incomplete','complete'].includes(String(period.coverage)))
        throw Error('FINANCE_COLLECTION_SCOPE_UNCONFIRMED');
      returned.add(period.id);
      if (period.coverage !== 'complete') {
        if (period.facts.length) throw Error('FINANCE_COLLECTION_SCOPE_UNCONFIRMED');
        if (period.coverage === 'empty') coveredPeriods++;
        continue;
      }
      if (typeof period.currency !== 'string' || !/^[A-Z]{3}$/.test(period.currency) ||
        typeof period.invoiceDate !== 'string' || !period.facts.length) throw Error('FINANCE_COLLECTION_FACT_UNCONFIRMED');
      coveredPeriods++;
      currencies.add(period.currency);
      for (const fact of period.facts) {
        if (!record(fact) || typeof fact.receiptDate !== 'string' || typeof fact.amount !== 'number')
          throw Error('FINANCE_COLLECTION_FACT_UNCONFIRMED');
        receipts.push({tenantId:tenant,invoiceId:period.id,invoiceDate:period.invoiceDate,receiptDate:fact.receiptDate,amount:fact.amount});
      }
    }
  }
  if (returned.size !== requested.size) throw Error('FINANCE_COLLECTION_SCOPE_UNCONFIRMED');
  const coverage = {coveredPeriods,totalPeriods:requested.size,observedReceipts:receipts.length};
  if (coveredPeriods!==requested.size) return {...coverage,days:null,reason:'incomplete'};
  if (currencies.size>1) return {...coverage,days:null,reason:'mixed_currency'};
  const result = realizedDSO(receipts,tenant);
  return {...coverage,days:result.value,reason:result.value===null?'empty':'available'};
}
