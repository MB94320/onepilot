import { resourceAnalysisPeriod } from './resourceAnalysisPeriod.ts';

type Period = { from: string; to: string };

export function validResourceDecisionPeriod({ from, to }: Period) {
  const period = resourceAnalysisPeriod({ mode: 'custom', today: from, offset: 0, scale: 'month', from, to });
  return !period.error && Date.parse(to) - Date.parse(from) <= 366 * 86_400_000;
}

export function resourceDecisionStaffingHref(orgId: string, view: 'employees' | 'alerts', { from, to }: Period) {
  if (!validResourceDecisionPeriod({ from, to })) return null;
  const query = new URLSearchParams({ charge_view: view, charge_period: 'custom', charge_from: from, charge_to: to });
  return '/' + encodeURIComponent(orgId) + '/rh/charge?' + query.toString();
}

export function resourceDecisionPopulation<T extends { employee_id: string }>(employeeIds: readonly string[], overview: readonly T[]) {
  const byId = new Map(overview.map(row => [row.employee_id, row]));
  return Array.from(new Set(employeeIds), id => ({ id, overview: byId.get(id) ?? null }));
}
