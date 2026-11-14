import {financePeriodSourceHref} from '../business/financePeriods.ts';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const month = /^\d{4}-(?:0[1-9]|1[0-2])$/;

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

function id(value: unknown) {
  return typeof value === 'string' && uuid.test(value) ? value.toLowerCase() : null;
}

function periodStart(value: unknown) {
  if (typeof value !== 'string') return null;
  const candidate = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return null;
  const parsed = new Date(candidate + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === candidate
    ? candidate : null;
}

/** Resolve a measurement to one persisted Finance period. The month snapshot is
 * never sufficient on its own: project, tenant route, active row and uniqueness
 * must also agree, otherwise navigation fails closed. */
export function objectiveMeasurementFinanceHref(
  organization: string,
  objectiveProjectId: unknown,
  measurement: unknown,
  periods: readonly unknown[],
  financeAllowed: boolean,
): string | null {
  if (!financeAllowed || !organization.trim()) return null;
  const projectId = id(objectiveProjectId);
  const source = record(measurement);
  const sourcePeriod = typeof source.sourcePeriod === 'string' && month.test(source.sourcePeriod)
    ? source.sourcePeriod : null;
  if (!projectId || source.source !== 'finance' || !sourcePeriod) return null;

  const matches = new Map<string, {id: string; start: string}>();
  for (const value of periods) {
    const row = record(value);
    if (row.archived_at !== null && row.archived_at !== undefined && row.archived_at !== '') continue;
    const periodId = id(row.id), rowProjectId = id(row.project_id), start = periodStart(row.period_start);
    if (!periodId || rowProjectId !== projectId || !start || start.slice(0, 7) !== sourcePeriod) continue;
    matches.set(periodId, {id: periodId, start});
  }
  if (matches.size !== 1) return null;
  const [period] = matches.values();
  return financePeriodSourceHref(organization, 'marges', projectId, period.id, period.start);
}
