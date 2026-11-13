'use client';

import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useQuery} from '@tanstack/react-query';
import {Activity, CircleDollarSign, FolderKanban, TrendingUp} from 'lucide-react';
import {Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer} from 'recharts';
import {GoldenBlock, goldenInputClassName, goldenPrimaryButtonClassName, goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Accordion, P6Button, P6CoverageNotice, P6EmptyState, P6KpiCard, P6KpiGrid, P6PageHeader, P6PageShell, P6SemanticBadge} from '@/components/p6/P6Primitives';
import {P6ChartCard} from '@/components/p6/P6ChartCard';
import {P6ChartXAxis, P6ChartYAxis, P6ChartTooltip} from '@/components/p6/P6ChartFormatting';
import {P6ChartGrid} from '@/components/p6/P6ChartGrid';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import PageHelp from '@/components/ui/PageHelp';
import {formatP6Currency, formatP6Month, formatP6Number} from '@/lib/p6-ui/formatters';
import {p6ChartMotion} from '@/lib/p6-ui/chartStyle';
import {requestPilotageAuthority} from '@/lib/pilotage/authorization';
import {executiveProjectStatus, executiveScopeHref, type executiveDashboard, type ExecutiveProject, type ExecutiveRead, type ExecutiveScope} from '@/lib/pilotage/executiveDashboard';
import {pilotageProjectDetailHref, pilotageProjectRegisterHref} from '@/lib/pilotage/projectScope';
import {getPilotageExecutiveCopy} from './pilotageExecutiveCopy';

type DashboardProps = {
  orgId: string;
  organization: string;
  scope: ExecutiveScope;
  projects: ExecutiveRead<ExecutiveProject>;
  financeState: ExecutiveRead<never>['state'];
  canReadFinance: boolean;
  summary: ReturnType<typeof executiveDashboard>;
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

function ExecutiveWorkspace({orgId, organization, scope, projects, financeState, canReadFinance, summary}: DashboardProps) {
  const language = useP6SelectorLanguage();
  const copy = getPilotageExecutiveCopy(language);
  const locale = language === 'EN' ? 'en' : 'fr';
  const router = useRouter();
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
  const policy = (modules: readonly string[]) => {
    const authorize = async (action: 'read' | 'export') => {
      const [decision, response] = await Promise.all([
        requestPilotageAuthority(orgId, 'dashboard', action),
        fetch('/api/ui-context?reference=' + encodeURIComponent(orgId), {cache: 'no-store', credentials: 'same-origin'}),
      ]);
      if (action === 'export' && !decision.canExport) throw new Error(copy.denied);
      if (!response.ok) throw new Error(copy.denied);
      const context = await response.json() as {allowedModules?: unknown};
      const allowed = context.allowedModules;
      if (!Array.isArray(allowed) || !modules.every(module => allowed.includes(module))) throw new Error(copy.denied);
    };
    return {allowed: canExport, authorize: () => authorize('export'), copy: {allowed: canCopy, authorize: () => authorize('read')}};
  };
  const number = (value: number | null) => formatP6Number(value, {locale, fallback: copy.notAvailable});
  const money = (value: number | null) => formatP6Currency(value, {locale, precision: 2, fallback: copy.notAvailable});
  const selected = summary.selected;
  const financeHref = canReadFinance && summary.validScope ? executiveScopeHref(orgId, scope, 'finance') : null;
  const registerHref = (register: 'reports' | 'objectives') => {
    if (!summary.validScope) return null;
    return selected ? pilotageProjectRegisterHref(orgId, register, selected.id)
      : '/' + encodeURIComponent(orgId) + '/pilotage/' + (register === 'reports' ? 'rapports' : 'objectifs');
  };
  const reportsHref = registerHref('reports');
  const objectivesHref = registerHref('objectives');
  const coverage = [
    !summary.validScope && copy.invalidScope,
    projects.state === 'denied' && copy.projectReadDenied,
    projects.state === 'unavailable' && copy.projectReadUnavailable,
    financeState === 'denied' && copy.financeReadDenied,
    financeState === 'unavailable' && projects.state === 'complete' && summary.validScope && copy.financeReadUnavailable,
    summary.currencyGap && copy.currencyGap,
    summary.missingAmounts && copy.amountGap,
    summary.undatedPeriodCount > 0 && copy.dateGap,
  ].filter((value): value is string => typeof value === 'string');
  const projectData = summary.statuses.map(({key, count}) => ({status: copy.statuses[key], count}));
  const financeData = summary.months.map(({key, production, costs}) => ({month: formatP6Month(key + '-01', {locale}), production, costs}));
  const financeSeries = [{key: 'production', label: copy.production, color: '#4f46e5'}, {key: 'costs', label: copy.cost, color: '#0d9488'}];
  const yearLabel = scope.year ?? copy.allYears;
  const projectLabel = selected ? selected.code + ' · ' + selected.name : summary.validScope ? copy.allProjects : copy.notAvailable;
  return <P6PageShell composition={{
    navigation: <nav aria-label={copy.navigation} className="flex flex-wrap gap-2">
      {reportsHref && <Link href={reportsHref} className={goldenSecondaryButtonClassName}>{copy.reports}</Link>}
      {objectivesHref && <Link href={objectivesHref} className={goldenSecondaryButtonClassName}>{copy.objectives}</Link>}
    </nav>,
    header: <P6PageHeader title={copy.title} context={organization} description={copy.description}
      helpAction={<PageHelp title={copy.title} content={copy.help}/>}
      primaryAction={financeHref ? <Link href={financeHref} className={goldenPrimaryButtonClassName}>{copy.finance}</Link> : undefined}/>,
    kpis: <P6KpiGrid>
      <P6KpiCard icon={FolderKanban} label={copy.portfolio} value={number(summary.portfolio)} description={copy.portfolioDetail}/>
      <P6KpiCard icon={Activity} label={copy.production} value={money(summary.production)} description={copy.productionDetail} accent="indigo"/>
      <P6KpiCard icon={CircleDollarSign} label={copy.cost} value={money(summary.cost)} description={copy.costDetail} accent="sky"/>
      <P6KpiCard icon={TrendingUp} label={copy.margin} value={money(summary.margin)} description={copy.marginDetail}
        tone={summary.margin === null ? 'neutral' : summary.margin < 0 ? 'warning' : 'success'}/>
    </P6KpiGrid>,
    scope: <P6Accordion title={copy.scope + ' · ' + projectLabel + ' · ' + yearLabel}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{copy.scopeHelp}</p>
      <form key={String(scope.projectId) + '/' + String(scope.year)} className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        router.push(executiveScopeHref(orgId, {projectId: String(values.get('project') ?? '') || null, year: String(values.get('year') ?? '') || null}));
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
    {(summary.blocked.length > 0 || (summary.margin !== null && summary.margin < 0)) && <GoldenBlock title={copy.alerts} semantic="alert">
      <div className="space-y-3">
        {summary.blocked.length > 0 && <P6CoverageNotice title={copy.alertProject + ' · ' + number(summary.blocked.length)} tone="warning">
          <p>{copy.alertProjectDetail}</p>
          <ul className="mt-1 max-h-40 list-disc space-y-1 overflow-y-auto ps-4">{summary.blocked.map(project => {
            const href = pilotageProjectDetailHref(orgId, project.id);
            return <li key={project.id}>{href ? <Link className="underline" href={href}>{project.code} · {project.name}</Link> : project.name}
              {project.project_manager_name ? ' · ' + project.project_manager_name : ''}</li>;
          })}</ul>
        </P6CoverageNotice>}
        {summary.margin !== null && summary.margin < 0 && <P6CoverageNotice title={copy.alertFinance + ' · ' + money(summary.margin)} tone="warning"
          action={financeHref ? <Link className={goldenSecondaryButtonClassName} href={financeHref}>{copy.finance}</Link> : undefined}>
          {copy.alertFinanceDetail}
        </P6CoverageNotice>}
      </div>
    </GoldenBlock>}
    <P6ChartGrid>
      <P6ExportPolicyProvider value={policy(['projects'])}>
        <P6ChartCard title={copy.portfolioChart} description={copy.portfolioChartDetail} canCopy={canCopy} canExport={canExport}
          exportConfig={{type: 'bar', data: projectData, nameKey: 'status', columnLabels: {status: copy.status}, series: [{key: 'count', label: copy.projects, color: '#4f46e5'}]}}>
          <ResponsiveContainer width="100%" height="100%"><BarChart data={projectData}>
            <CartesianGrid vertical={false} stroke="var(--p6-table-border)"/><P6ChartXAxis dataKey="status"/><P6ChartYAxis allowDecimals={false}/><P6ChartTooltip/>
            <Bar dataKey="count" name={copy.projects} fill="#4f46e5" {...p6ChartMotion}/>
          </BarChart></ResponsiveContainer>
        </P6ChartCard>
      </P6ExportPolicyProvider>
      <P6ExportPolicyProvider value={policy(['projects', 'finance'])}>
        <P6ChartCard title={copy.financeChart} description={copy.financeChartDetail} canCopy={canCopy} canExport={canExport}
          exportConfig={{type: 'line', data: financeData, nameKey: 'month', unit: '€', columnLabels: {month: copy.month}, series: financeSeries}}>
          <ResponsiveContainer width="100%" height="100%"><LineChart data={financeData}>
            <CartesianGrid vertical={false} stroke="var(--p6-table-border)"/><P6ChartXAxis dataKey="month"/><P6ChartYAxis width={90}/><P6ChartTooltip/><Legend/>
            {financeSeries.map(series => <Line key={series.key} dataKey={series.key} name={series.label} stroke={series.color} strokeWidth={2} {...p6ChartMotion}/>)}
          </LineChart></ResponsiveContainer>
        </P6ChartCard>
      </P6ExportPolicyProvider>
    </P6ChartGrid>
    {projects.state === 'complete' && summary.validScope && <P6ExportPolicyProvider value={policy(['projects'])}>
      <P6DataTable label={copy.portfolio} rows={summary.visible} canCopy={canCopy} canExport={canExport} emptyTitle={copy.noRows}
        columns={[
          {key: 'code', label: copy.code, value: row => row.code, filter: {kind: 'text'}},
          {key: 'name', label: copy.project, value: row => row.name, filter: {kind: 'text'}, render: row => {
            const href = pilotageProjectDetailHref(orgId, row.id);
            return href ? <Link className="underline" href={href} aria-label={copy.viewProject + ' · ' + row.name}>{row.name}</Link> : row.name;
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
