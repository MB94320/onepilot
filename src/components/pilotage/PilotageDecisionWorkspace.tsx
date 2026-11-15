'use client';

import Link from 'next/link';
import {GoldenBlock, goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6BusinessAlert} from '@/components/p6/P6BusinessAlert';
import {P6CoverageNotice, P6EmptyState, P6SemanticBadge} from '@/components/p6/P6Primitives';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import type {GoldenColumn} from '@/components/golden/GoldenTable';
import type {P6ExportPolicy} from '@/lib/p6-ui/exportAuthorization';
import {formatP6Currency, formatP6Date, formatP6Number} from '@/lib/p6-ui/formatters';
import {executiveBudgetSourceHref, executiveCollectionsHref, executiveFinancialDecisions, executiveMarginSourceHref, executiveProjectStatus, executivePromiseSourceHref, executiveReceivableSourceHref,
  type executiveDashboard, type ExecutiveRead, type ExecutiveScope} from '@/lib/pilotage/executiveDashboard';
import {executiveObjectiveHref,executiveObjectiveMeasurementHref,executiveObjectiveSourceHref,type ExecutiveObjectiveReading} from '@/lib/pilotage/executiveSignals';
import {pilotageProjectDetailHref} from '@/lib/pilotage/projectScope';
import {pilotageDecisionCoverage,pilotageDecisionCoverageStates,pilotageDecisionState,pilotageProjectDecisionCoverage} from '@/lib/pilotage/decisionCoverage';
import {getPilotageDecisionCopy} from './pilotageDecisionCopy';
import {getPilotageExecutiveCopy} from './pilotageExecutiveCopy';

type Summary = ReturnType<typeof executiveDashboard>;
type FinanceRow = Summary['projectFinance'][number];

export function PilotageDecisionWorkspace({orgId, scope, summary, financeState, objectives, canReadFinance, canWriteObjectives, language, exportPolicy}: {
  orgId: string; scope: ExecutiveScope; summary: Summary; financeState: ExecutiveRead<never>['state'];
  objectives:{state:ExecutiveRead<never>['state'];measurementState:ExecutiveRead<never>['state'];rows:readonly ExecutiveObjectiveReading[]};
  canReadFinance: boolean; canWriteObjectives: boolean; language: string; exportPolicy: P6ExportPolicy;
}) {
  if (!summary.validScope) return null;
  const copy = getPilotageDecisionCopy(language);
  const shared = getPilotageExecutiveCopy(language);
  const locale = language === 'EN' ? 'en' : 'fr';
  const number = (value: number | null) => formatP6Number(value, {locale});
  const money = (value: number | null, currency: string | null) => currency
    ? formatP6Currency(value, {locale, precision: 2, currency, fallback: shared.notAvailable})
    : shared.notAvailable;
  const date = (value: string | null) => formatP6Date(value, {locale, fallback: shared.notAvailable});
  const decisions = executiveFinancialDecisions(summary.projectFinance);
  const coverage = pilotageDecisionCoverage(summary.projectFinance);
  const decisionState=pilotageDecisionState(summary.portfolio,financeState,
    summary.currencyGap || (summary.unmatchedPeriodCount ?? 0) > 0,coverage);
  const complete = decisionState==='complete';
  const objectiveCoverageComplete=objectives.state==='complete'&&objectives.measurementState==='complete'
    &&objectives.rows.every(row=>!row.measurementAmbiguous);
  const objectiveAttention=objectives.state==='complete'?objectives.rows.filter(row=>row.attention!==null):[];
  const hasDecisions = summary.blocked.length > 0 || decisions.margin.length > 0 || decisions.overdue.length > 0 || decisions.undated.length > 0 || decisions.reconcile.length > 0 || decisions.budget.length > 0 || decisions.promise.length > 0 || objectiveAttention.length > 0;
  const projectScope = (id: string) => ({projectId: id, year: scope.year});
  const projectName = (row: Pick<FinanceRow, 'code' | 'name'>) => [row.code, row.name].filter(Boolean).join(' · ');
  const projectLink = (row: Pick<FinanceRow, 'id' | 'code' | 'name'>) => {
    const href = pilotageProjectDetailHref(orgId, row.id);
    return href ? <Link className={goldenSecondaryButtonClassName} href={href} aria-label={copy.project + ' · ' + projectName(row)}>{projectName(row)}</Link> : projectName(row);
  };
  const objectiveHref=(row:ExecutiveObjectiveReading)=>executiveObjectiveSourceHref(orgId,row,scope,true)
    ?? executiveObjectiveHref(orgId,scope.projectId,row.id,false,scope.year,true);
  const objectiveMeasurementHref=(row:ExecutiveObjectiveReading)=>
    executiveObjectiveMeasurementHref(canWriteObjectives,orgId,row,scope);
  const financialGroups = [
    {key:'margin', title:copy.deficit, impact:copy.deficitImpact, recommendation:copy.deficitAction, rows:decisions.margin,
      measure:(row:FinanceRow) => money(row.margin,row.currency), href:(id:string) => executiveMarginSourceHref(orgId, projectScope(id)), link:copy.marginSource},
    {key:'overdue', title:copy.overdue, impact:copy.overdueImpact, recommendation:copy.overdueAction, rows:decisions.overdue,
      measure:(row:FinanceRow) => [money(row.overdue,row.currency), row.earliestDueDate && date(row.earliestDueDate)].filter(Boolean).join(' · '),
      href:(id:string,row:FinanceRow) => executiveReceivableSourceHref(orgId,id,row.overdueSource)
        ?? executiveCollectionsHref(orgId, projectScope(id), 'overdue'), link:copy.collections},
    {key:'undated', title:copy.undated, impact:copy.undatedImpact, recommendation:copy.undatedAction, rows:decisions.undated,
      measure:(row:FinanceRow) => money(row.undated,row.currency), href:(id:string,row:FinanceRow) => executiveReceivableSourceHref(orgId,id,row.undatedSource)
        ?? executiveCollectionsHref(orgId, projectScope(id), 'undated'), link:copy.collections},
    {key:'reconcile', title:copy.reconcile, impact:copy.reconcileImpact, recommendation:copy.reconcileAction, rows:decisions.reconcile,
      measure:(row:FinanceRow) => copy.reconcileMeasure(row.reconciliationIssueCount ?? 0,row.reconciliationState==='partial'),
      href:(id:string,row:FinanceRow) => executiveReceivableSourceHref(orgId,id,row.reconciliationSource)
        ?? executiveCollectionsHref(orgId, projectScope(id), 'reconcile'), link:copy.reconcileSource},
    {key:'budget', title:copy.budget, impact:copy.budgetImpact, recommendation:copy.budgetAction, rows:decisions.budget,
      measure:(row:FinanceRow) => copy.budgetMeasure(money(row.eac,row.currency),money(row.baselineBudget,row.currency),money(row.budgetVariance===null?null:-row.budgetVariance,row.currency)),
      href:(id:string,row:FinanceRow) => executiveBudgetSourceHref(orgId,id,row.budgetSource)
        ?? executiveMarginSourceHref(orgId,projectScope(id)), link:copy.marginSource},
    {key:'promise', title:copy.promise, impact:copy.promiseImpact, recommendation:copy.promiseAction, rows:decisions.promise,
      measure:(row:FinanceRow) => copy.promiseMeasure(row.promiseCount??0,row.promiseReasons.date_due,row.promiseReasons.missing_date,row.promiseReasons.invalid_date,row.promiseState==='partial'),
      href:(id:string,row:FinanceRow) => executivePromiseSourceHref(orgId,id,row.promiseSource)
        ?? executiveCollectionsHref(orgId,projectScope(id),'promise'), link:copy.promiseSource},
  ];
  const financeMeasurement = (value: number | null, state: FinanceRow['marginState'], currency:string|null) =>
    value !== null ? money(value,currency) : state === 'empty' ? copy.noPeriod : state === 'partial' ? copy.partial : copy.noFinance;
  const projectStatus = (row: FinanceRow) => executiveProjectStatus(row.status);
  const displayStatus = (row: FinanceRow) => shared.statuses[projectStatus(row)];
  const displayCoverage = (row: FinanceRow) => copy.coverageStates[pilotageProjectDecisionCoverage(row)];
  const coverageTone = {measured:'success', empty:'neutral', partial:'warning', unavailable:'warning'} as const;
  const columns: GoldenColumn<FinanceRow>[] = [
    {key:'name', label:shared.project, value:projectName, filter:{kind:'text'}, render:row => <div>{projectLink(row)}
      {row.project_manager_name && <p className="text-xs text-slate-600 dark:text-slate-300">{row.project_manager_name}</p>}</div>},
    {key:'status', label:shared.status, value:projectStatus, displayValue:displayStatus,
      filter:{kind:'status',options:[...new Set(summary.projectFinance.map(projectStatus))].map(value=>({value,label:shared.statuses[value]}))},
      render:row => <P6SemanticBadge label={displayStatus(row)} semanticValue={row.status}/>},
    {key:'coverage', label:copy.coverage, value:pilotageProjectDecisionCoverage, displayValue:displayCoverage,
      filter:{kind:'status',options:pilotageDecisionCoverageStates.map(value=>({value,label:copy.coverageStates[value]}))},
      render:row => {
        const state=pilotageProjectDecisionCoverage(row);
        return <P6SemanticBadge label={copy.coverageStates[state]} semanticValue={state} tone={coverageTone[state]}/>;
      }},
    {key:'currency', label:copy.currency, value:row => row.currency ?? 'unknown', displayValue:row => row.currency ?? copy.unknownCurrency,
      filter:{kind:'status',options:[...new Set(summary.projectFinance.map(row=>row.currency ?? 'unknown'))].map(value=>({value,label:value==='unknown'?copy.unknownCurrency:value}))}},
    {key:'periodCount', label:copy.periodCount, value:row => financeState === 'complete' ? row.periodCount : null,
      displayValue:row => financeState === 'complete' ? number(row.periodCount) : copy.noFinance},
    {key:'production', label:shared.production, value:row => row.production, displayValue:row => financeMeasurement(row.production, row.marginState,row.currency)},
    {key:'cost', label:shared.cost, value:row => row.cost, displayValue:row => financeMeasurement(row.cost, row.marginState,row.currency)},
    {key:'margin', label:shared.margin, value:row => row.margin, displayValue:row => financeMeasurement(row.margin, row.marginState,row.currency)},
    {key:'baselineBudget', label:copy.budgetLabel, value:row => row.baselineBudget, displayValue:row => financeMeasurement(row.baselineBudget, row.budgetState,row.currency)},
    {key:'etc', label:copy.etcLabel, value:row => row.etc, displayValue:row => financeMeasurement(row.etc, row.budgetState,row.currency)},
    {key:'eac', label:copy.eacLabel, value:row => row.eac, displayValue:row => financeMeasurement(row.eac, row.budgetState,row.currency)},
    {key:'budgetVariance', label:copy.budgetVariance, value:row => row.budgetVariance, displayValue:row => financeMeasurement(row.budgetVariance, row.budgetState,row.currency)},
    {key:'invoiced', label:shared.invoiced, value:row => row.invoiced, displayValue:row => financeMeasurement(row.invoiced, row.billingState,row.currency)},
    {key:'collected', label:shared.collected, value:row => row.collected, displayValue:row => financeMeasurement(row.collected, row.billingState,row.currency)},
    {key:'outstanding', label:shared.outstanding, value:row => row.outstanding, displayValue:row => financeMeasurement(row.outstanding, row.receivableState,row.currency)},
    {key:'overdue', label:copy.overdue, value:row => row.overdue, displayValue:row => financeMeasurement(row.overdue, row.receivableState,row.currency)},
    {key:'undated', label:copy.undated, value:row => row.undated, displayValue:row => financeMeasurement(row.undated, row.receivableState,row.currency)},
    {key:'financeSource', label:copy.financeSource, value:row => row.periodCount > 0 ? copy.finance : copy.noPeriod,
      render:row => row.periodCount > 0 ? <Link href={executiveMarginSourceHref(orgId, projectScope(row.id))}
        aria-label={copy.marginSource + ' · ' + projectName(row)} className={goldenSecondaryButtonClassName}>{copy.marginSource}</Link> : copy.noPeriod},
  ];
  return <>
    <GoldenBlock title={copy.title} subtitle={copy.subtitle} semantic="alert">
      <div className="space-y-3">
        {decisionState==='empty'&&<P6EmptyState title={copy.noPortfolio} description={copy.noPortfolioDetail}/>}
        {(decisionState==='partial'||decisionState==='unavailable') && <P6CoverageNotice title={copy.incomplete} tone="warning"><p>{copy.incompleteDetail}</p><p>{copy.coverageCounts(coverage.measured,coverage.empty,coverage.partial,coverage.unavailable)}</p></P6CoverageNotice>}
        {!objectiveCoverageComplete&&<P6CoverageNotice title={copy.objectiveUnavailable} tone="warning">{copy.objectiveUnavailableDetail}</P6CoverageNotice>}
        {complete && objectiveCoverageComplete && !hasDecisions && <P6EmptyState title={copy.empty} description={copy.emptyDetail}/>}
        {summary.blocked.length > 0 && <P6BusinessAlert title={shared.alertProject + ' · ' + number(summary.blocked.length)} tone="warning" impact={copy.blockedImpact}
          source={copy.projectSource} recommendation={shared.alertProjectDetail}
          observed={<ul className="max-h-52 list-disc space-y-1 overflow-y-auto ps-4">{summary.blocked.map(project => <li key={project.id}>
            {projectLink(project)}{project.project_manager_name ? ' · ' + project.project_manager_name : ''}
          </li>)}</ul>}/>}
        {canReadFinance && financialGroups.map(group => group.rows.length > 0 && <P6BusinessAlert key={group.key}
          title={group.title + ' · ' + number(group.rows.length)} tone={group.key === 'undated' || group.key === 'promise' ? 'warning' : 'risk'}
          impact={group.impact} source={copy.financeSource} recommendation={group.recommendation}
          observed={<ul className="max-h-52 space-y-2 overflow-y-auto">{group.rows.map(row => <li key={row.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{projectName(row)} · {group.measure(row)}</span>
            <Link href={group.href(row.id,row)} aria-label={group.link + ' · ' + projectName(row)}
              className={goldenSecondaryButtonClassName}>{group.link}</Link>
          </li>)}</ul>}/>)}
        {objectiveAttention.length>0&&<P6BusinessAlert title={copy.objectiveAttention+' · '+number(objectiveAttention.length)} tone="warning"
          impact={copy.objectiveImpact} source={copy.objectiveSource} recommendation={copy.objectiveAction}
          observed={<ul className="max-h-52 space-y-2 overflow-y-auto">{objectiveAttention.map(row=>{
            const measurementHref=objectiveMeasurementHref(row);
            return <li key={row.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{row.code} · {row.title} · {row.attention?copy.objectiveReasons[row.attention]:''}{row.attention==='regressing'&&row.previousMeasuredOn&&row.measuredOn?' · '+date(row.previousMeasuredOn)+' → '+date(row.measuredOn):''}{row.owner_name?' · '+row.owner_name:''}{row.target_date?' · '+date(row.target_date):''}</span>
              <Link href={objectiveHref(row)} aria-label={copy.openObjective+' · '+row.code+' · '+row.title} className={goldenSecondaryButtonClassName}>{copy.openObjective}</Link>
              {measurementHref&&<Link href={measurementHref} aria-label={copy.recordObjectiveMeasurement+' · '+row.code+' · '+row.title}
                className={goldenSecondaryButtonClassName}>{copy.recordObjectiveMeasurement}</Link>}
            </li>;
          })}</ul>}
        />}
      </div>
    </GoldenBlock>
    {summary.portfolio !== null && summary.portfolio > 0 && canReadFinance && <GoldenBlock title={copy.reconciliation} subtitle={copy.reconciliationDetail} semantic="finance">
      <P6ExportPolicyProvider value={exportPolicy}>
        <P6DataTable label={copy.reconciliation} rows={summary.projectFinance} columns={columns} contextKey="pilotage-reconciliation" selectablePageSize
          canCopy={exportPolicy.copy?.allowed === true} canExport={exportPolicy.allowed}
          emptyTitle={shared.noRows} minWidthClassName="min-w-[920px]"
          legend={summary.currencyGap || decisions.partial.some(row => row.currency === null) ? copy.currencyCaveat : undefined}
          exportConfig={{fileName:'p6one-pilotage-reconciliation', sheetName:copy.reconciliation,
            columns:columns.filter(column => column.key !== 'financeSource').map(column => ({
              key:column.key, label:column.label, value:column.displayValue ?? column.value,
            }))}}/>
      </P6ExportPolicyProvider>
    </GoldenBlock>}
  </>;
}
