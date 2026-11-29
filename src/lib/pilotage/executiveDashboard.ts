import {financePeriodSourceHref, financeReceivable, financeReceivableAlertMatches, summarizeFinancePeriods, type FinancePeriod} from '../business/financePeriods.ts';
import {financeBillingCollectionsRecordHref, financeReceivableAlertHref} from '../finance/billingCollectionsNavigation.ts';
import {dateDay} from '../business/calendar.ts';
import {financeCollectionCurrencyCode, financeCollectionCurrencyCoverage} from '../finance/collectionCurrencyCoverage.ts';
import {financeReceivableReconciliation} from '../finance/receivableReconciliation.ts';
import {financeCollectionPromiseReason, type FinanceCollectionPromiseReason} from '../finance/collectionPromise.ts';
import {readPilotageProjectScope} from './projectScope.ts';
import {executiveBudgetForecast} from './executiveBudgetForecast.ts';

export type ExecutiveProject = {
  id: string;
  code: string;
  name: string;
  status: string;
  currency: string | null;
  project_manager_name: string | null;
};
export type ExecutivePeriod = FinancePeriod & {id?: unknown; project_id: string; period_start: string; baseline_budget?: unknown; forecast_collection_date?: unknown};
export type ExecutiveReceivableSource = {periodId: string; periodStart: string};
export type ExecutiveScope = {projectId: string | null; year: string | null; valid: boolean};
export type ExecutiveFinanceCoverage = 'complete' | 'empty' | 'partial' | 'unavailable' | 'denied';
export type ExecutiveRead<Row> = {state: 'complete'; rows: Row[]} | {state: 'unavailable' | 'denied'; rows?: never};

type Search = Record<string, string | string[] | undefined>;
export function readExecutiveScope(search: Search): ExecutiveScope {
  const project = search.pilotage_project;
  const focus = readPilotageProjectScope({getAll: () => Array.isArray(project) ? project : project === undefined ? [] : [project]});
  const year = search.pilotage_year;
  const validYear = typeof year === 'string' && /^(?:19|20|21)\d{2}$/.test(year);
  return {
    projectId: focus?.projectId ?? null,
    year: validYear ? year : null,
    valid: (!focus || focus.projectId !== null) && (year === undefined || validYear),
  };
}

export function executiveScopeHref(orgId: string, scope: Pick<ExecutiveScope, 'projectId' | 'year'>, destination: 'pilotage' | 'finance' = 'pilotage') {
  const search = new URLSearchParams();
  if (scope.projectId) search.set(destination === 'finance' ? 'finance_project' : 'pilotage_project', scope.projectId);
  if (scope.year) search.set(destination === 'finance' ? 'finance_year' : 'pilotage_year', scope.year);
  const query = search.toString();
  return '/' + encodeURIComponent(orgId) + '/' + destination + (query ? '?' + query : '');
}

export function executiveCollectionsHref(orgId: string, scope: Pick<ExecutiveScope, 'projectId' | 'year'>, alert: 'overdue' | 'undated' | 'reconcile' | 'promise') {
  const financeHref = executiveScopeHref(orgId, scope, 'finance');
  return financeHref.replace(/\/finance(?=\?|$)/, '/finance/recouvrement')
    + (financeHref.includes('?') ? '&' : '?') + 'finance_alert=' + alert;
}

export function executivePromiseSourceHref(orgId:string,projectId:string,source:ExecutiveReceivableSource|null){
  return financeReceivableAlertHref(executiveReceivableSourceHref(orgId,projectId,source),'promise');
}

/** Drill down only when one canonical period fully explains the executive receivable signal. */
export function executiveReceivableSourceHref(
  orgId: string,
  projectId: string,
  source: ExecutiveReceivableSource | null,
) {
  return source
    ? financeBillingCollectionsRecordHref(orgId, projectId, source.periodId, source.periodStart)
    : null;
}

function singleReceivableSource(rows: readonly {period: ExecutivePeriod}[]): ExecutiveReceivableSource | null {
  if (rows.length !== 1 || typeof rows[0].period.id !== 'string') return null;
  return {periodId: rows[0].period.id, periodStart: rows[0].period.period_start};
}

/** Open the valuation register that owns production, cost and margin for the selected executive scope. */
export function executiveMarginSourceHref(orgId: string, scope: Pick<ExecutiveScope, 'projectId' | 'year'>) {
  return executiveScopeHref(orgId, scope, 'finance').replace(/\/finance(?=\?|$)/, '/finance/marges');
}

/** Open the exact Finance snapshot that owns the budget and EAC decision. */
export function executiveBudgetSourceHref(
  orgId: string,
  projectId: string,
  source: ExecutiveReceivableSource | null,
) {
  return source ? financePeriodSourceHref(orgId, 'marges', projectId, source.periodId, source.periodStart) : null;
}

const statuses = {
  draft: 'draft', planned: 'planned', open: 'open', active: 'active', in_progress: 'active',
  on_hold: 'on_hold', blocked: 'blocked', completed: 'closed', closed: 'closed',
  cancelled: 'cancelled', archived: 'archived',
} as const;
export type ExecutiveProjectStatus = typeof statuses[keyof typeof statuses] | 'unknown';
export function executiveProjectStatus(value: string): ExecutiveProjectStatus {
  return Object.hasOwn(statuses, value) ? statuses[value as keyof typeof statuses] : 'unknown';
}

export function executiveDashboard(
  projects: ExecutiveRead<ExecutiveProject>,
  periods: ExecutiveRead<ExecutivePeriod>,
  scope: ExecutiveScope,
  today = new Date().toISOString().slice(0, 10),
) {
  let validToday=true;
  try { dateDay(today); } catch { validToday=false; }
  const selected = scope.projectId && projects.state === 'complete'
    ? projects.rows.find(project => project.id === scope.projectId)
    : undefined;
  const validScope = scope.valid && (!scope.projectId || Boolean(selected));
  const visible = validScope && projects.state === 'complete' ? selected ? [selected] : projects.rows : [];
  const statusCounts = new Map<ExecutiveProjectStatus, number>();
  for (const project of visible) {
    const status = executiveProjectStatus(project.status);
    statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
  }
  const portfolio = validScope && projects.state === 'complete' ? visible.length : null;
  const visibleProjectIds = new Set(visible.map(project => project.id));
  const comparable = new Map(visible.map(project => [project.id, financeCollectionCurrencyCode(project.currency)]));
  const scopedPeriodRows = validScope && periods.state === 'complete' && projects.state === 'complete'
    ? periods.rows.filter(period => {
      if (scope.projectId && period.project_id !== scope.projectId) return false;
      if (!scope.year) return true;
      try {
        dateDay(period.period_start);
        return period.period_start.startsWith(scope.year + '-');
      } catch {
        return false;
      }
    })
    : [];
  const unmatchedPeriodCount = validScope && periods.state === 'complete' && projects.state === 'complete'
    ? scopedPeriodRows.filter(period => !visibleProjectIds.has(period.project_id)).length
    : null;
  const periodRows = scopedPeriodRows.filter(period => visibleProjectIds.has(period.project_id));
  const currencyCoverage = financeCollectionCurrencyCoverage(periodRows.map(period => comparable.get(period.project_id)));
  const currencyGap = periodRows.length > 0 && currencyCoverage.state !== 'single';
  const currency = currencyCoverage.state === 'single' ? currencyCoverage.currency : null;
  const finance = summarizeFinancePeriods(currencyGap ? [] : periodRows, today);
  const periodsByProject = new Map<string, ExecutivePeriod[]>();
  for (const row of periodRows) {
    const group = periodsByProject.get(row.project_id);
    if (group) group.push(row);
    else periodsByProject.set(row.project_id, [row]);
  }
  const projectFinance = visible.map(project => {
    const rows = periodsByProject.get(project.id) ?? [];
    const projectCurrency = comparable.get(project.id) ?? null;
    const comparableCurrency = projectCurrency !== null;
    const totals = summarizeFinancePeriods(comparableCurrency ? rows : [], today);
    const budgetForecast = comparableCurrency || rows.length === 0 ? executiveBudgetForecast(rows) : {
      state: 'partial' as const, budget: null, actualCost: null, etc: null, eac: null, variance: null, source: null,
    };
    const receivables = comparableCurrency ? rows.map(period => ({period, receivable: financeReceivable(period)})) : [];
    const reconciliations = comparableCurrency ? rows.map(period => ({
      period,
      reconciliation: financeReceivableReconciliation({
        outstandingAmount: period.outstanding_amount,
        invoiced: period.invoiced_amount,
        collected: period.collected_amount,
      }),
    })) : [];
    const reconciliationIssues = reconciliations.filter(row => row.reconciliation.state === 'invalid_amount'
      || row.reconciliation.state === 'overcollected' || row.reconciliation.state === 'outstanding_mismatch');
    const overdueRows = receivables.filter(row => financeReceivableAlertMatches(row.receivable, 'overdue', today));
    const undatedRows = receivables.filter(row => financeReceivableAlertMatches(row.receivable, 'undated', today));
    const promiseCandidates=receivables.filter(row=>String(row.period.collection_status??'').trim().toLowerCase()==='promise_received');
    const promiseRows=promiseCandidates.flatMap(row=>{
      const reason=financeCollectionPromiseReason({
        status:row.period.collection_status,outstanding:row.receivable.outstanding,
        forecastCollectionDate:row.period.forecast_collection_date,
      },today);
      return reason?[{...row,reason}]:[];
    });
    const promiseUnavailableCount=promiseCandidates.filter(row=>row.receivable.outstanding===null).length;
    const promiseReasons=promiseRows.reduce<Record<FinanceCollectionPromiseReason,number>>((counts,row)=>{
      counts[row.reason]++;return counts;
    },{missing_date:0,invalid_date:0,date_due:0});
    const marginState: ExecutiveFinanceCoverage = periods.state !== 'complete' ? periods.state : rows.length === 0 ? 'empty'
      : !comparableCurrency || totals.margin === null ? 'partial' : 'complete';
    const billingState: ExecutiveFinanceCoverage = periods.state !== 'complete' ? periods.state : rows.length === 0 ? 'empty'
      : !comparableCurrency || totals.totals.invoiced === null || totals.totals.collected === null ? 'partial' : 'complete';
    const receivableState: ExecutiveFinanceCoverage = periods.state !== 'complete' ? periods.state : rows.length === 0 ? 'empty'
      : !comparableCurrency || receivables.some(row => row.receivable.outstanding === null) ? 'partial' : 'complete';
    const reconciliationState: ExecutiveFinanceCoverage = periods.state !== 'complete' ? periods.state : rows.length === 0 ? 'empty'
      : !comparableCurrency || reconciliations.some(row => row.reconciliation.state === 'partial'
        || row.reconciliation.state === 'invalid_amount') ? 'partial' : 'complete';
    const budgetState: ExecutiveFinanceCoverage = periods.state !== 'complete' ? periods.state : budgetForecast.state;
    const promiseState: ExecutiveFinanceCoverage = periods.state !== 'complete' ? periods.state : rows.length === 0 ? 'empty'
      : !comparableCurrency || !validToday || promiseUnavailableCount > 0 ? 'partial' : 'complete';
    return {
      ...project, currency: projectCurrency, periodCount: rows.length,
      production: totals.totals.production, cost: totals.totals.costs, margin: totals.margin, marginState,
      invoiced: totals.totals.invoiced, collected: totals.totals.collected, billingState,
      outstanding: receivableState === 'complete' ? totals.totals.outstanding : null, receivableState,
      overdue: receivableState === 'complete' ? totals.totals.overdue : null,
      undated: receivableState === 'complete' ? totals.totals.undated : null,
      overdueCount: receivableState === 'complete' ? overdueRows.length : null,
      undatedCount: receivableState === 'complete' ? undatedRows.length : null,
      overdueSource: receivableState === 'complete' ? singleReceivableSource(overdueRows) : null,
      undatedSource: receivableState === 'complete' ? singleReceivableSource(undatedRows) : null,
      earliestDueDate: receivableState === 'complete' ? overdueRows.flatMap(row => row.receivable.dueDate ? [row.receivable.dueDate] : []).sort()[0] ?? null : null,
      reconciliationState,
      reconciliationIssueCount: periods.state === 'complete' && comparableCurrency ? reconciliationIssues.length : null,
      reconciliationSource: periods.state === 'complete' && comparableCurrency ? singleReceivableSource(reconciliationIssues) : null,
      baselineBudget: budgetState === 'complete' ? budgetForecast.budget : null,
      etc: periods.state === 'complete' ? budgetForecast.etc : null,
      eac: periods.state === 'complete' ? budgetForecast.eac : null,
      budgetVariance: budgetState === 'complete' ? budgetForecast.variance : null,
      budgetSource: budgetState === 'complete' ? budgetForecast.source : null,
      budgetState,
      promiseCount: periods.state === 'complete' && comparableCurrency && validToday ? promiseRows.length : null,
      promiseUnavailableCount: periods.state === 'complete' && comparableCurrency ? promiseUnavailableCount : null,
      promiseReasons,
      promiseSource: periods.state === 'complete' && comparableCurrency && validToday ? singleReceivableSource(promiseRows) : null,
      promiseState,
    };
  });
  const billingState: ExecutiveFinanceCoverage = periods.state !== 'complete' ? periods.state
    : projects.state !== 'complete' ? projects.state : periodRows.length === 0 ? 'empty'
      : currencyGap || (unmatchedPeriodCount ?? 0) > 0 || finance.totals.invoiced === null
        || finance.totals.collected === null || finance.totals.outstanding === null ? 'partial' : 'complete';
  return {
    validScope, selected, visible, portfolio, currency, currencyGap,
    production: finance.totals.production, cost: finance.totals.costs, margin: finance.margin,
    invoiced: finance.totals.invoiced, collected: finance.totals.collected,
    outstanding: finance.totals.outstanding, billingState,
    months: finance.months.map(({key, production, costs}) => ({key, production, costs})),
    billingMonths: finance.months.map(({key, invoiced, collected}) => ({key, invoiced, collected})),
    statuses: [...statusCounts].map(([key, count]) => ({key, count})),
    blocked: visible.filter(project => ['blocked', 'on_hold'].includes(executiveProjectStatus(project.status))),
    projectFinance,
    unmatchedPeriodCount,
    undatedPeriodCount: finance.undatedPeriodCount,
    missingAmounts: periodRows.length > 0 && !currencyGap && (finance.totals.production === null || finance.totals.costs === null),
    missingBillingAmounts: periodRows.length > 0 && !currencyGap
      && (finance.totals.invoiced === null || finance.totals.collected === null || finance.totals.outstanding === null),
  };
}

export function executiveFinancialDecisions(rows: ReturnType<typeof executiveDashboard>['projectFinance']) {
  return {
    margin: rows.filter(row => row.marginState === 'complete' && row.margin !== null && row.margin < 0)
      .sort((left, right) => left.margin! - right.margin!),
    overdue: rows.filter(row => row.receivableState === 'complete' && row.overdueCount !== null && row.overdueCount > 0)
      .sort((left, right) => (left.earliestDueDate ?? '').localeCompare(right.earliestDueDate ?? '')),
    undated: rows.filter(row => row.receivableState === 'complete' && row.undatedCount !== null && row.undatedCount > 0)
      .sort((left, right) => right.undatedCount! - left.undatedCount!),
    reconcile: rows.filter(row => row.reconciliationIssueCount !== null && row.reconciliationIssueCount > 0)
      .sort((left, right) => right.reconciliationIssueCount! - left.reconciliationIssueCount!),
    budget: rows.filter(row => row.budgetState === 'complete' && row.budgetVariance !== null && row.budgetVariance < 0)
      .sort((left, right) => left.budgetVariance! - right.budgetVariance!),
    promise: rows.filter(row => row.promiseCount !== null && row.promiseCount > 0)
      .sort((left, right) => right.promiseCount! - left.promiseCount!),
    partial: rows.filter(row => row.marginState === 'partial' || row.receivableState === 'partial'),
  };
}
