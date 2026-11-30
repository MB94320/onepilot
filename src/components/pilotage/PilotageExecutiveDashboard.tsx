'use client';

import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useQuery} from '@tanstack/react-query';
import {Activity, CircleDollarSign, FolderKanban, TrendingUp} from 'lucide-react';
import {Bar, BarChart, CartesianGrid, Legend, Line, LineChart} from 'recharts';
import {GoldenBlock, goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Accordion, P6Button, P6CoverageNotice, P6EmptyState, P6KpiCard, P6KpiGrid, P6PageHeader, P6PageShell, P6SemanticBadge} from '@/components/p6/P6Primitives';
import {P6ChartCard} from '@/components/p6/P6ChartCard';
import {ProjectTimeCostsPanel} from '@/components/finance/ProjectTimeCostsPanel';
import {P6ChartXAxis, P6ChartYAxis, P6ChartTooltip} from '@/components/p6/P6ChartFormatting';
import {P6ChartGrid} from '@/components/p6/P6ChartGrid';
import {P6BusinessAlert} from '@/components/p6/P6BusinessAlert';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6ViewSwitcher} from '@/components/p6/P6ViewSwitcher';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import PageHelp from '@/components/ui/PageHelp';
import {formatP6Currency, formatP6Date, formatP6Month, formatP6Number, formatP6Percent} from '@/lib/p6-ui/formatters';
import {p6ChartMotion} from '@/lib/p6-ui/chartStyle';
import {requestPilotageAuthority, type PilotageAuthorityScope} from '@/lib/pilotage/authorization';
import {executiveProjectStatus, executiveScopeHref, type executiveDashboard, type ExecutiveProject, type ExecutiveRead, type ExecutiveScope} from '@/lib/pilotage/executiveDashboard';
import {pilotageProjectDetailHref} from '@/lib/pilotage/projectScope';
import {executiveMilestoneHref, executiveObjectiveHref, executiveObjectiveSourceHref, executiveQualityActionHref, executiveRiskHref, executiveStaffingHref, type ExecutiveObjectiveReading, type ExecutiveSignals} from '@/lib/pilotage/executiveSignals';
import {qualityNcLabel} from '@/components/quality/qualityNcCopy';
import {getPilotageExecutiveCopy} from './pilotageExecutiveCopy';
import {getPilotageSignalsCopy} from './pilotageSignalsCopy';
import {PilotageDecisionWorkspace} from './PilotageDecisionWorkspace';
import {PilotageMeasuredPlot} from './PilotageMeasuredPlot';
import type {GoldenColumn} from '@/components/golden/GoldenTable';

const objectiveViewDefaults = {pilotage_objectives_view:'all'} as {pilotage_objectives_view:'all'|'attention'};

type DashboardProps = {
  orgId: string;
  organizationId: string;
  organization: string;
  scope: ExecutiveScope;
  projects: ExecutiveRead<ExecutiveProject>;
  financeState: ExecutiveRead<never>['state'];
  canReadFinance: boolean;
  canOpenTime: boolean;
  summary: ReturnType<typeof executiveDashboard>;
  signals: ExecutiveSignals;
  objectives: {state: ExecutiveRead<never>['state']; measurementState: ExecutiveRead<never>['state']; rows: ExecutiveObjectiveReading[]};
};

export function PilotageExecutiveDashboard(props: DashboardProps | {failure: 'denied' | 'unavailable'}) {
  const language = useP6SelectorLanguage();
  const copy = getPilotageExecutiveCopy(language);
  const router = useRouter();
  if ('failure' in props) return <P6PageShell composition={{
    header: <P6PageHeader title={copy.title} description={copy.description} helpAction={<PageHelp title={copy.title} content={copy.help}/>}/>,
  }}><P6CoverageNotice title={copy.coverage} tone={props.failure === 'denied' ? 'warning' : 'danger'}
    action={props.failure === 'unavailable' ? <P6Button onClick={() => router.refresh()}>{copy.retry}</P6Button> : undefined}>
    {copy[props.failure]}
  </P6CoverageNotice></P6PageShell>;
  return <ExecutiveWorkspace {...props}/>;
}

function ExecutiveWorkspace({orgId, organizationId, organization, scope, projects, financeState, canReadFinance, canOpenTime, summary, signals, objectives}: DashboardProps) {
  const language = useP6SelectorLanguage();
  const copy = getPilotageExecutiveCopy(language);
  const signalsCopy = getPilotageSignalsCopy(language);
  const locale = language === 'EN' ? 'en' : 'fr';
  const router = useRouter();
  const [objectiveView, setObjectiveView] = useWorkspaceQuery(objectiveViewDefaults);
  const readAuthority = useQuery({
    queryKey: ['pilotage-authority', orgId, 'dashboard', 'read'],
    queryFn: () => requestPilotageAuthority(orgId, 'dashboard', 'read'),
    retry: false,
  });
  const exportAuthority = useQuery({
    queryKey: ['pilotage-authority', orgId, 'dashboard', 'export'],
    queryFn: () => requestPilotageAuthority(orgId, 'dashboard', 'export'),
    retry: false,
  });
  const canCopy = readAuthority.data?.canRead === true && !readAuthority.isError;
  const canExport = exportAuthority.data?.canExport === true && !exportAuthority.isError;
  const objectiveExport = useQuery({
    queryKey: ['pilotage-authority', orgId, 'objectives', 'export'],
    queryFn: () => requestPilotageAuthority(orgId, 'objectives', 'export'),
    enabled: summary.validScope && objectives.state === 'complete' && objectives.rows.length > 0,
    retry: false,
  });
  const objectiveWrite = useQuery({
    queryKey: ['pilotage-authority', orgId, 'objectives', 'write'],
    queryFn: () => requestPilotageAuthority(orgId, 'objectives', 'write'),
    enabled: summary.validScope && objectives.state === 'complete'
      && ((!scope.projectId && objectives.rows.length === 0) || objectives.rows.some(row => row.attention !== null)),
    retry: false,
  });
  const canWriteObjectives = objectiveWrite.data?.canWrite === true && !objectiveWrite.isError && !objectiveWrite.isFetching;
  const canCreateObjective = !scope.projectId && canWriteObjectives;
  const policy = (modules: readonly string[], authorityScope: PilotageAuthorityScope = 'dashboard') => {
    const authorize = async (action: 'read' | 'export') => {
      const [decision, response] = await Promise.all([
        requestPilotageAuthority(orgId, authorityScope, action),
        fetch('/api/ui-context?reference=' + encodeURIComponent(orgId), {cache: 'no-store', credentials: 'same-origin'}),
      ]);
      if (action === 'export' && !decision.canExport) throw new Error(copy.denied);
      if (!response.ok) throw new Error(copy.denied);
      const context = await response.json() as {allowedModules?: unknown};
      const allowed = context.allowedModules;
      if (!Array.isArray(allowed) || !modules.every(module => allowed.includes(module))) throw new Error(copy.denied);
    };
    const allowed = authorityScope === 'objectives' ? objectiveExport.data?.canExport === true && !objectiveExport.isError : canExport;
    return {allowed, authorize: () => authorize('export'), copy: {allowed: canCopy, authorize: () => authorize('read')}};
  };
  const number = (value: number | null) => formatP6Number(value, {locale, fallback: copy.notAvailable});
  const currencyMoney = (value: number | null, currency: string | null) => currency
    ? formatP6Currency(value, {locale, precision: 2, currency, fallback: copy.notAvailable})
    : copy.notAvailable;
  const money = (value: number | null) => currencyMoney(value, 'EUR');
  const financeMoney = (value: number | null) => currencyMoney(value, summary.currency);
  const financeChartValue = (value: unknown) => financeMoney(typeof value === 'number' && Number.isFinite(value) ? value : null);
  const percent = (value: number | null) => formatP6Percent(value, {locale, precision: 1, fallback: copy.notAvailable});
  const date = (value: string | null) => formatP6Date(value, {locale, fallback: copy.notAvailable});
  const selected = summary.selected;
  const financeHref = canReadFinance && summary.validScope ? executiveScopeHref(orgId, scope, 'finance') : null;
  const coverage = [
    !summary.validScope && copy.invalidScope,
    projects.state === 'denied' && copy.projectReadDenied,
    projects.state === 'unavailable' && copy.projectReadUnavailable,
    financeState === 'denied' && copy.financeReadDenied,
    financeState === 'unavailable' && projects.state === 'complete' && summary.validScope && copy.financeReadUnavailable,
    summary.currencyGap && copy.currencyGap,
    summary.missingAmounts && copy.amountGap,
    summary.missingBillingAmounts && copy.billingGap,
    summary.unmatchedPeriodCount !== null && summary.unmatchedPeriodCount > 0 && copy.financeProjectGap(summary.unmatchedPeriodCount),
    summary.undatedPeriodCount > 0 && copy.dateGap,
  ].filter((value): value is string => typeof value === 'string');
  const projectData = summary.statuses.map(({key, count}) => ({status: copy.statuses[key], count}));
  const billingByMonth = new Map(summary.billingMonths.map(row => [row.key, row]));
  const financeData = summary.months.map(({key, production, costs}) => ({
    month: formatP6Month(key + '-01', {locale}), production, costs,
    invoiced: billingByMonth.get(key)?.invoiced ?? null,
    collected: billingByMonth.get(key)?.collected ?? null,
  }));
  const financeSeries = [
    {key: 'production', label: copy.production, color: '#4f46e5'},
    {key: 'costs', label: copy.cost, color: '#0d9488'},
    {key: 'invoiced', label: copy.invoiced, color: '#f59e0b'},
    {key: 'collected', label: copy.collected, color: '#10b981'},
  ];
  const financeExportSeries = financeSeries.map(series => ({...series, label: summary.currency ? `${series.label} (${summary.currency})` : series.label}));
  const yearLabel = scope.year ?? copy.allYears;
  const projectLabel = selected ? selected.code + ' · ' + selected.name : summary.validScope ? copy.allProjects : copy.notAvailable;
  const root = '/' + encodeURIComponent(orgId);
  const projectQuery = selected ? '&projectId=' + encodeURIComponent(selected.id) : '';
  const domainSignals = [
    {key: 'commerce', label: signalsCopy.commerce, description: signalsCopy.commerceDetail, value: money(signals.commerce.value),
      href: root + '/commerce/previsions', link: signalsCopy.commerceLink, state: signals.commerce.state},
    {key: 'staffing', label: signalsCopy.staffing, description: scope.year ? signalsCopy.staffingPeriodDetail(scope.year) : signalsCopy.staffingDetail, value: percent(signals.staffing.value),
      href: executiveStaffingHref(orgId, scope) ?? root + '/rh/charge?charge_view=needs', link: signalsCopy.staffingLink, state: signals.staffing.state},
    {key: 'milestones', label: signalsCopy.milestones, description: signalsCopy.milestonesDetail, value: number(signals.milestones.value),
      href: selected ? root + '/projects/' + selected.id + '?view=planning' : root + '/projects/timeline', link: signalsCopy.milestonesLink, state: signals.milestones.state},
    {key: 'documents', label: signalsCopy.documents, description: signalsCopy.documentsDetail, value: number(signals.documents.value),
      href: root + '/documents?ged_view=review', link: signalsCopy.documentsLink, state: signals.documents.state},
    {key: 'quality', label: signalsCopy.quality, description: signalsCopy.qualityDetail, value: number(signals.quality.value),
      href: root + '/qualite/actions?view=pilotage' + projectQuery, link: signalsCopy.qualityLink, state: signals.quality.state},
    {key: 'risks', label: signalsCopy.risks, description: signalsCopy.risksDetail, value: number(signals.risks.value),
      href: root + '/qualite/risques?view=pilotage' + projectQuery, link: signalsCopy.risksLink, state: signals.risks.state},
  ];
  const milestoneEvidence = signals.milestones.state === 'complete' || signals.milestones.state === 'partial'
    ? signals.milestones.evidence : undefined;
  const milestoneCopy = signalsCopy.milestoneEvidence;
  const qualityEvidence = signals.quality.state === 'complete' || signals.quality.state === 'partial'
    ? signals.quality.evidence : undefined;
  const qualityCopy = signalsCopy.qualityEvidence;
  const capaClosures = signals.quality.closures;
  const riskEvidence = signals.risks.state === 'complete' || signals.risks.state === 'partial'
    ? signals.risks.evidence : undefined;
  const riskCopy = signalsCopy.riskEvidence;
  const blockedObjectives = objectives.rows.filter(row => row.attention === 'blocked');
  const overdueObjectives = objectives.rows.filter(row => row.attention === 'overdue');
  const missingObjectives = objectives.rows.filter(row => row.attention === 'missing');
  const regressingObjectives = objectives.rows.filter(row => row.attention === 'regressing');
  const missingPeriodMeasurementCount = objectives.rows.filter(row => row.missingPeriodMeasurement).length;
  const ambiguousMeasurementCount = objectives.rows.filter(row => row.measurementAmbiguous).length;
  const attentionView = objectiveView.pilotage_objectives_view === 'attention';
  const objectivesHref = executiveObjectiveHref(orgId, selected?.id, undefined, false, scope.year, attentionView);
  const visibleObjectives = attentionView ? objectives.rows.filter(row => row.attention !== null) : objectives.rows;
  const objectiveValue = (value: number | null, unit: string) => value === null ? copy.notAvailable
    : unit === '%' ? percent(value) : unit === 'EUR' || unit === '€' ? money(value) : formatP6Number(value, {locale, precision: 2}) + (unit ? ' ' + unit : '');
  const objectiveHref = (row:ExecutiveObjectiveReading) => executiveObjectiveSourceHref(orgId, row, scope, attentionView)
    ?? executiveObjectiveHref(orgId, selected?.id, row.id, false, scope.year, attentionView);
  const objectiveStatus = (row: ExecutiveObjectiveReading) => Object.hasOwn(signalsCopy.statuses,row.status)
    ? signalsCopy.statuses[row.status as keyof typeof signalsCopy.statuses] : copy.statuses.unknown;
  const objectiveColumns: GoldenColumn<ExecutiveObjectiveReading>[] = [
    {key:'code', label:signalsCopy.columns.code, value:row=>row.code},
    {key:'title', label:signalsCopy.objective, value:row=>row.title, filter:{kind:'text'},
      render:row=><Link className={goldenSecondaryButtonClassName} href={objectiveHref(row)}>{row.title}</Link>},
    {key:'status', label:copy.status, value:objectiveStatus, filter:{kind:'status'},
      render:row=><P6SemanticBadge semanticValue={row.status} label={objectiveStatus(row)}/>},
    {key:'owner', label:signalsCopy.columns.owner, value:row=>row.owner_name, filter:{kind:'text'}},
    {key:'actual', label:signalsCopy.actual, value:row=>row.current, displayValue:row=>objectiveValue(row.current,row.unit)},
    {key:'target', label:signalsCopy.target, value:row=>row.target, displayValue:row=>objectiveValue(row.target,row.unit)},
    {key:'gap', label:signalsCopy.gap, value:row=>row.gap, displayValue:row=>objectiveValue(row.gap,row.unit)},
    {key:'progress', label:signalsCopy.progress, value:row=>row.progress, displayValue:row=>percent(row.progress)},
    {key:'measuredOn', label:signalsCopy.measurementDate, value:row=>row.measuredOn, displayValue:row=>date(row.measuredOn)},
    {key:'source', label:signalsCopy.source, value:row=>row.measurementAmbiguous?signalsCopy.ambiguousMeasurement:row.periodMeasurementUnavailable?signalsCopy.periodMeasurementUnavailable:row.missingPeriodMeasurement?signalsCopy.noPeriodMeasurement:row.fromRegister?signalsCopy.registerValue:signalsCopy.datedMeasure},
    {key:'targetSource', label:signalsCopy.targetSource, value:row=>row.targetFromMeasurement?signalsCopy.datedMeasure:signalsCopy.registerValue},
    {key:'due', label:signalsCopy.due, value:row=>row.target_date, displayValue:row=>date(row.target_date)},
  ];
  const objectivePolicy = policy(selected ? ['projects'] : [], 'objectives');
  return <P6PageShell composition={{
    header: <P6PageHeader title={copy.title} context={organization} description={copy.description}
      helpAction={<PageHelp title={copy.title} content={copy.help}/>}
      primaryAction={financeHref ? <Link href={financeHref} className={goldenPrimaryButtonClassName}>{copy.finance}</Link> : undefined}/>,
    kpis: <P6KpiGrid>
      <P6KpiCard icon={FolderKanban} label={copy.portfolio} value={number(summary.portfolio)} description={copy.portfolioDetail}/>
      <P6KpiCard icon={Activity} label={copy.production} value={financeMoney(summary.production)} description={copy.productionDetail} accent="indigo"/>
      <P6KpiCard icon={CircleDollarSign} label={copy.cost} value={financeMoney(summary.cost)} description={copy.costDetail} accent="sky"/>
      <P6KpiCard icon={TrendingUp} label={copy.margin} value={financeMoney(summary.margin)} description={copy.marginDetail}
        tone={summary.margin === null ? 'neutral' : summary.margin < 0 ? 'warning' : 'success'}/>
    </P6KpiGrid>,
    scope: <P6Accordion title={copy.scope + ' · ' + projectLabel + ' · ' + yearLabel}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{copy.scopeHelp}</p>
      <form key={String(scope.projectId) + '/' + String(scope.year)} className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const href = executiveScopeHref(orgId, {projectId: String(values.get('project') ?? '') || null, year: String(values.get('year') ?? '') || null});
        const view = attentionView ? 'pilotage_objectives_view=attention' : '';
        router.push(view ? href + (href.includes('?') ? '&' : '?') + view : href);
      }}>
        <label className="min-w-0 space-y-1 text-sm"><span>{copy.project}</span><select name="project" defaultValue={selected?.id ?? ''} className={goldenInputClassName} disabled={projects.state !== 'complete'}>
          <option value="">{copy.allProjects}</option>
          {projects.rows?.map(project => <option key={project.id} value={project.id}>{project.code} · {project.name}</option>)}
        </select></label>
        <label className="space-y-1 text-sm"><span>{copy.period}</span><input name="year" type="number" min={1900} max={2199} step={1}
          className={goldenInputClassName} defaultValue={scope.year ?? ''} placeholder={copy.allYears}/></label>
        <P6Button type="submit" variant="primary">{copy.apply}</P6Button>
        <Link href={executiveScopeHref(orgId, {projectId: null, year: null})} className={goldenSecondaryButtonClassName}>{copy.reset}</Link>
      </form>
    </P6Accordion>,
  }}>
    {coverage.length > 0 && <P6CoverageNotice title={copy.coverage} tone="warning"
      action={projects.state === 'unavailable' || (financeState === 'unavailable' && summary.validScope) ? <P6Button onClick={() => router.refresh()}>{copy.retry}</P6Button> : undefined}>
      <ul className="list-disc space-y-1 ps-4">{coverage.map(message => <li key={message}>{message}</li>)}</ul>
    </P6CoverageNotice>}
    {scope.valid && canReadFinance && <ProjectTimeCostsPanel organizationId={organizationId} orgId={orgId}
      projectId={scope.projectId} projectLabel={selected?.code} year={scope.year} consumer="pilotage" canOpenTime={canOpenTime}/>}
    {summary.validScope && <GoldenBlock title={signalsCopy.title} subtitle={signalsCopy.subtitle}>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {domainSignals.map(signal => <div key={signal.key} className="min-w-0 space-y-1 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <dt className="text-sm font-semibold">{signal.label}</dt>
          <dd className="text-sm">{signal.state === 'complete' ? signal.value : signalsCopy.states[signal.state]}</dd>
          <dd className="text-xs text-slate-600 dark:text-slate-300">{signal.description}</dd>
          {signal.state !== 'denied' && signal.state !== 'notApplicable' &&
            <dd><Link className={goldenSecondaryButtonClassName} href={signal.href}>{signal.link}</Link></dd>}
        </div>)}
      </dl>
    </GoldenBlock>}
    {summary.validScope && milestoneEvidence && (milestoneEvidence.confirmedCount > 0 || milestoneEvidence.unqualifiedCount > 0) &&
      <P6BusinessAlert tone="warning" title={milestoneCopy.title} source={milestoneCopy.source} recommendation={milestoneCopy.recommendation}
        observed={<div className="space-y-2">
          <p>{milestoneEvidence.confirmedCount > 0 && <>{milestoneCopy.confirmed} · {number(milestoneEvidence.confirmedCount)}</>}
            {milestoneEvidence.confirmedCount > 0 && milestoneEvidence.unqualifiedCount > 0 && <> · </>}
            {milestoneEvidence.unqualifiedCount > 0 && <>{milestoneCopy.unqualified} · {number(milestoneEvidence.unqualifiedCount)}</>}</p>
          {milestoneEvidence.milestones.length < milestoneEvidence.confirmedCount && <p>{milestoneCopy.shown} · {number(milestoneEvidence.milestones.length)} / {number(milestoneEvidence.confirmedCount)}</p>}
          {milestoneEvidence.milestones.length > 0 && <P6Accordion title={(locale==='fr'?'Jalons concernés':'Affected milestones')+' · '+number(milestoneEvidence.milestones.length)}><ul className="list-disc space-y-1 ps-4">
            {milestoneEvidence.milestones.map(milestone => {
              const href = executiveMilestoneHref(orgId, milestone);
              const label = milestone.code + ' · ' + milestone.name;
              return <li key={milestone.id}>{href ? <Link href={href} prefetch={false} className={goldenSecondaryButtonClassName}>{label}</Link> : label}
                {' · ' + milestoneCopy.due + ' ' + date(milestone.due)}
              </li>;
            })}
          </ul></P6Accordion>}
        </div>}/>
    }
    {summary.validScope && qualityEvidence && (qualityEvidence.confirmedCount > 0 || qualityEvidence.undatedCount > 0) &&
      <P6BusinessAlert tone="warning" title={qualityCopy.title} source={qualityCopy.source} recommendation={qualityCopy.recommendation}
        observed={<div className="space-y-2">
          <p>{qualityCopy.confirmed} · {number(qualityEvidence.confirmedCount)}{qualityEvidence.undatedCount > 0 && <> · {qualityCopy.undated} · {number(qualityEvidence.undatedCount)}</>}</p>
          {qualityEvidence.actions.length < qualityEvidence.confirmedCount && <p>{qualityCopy.shown} · {number(qualityEvidence.actions.length)} / {number(qualityEvidence.confirmedCount)}</p>}
          {qualityEvidence.actions.length > 0 && <P6Accordion title={(locale==='fr'?'Actions concernées':'Affected actions')+' · '+number(qualityEvidence.actions.length)}><ul className="list-disc space-y-1 ps-4">
            {qualityEvidence.actions.map(action => {
              const href = executiveQualityActionHref(orgId, action);
              const label = action.code + ' · ' + action.title;
              return <li key={action.id}>{href ? <Link href={href} prefetch={false} className={goldenSecondaryButtonClassName}>{label}</Link> : label}
                {' · ' + qualityCopy.due + ' ' + date(action.due)}{action.owner ? ' · ' + qualityCopy.owner + ' ' + action.owner : ''}
              </li>;
            })}
          </ul></P6Accordion>}
        </div>}
        action={<P6Button onClick={() => router.refresh()}>{qualityCopy.retry}</P6Button>}
      />}
    {summary.validScope && capaClosures && capaClosures.count > 0 &&
      <GoldenBlock title={signalsCopy.capaClosures.title + ' · ' + number(capaClosures.count)} subtitle={signalsCopy.capaClosures.detail}>
        <ul className="space-y-2">
          {capaClosures.actions.map(action => {
            const href = executiveQualityActionHref(orgId, action);
            return <li className="flex flex-wrap items-center gap-2" key={action.id}>
              {href && <Link href={href} prefetch={false} className={goldenSecondaryButtonClassName}>{action.code} · {action.title}</Link>}
              <span>{signalsCopy.capaClosures.closedOn} {date(action.closedOn)}</span>
            </li>;
          })}
        </ul>
      </GoldenBlock>}
    {summary.validScope && riskEvidence && (riskEvidence.confirmedCount > 0 || riskEvidence.unqualifiedCount > 0) &&
      <P6BusinessAlert tone="risk" title={riskCopy.title} source={riskCopy.source} recommendation={riskCopy.recommendation}
        observed={<div className="space-y-2">
          <p>{riskEvidence.confirmedCount > 0 && <>{riskCopy.confirmed} · {number(riskEvidence.confirmedCount)}</>}
            {riskEvidence.confirmedCount > 0 && riskEvidence.unqualifiedCount > 0 && <> · </>}
            {riskEvidence.unqualifiedCount > 0 && <>{riskCopy.unqualified} · {number(riskEvidence.unqualifiedCount)}</>}</p>
          {riskEvidence.risks.length < riskEvidence.confirmedCount && <p>{riskCopy.shown} · {number(riskEvidence.risks.length)} / {number(riskEvidence.confirmedCount)}</p>}
          {riskEvidence.risks.length > 0 && <P6Accordion title={(locale==='fr'?'Risques concernés':'Affected risks')+' · '+number(riskEvidence.risks.length)}><ul className="list-disc space-y-1 ps-4">
            {riskEvidence.risks.map(risk => {
              const href = executiveRiskHref(orgId, risk);
              const label = risk.code + ' · ' + risk.title;
              return <li key={risk.id}>{href ? <Link href={href} prefetch={false} className={goldenSecondaryButtonClassName}>{label}</Link> : label}
                {' · ' + riskCopy.score + ' ' + number(risk.score) + '/16'}</li>;
            })}
          </ul></P6Accordion>}
        </div>}/>
    }
    {summary.validScope && signals.risks.treatmentSourceState === 'unavailable' &&
      <P6CoverageNotice tone="warning" title={locale==='fr'?'Plans de traitement indisponibles':'Risk treatment plans unavailable'}>
        {locale==='fr'?'Le registre des actions est indisponible. La criticité reste calculée depuis le registre des risques.':'The action register is unavailable. Risk scores still come from the risk register.'}
      </P6CoverageNotice>}
    {summary.validScope && !!signals.risks.treatments?.length &&
      <GoldenBlock title={locale==='fr'?'Plans de traitement des risques':'Risk treatment plans'}>
        <ul className="space-y-2">
          {signals.risks.treatments.map(({risk,action,status})=>{
            const riskHref=executiveRiskHref(orgId,risk);
            const actionHref=executiveQualityActionHref(orgId,action);
            return <li key={action.id} className="text-sm">
              {riskHref?<Link href={riskHref} prefetch={false} className={goldenSecondaryButtonClassName}>{risk.code}</Link>:risk.code}
              {' · '+risk.title+' · '+number(risk.score)+'/16 · '}
              {actionHref?<Link href={actionHref} prefetch={false} className={goldenSecondaryButtonClassName}>{[action.code,action.title].join(" · ")}</Link>:[action.code,action.title].join(" · ")}
              {' · '+formatP6Date(action.due,{locale})}
              {action.owner?' · '+action.owner:''}
              <P6SemanticBadge semanticValue={status} label={qualityNcLabel('action_status',status,locale==='en')}/>
            </li>;
          })}
        </ul>
      </GoldenBlock>}
    <PilotageDecisionWorkspace orgId={orgId} scope={scope} summary={summary} financeState={financeState}
      objectives={objectives} canReadFinance={canReadFinance} canWriteObjectives={canWriteObjectives}
      language={language} exportPolicy={policy(['projects', 'finance'])}/>
    <P6ChartGrid>
      <P6ExportPolicyProvider value={policy(['projects'])}>
        <P6ChartCard title={copy.portfolioChart} description={copy.portfolioChartDetail} canCopy={canCopy} canExport={canExport}
          exportConfig={{type: 'bar', data: projectData, nameKey: 'status', columnLabels: {status: copy.status}, series: [{key: 'count', label: copy.projects, color: '#4f46e5'}]}}>
          <PilotageMeasuredPlot><BarChart data={projectData} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--p6-table-border)"/><P6ChartXAxis dataKey="status"/><P6ChartYAxis allowDecimals={false}/><P6ChartTooltip/>
            <Bar dataKey="count" name={copy.projects} fill="#4f46e5" {...p6ChartMotion}/>
          </BarChart></PilotageMeasuredPlot>
        </P6ChartCard>
      </P6ExportPolicyProvider>
      {financeState==='denied'||financeState==='unavailable' ?
        <P6CoverageNotice title={copy.financeChart} tone="warning">
          {financeState==='denied'?copy.financeReadDenied:copy.financeReadUnavailable}
        </P6CoverageNotice> :
        <P6ExportPolicyProvider value={policy(['projects', 'finance'])}>
        <P6ChartCard title={copy.financeChart} description={summary.currency?copy.financeChartDetailForCurrency(summary.currency):copy.financeChartDetail} canCopy={canCopy} canExport={canExport}
          exportConfig={{type: 'line', data: financeData, nameKey: 'month', unit: summary.currency??undefined, columnLabels: {month: copy.month}, series: financeExportSeries}}>
          <PilotageMeasuredPlot><LineChart data={financeData} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--p6-table-border)"/><P6ChartXAxis dataKey="month"/><P6ChartYAxis width={90} tickFormatter={financeChartValue}/><P6ChartTooltip formatter={(value,name)=>[financeChartValue(value),name]}/><Legend/>
            {financeSeries.map(series => <Line key={series.key} dataKey={series.key} name={series.label} stroke={series.color} strokeWidth={2} dot={{r:3}} {...p6ChartMotion}/>)}
          </LineChart></PilotageMeasuredPlot>
        </P6ChartCard>
      </P6ExportPolicyProvider>}
    </P6ChartGrid>
    {summary.validScope && <GoldenBlock title={signalsCopy.objectives} subtitle={signalsCopy.objectivesSubtitle} semantic="operational">
      {objectives.state !== 'complete' ? <P6CoverageNotice title={copy.coverage} tone="warning">{signalsCopy.objectiveUnavailable}</P6CoverageNotice>
        : objectives.rows.length === 0 ? <P6EmptyState title={signalsCopy.objectiveEmpty} description={signalsCopy.objectiveEmptyDetail}
          action={canCreateObjective
            ? <Link href={executiveObjectiveHref(orgId, null, undefined, true, scope.year, attentionView)} className={goldenPrimaryButtonClassName}>{signalsCopy.objectiveCreate}</Link>
            : <Link href={objectivesHref} className={goldenSecondaryButtonClassName}>{signalsCopy.objectiveRegister}</Link>}/>
        : <div className="space-y-3">
          {objectives.measurementState !== 'complete' && <P6CoverageNotice title={copy.coverage} tone="warning">{signalsCopy.measurementsUnavailable}</P6CoverageNotice>}
          {missingPeriodMeasurementCount > 0 && <P6CoverageNotice title={copy.coverage} tone="warning">{signalsCopy.periodMeasurementsMissing(missingPeriodMeasurementCount)}</P6CoverageNotice>}
          {ambiguousMeasurementCount > 0 && <P6CoverageNotice title={copy.coverage} tone="warning">{signalsCopy.ambiguousMeasurements(ambiguousMeasurementCount)}</P6CoverageNotice>}
          {([{rows: blockedObjectives, title: signalsCopy.blockedObjectives, description: signalsCopy.blockedObjectivesDetail},
            {rows: overdueObjectives, title: signalsCopy.overdueObjectives, description: signalsCopy.overdueObjectivesDetail},
            {rows: missingObjectives, title: signalsCopy.missingObjectives, description: signalsCopy.missingObjectivesDetail},
            {rows: regressingObjectives, title: signalsCopy.regressingObjectives, description: signalsCopy.regressingObjectivesDetail}]).map(alert =>
            alert.rows.length > 0 && <P6BusinessAlert key={alert.title} title={alert.title + ' · ' + number(alert.rows.length)} tone="warning"
              recommendation={alert.description} observed={<P6Accordion title={locale==='fr'?'Voir les objectifs concernés':'View affected objectives'}><ul className="list-disc space-y-1 ps-4">{alert.rows.map(row => <li key={row.id}>
                <Link className={goldenSecondaryButtonClassName} href={objectiveHref(row)}>{row.code} · {row.title}</Link>
                {row.owner_name ? ' · ' + row.owner_name : ''}{row.target_date ? ' · ' + date(row.target_date) : ''}
              </li>)}</ul></P6Accordion>}/>)}
          <div className="flex flex-wrap items-center gap-3">
            <P6ViewSwitcher label={signalsCopy.objectiveView} value={attentionView?'attention':'all'}
              items={[{key:'all',label:signalsCopy.allObjectives},{key:'attention',label:signalsCopy.attentionObjectives}]}
              onChange={pilotage_objectives_view=>setObjectiveView({pilotage_objectives_view})}/>
            <Link href={objectivesHref} className={goldenSecondaryButtonClassName}>{signalsCopy.objectiveRegister}</Link>
          </div>
          <P6ExportPolicyProvider value={objectivePolicy}>
            <P6DataTable label={signalsCopy.objectives} rows={visibleObjectives} copyMode="data" canCopy={canCopy} canExport={objectivePolicy.allowed}
              columns={objectiveColumns} minWidthClassName="min-w-[1020px]" emptyTitle={signalsCopy.noAttention} emptyDescription={signalsCopy.noAttentionDetail}
              exportConfig={{fileName:'p6one-objectives',sheetName:signalsCopy.objectives,columns:objectiveColumns.map(column=>({
                key:column.key,label:column.label,value:column.displayValue??column.value,
              }))}}/>
          </P6ExportPolicyProvider>
        </div>}
    </GoldenBlock>}
    {projects.state === 'complete' && summary.validScope && !canReadFinance && <P6ExportPolicyProvider value={policy(['projects'])}>
      <P6DataTable label={copy.portfolio} rows={summary.visible} canCopy={canCopy} canExport={canExport} emptyTitle={copy.noRows}
        columns={[
          {key: 'code', label: copy.code, value: row => row.code, filter: {kind: 'text'}},
          {key: 'name', label: copy.project, value: row => row.name, filter: {kind: 'text'}, render: row => {
            const href = pilotageProjectDetailHref(orgId, row.id);
            return href ? <Link className={goldenSecondaryButtonClassName} href={href} aria-label={copy.viewProject + ' · ' + row.name}>{row.name}</Link> : row.name;
          }},
          {key: 'status', label: copy.status, value: row => copy.statuses[executiveProjectStatus(row.status)], filter: {kind: 'status'},
            render: row => <P6SemanticBadge semanticValue={row.status} label={copy.statuses[executiveProjectStatus(row.status)]}/>},
          {key: 'owner', label: copy.owner, value: row => row.project_manager_name, filter: {kind: 'text'}},
        ]}/>
    </P6ExportPolicyProvider>}
    {financeState === 'complete' && summary.validScope && !summary.currencyGap && !summary.missingAmounts && summary.production === null &&
      <P6EmptyState title={copy.emptyFinance}/>}
  </P6PageShell>;
}
