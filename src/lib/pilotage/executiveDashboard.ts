import {summarizeFinancePeriods, type FinancePeriod} from '../business/financePeriods.ts';
import {dateDay} from '../business/calendar.ts';
import {readPilotageProjectScope} from './projectScope.ts';

export type ExecutiveProject = {
  id: string;
  code: string;
  name: string;
  status: string;
  currency: string | null;
  project_manager_name: string | null;
};
export type ExecutivePeriod = FinancePeriod & {project_id: string; period_start: string};
export type ExecutiveScope = {projectId: string | null; year: string | null; valid: boolean};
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
) {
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
  const comparable = new Map(visible.map(project => [project.id, project.currency?.trim().toUpperCase()]));
  const periodRows = validScope && periods.state === 'complete' && projects.state === 'complete'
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
  const currencyGap = periodRows.some(period => comparable.get(period.project_id) !== 'EUR');
  const finance = summarizeFinancePeriods(currencyGap ? [] : periodRows);
  return {
    validScope, selected, visible, portfolio, currencyGap,
    production: finance.totals.production, cost: finance.totals.costs, margin: finance.margin,
    months: finance.months.map(({key, production, costs}) => ({key, production, costs})),
    statuses: [...statusCounts].map(([key, count]) => ({key, count})),
    blocked: visible.filter(project => ['blocked', 'on_hold'].includes(executiveProjectStatus(project.status))),
    undatedPeriodCount: finance.undatedPeriodCount,
    missingAmounts: periodRows.length > 0 && !currencyGap && (finance.totals.production === null || finance.totals.costs === null),
  };
}
