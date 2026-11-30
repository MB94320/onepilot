import {dateDay} from '../business/calendar.ts';
import {commercialForecast} from '../business/commercialForecast.ts';
import {commercialOutcome, type CommercialOpportunityMetric} from '../business/commerceMetrics.ts';
import type {DocumentReviewEntry} from '../business/documentReferences.ts';
import {qualityActionDueDate, qualityActionIsOpen, qualityActionNeedsEffectiveness} from '../business/qualityRecords.ts';
import {riskScore} from '../business/taxonomies.ts';
import {resourceStaffingDemandCoverage} from '../hr/resourceStaffing.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {pilotageObjectiveProgress} from './objectiveMeasurements.ts';
import {objectiveMeasurementRecordParameter} from './objectiveMeasurementHistory.ts';
import {pilotageRecordProjectIds, pilotageRowsForProject} from './projectScope.ts';
import {executiveScopeHref, readExecutiveScope, type ExecutiveScope} from './executiveDashboard.ts';

export type SignalState = 'complete' | 'empty' | 'partial' | 'unavailable' | 'denied' | 'notApplicable';
export type ExecutiveSignal = {value: number | null; state: SignalState};
export type ExecutiveQualityAction = {id: string; code: string; title: string; projectId: string | null; owner: string | null; due: string};
export type ExecutiveQualityEvidence = {actions: ExecutiveQualityAction[]; confirmedCount: number; undatedCount: number};
export type ExecutiveRisk = {
  id: string; code: string; title: string; project_id: string; status: string;
  probability: number | null; impact: number | null;
};
export type ExecutiveRiskEvidenceItem = {id:string; code:string; title:string; projectId:string; score:number};
export type ExecutiveRiskTreatment = {risk:ExecutiveRiskEvidenceItem; action:ExecutiveQualityAction; status:string};
export type ExecutiveRiskEvidence = {risks:ExecutiveRiskEvidenceItem[]; confirmedCount:number; unqualifiedCount:number};
export type ExecutiveStaffingNeed = {
  id: string; project_id: string; staffing_status: string; start_date: string; end_date: string; requested_hours: number | null;
};
export type ExecutiveStaffingAssignment = {
  id: string; project_id: string; assignment_status: string; start_date: string; end_date: string; planned_hours: number | null;
};
export type ExecutiveMilestone = {
  id: string; code: string; name: string; project_id: string; status: string;
  planned_date: string | null; forecast_date: string | null; actual_date: string | null;
};
export type ExecutiveMilestoneEvidenceItem = {id: string; code: string; name: string; projectId: string; due: string};
export type ExecutiveMilestoneEvidence = {milestones: ExecutiveMilestoneEvidenceItem[]; confirmedCount: number; unqualifiedCount: number};
export type ExecutiveSignals = {
  commerce: ExecutiveSignal;
  staffing: ExecutiveSignal;
  milestones: ExecutiveSignal & {evidence?: ExecutiveMilestoneEvidence};
  documents: ExecutiveSignal;
  quality: ExecutiveSignal & {evidence?: ExecutiveQualityEvidence; closures?: ReturnType<typeof executiveCapaClosures>};
  risks: ExecutiveSignal & {evidence?: ExecutiveRiskEvidence; treatments?: ExecutiveRiskTreatment[]; treatmentSourceState?: SignalState};
};
export type ExecutiveObjective = {
  id: string; code: string; title: string; status: string; owner_name: string | null;
  target_date: string | null; source_entity_id: string | null; source_module: string | null;
  baseline_value: number | null; current_value: number | null; target_value: number | null;
  improvement_direction: string; unit: string;
};
export type ExecutiveObjectiveMeasurement = {id: string; objective_id: string; measured_on: string; measured_value: number | null; target_value?: number | null};
export type ExecutiveObjectiveReading = Pick<ExecutiveObjective, 'id' | 'code' | 'title' | 'status' | 'owner_name' | 'target_date' | 'unit'> & {
  current: number | null; target: number | null; progress: number | null; gap: number | null; measuredOn: string | null; fromRegister: boolean;
  previous: number | null; previousMeasuredOn: string | null; regressing: boolean;
  targetFromMeasurement: boolean; missingPeriodMeasurement: boolean; periodMeasurementUnavailable: boolean; measurementAmbiguous: boolean;
  attention: 'blocked' | 'overdue' | 'missing' | 'regressing' | null; sourceProjectId: string | null;
};

export function executiveSignal(state: SignalState, value: number | null = null): ExecutiveSignal {
  return {state, value};
}

export function executiveCommerceSignal(rows: readonly CommercialOpportunityMetric[], truncated: boolean) {
  if (truncated) return executiveSignal('partial');
  const open = rows.filter(row => !['archived', 'cancelled'].includes(row.status.toLowerCase()) && commercialOutcome(row) === null);
  if (open.some(row => !row.currency?.trim())) return executiveSignal('partial');
  const forecast = commercialForecast(open, []);
  if (forecast.hasMissingAmounts) return executiveSignal('partial');
  return forecast.rows.length ? executiveSignal('complete', forecast.weighted) : executiveSignal('empty');
}

export function executiveStaffingSignal(
  rows: readonly {staffing_need_count: number | null; requested_hours: number | null; assigned_hours: number | null; remaining_to_staff_hours: number | null}[],
) {
  if (rows.some(row => row.staffing_need_count === null)) return executiveSignal('partial');
  const demand = rows.filter(row => (row.staffing_need_count ?? 0) > 0);
  if (!demand.length) return executiveSignal('empty');
  if (demand.some(row => row.requested_hours === null || row.assigned_hours === null)) return executiveSignal('partial');
  const summary = resourceStaffingDemandCoverage(demand.map(row => ({...row, staffing_need_count: row.staffing_need_count ?? 0})));
  return summary.coverage === null ? executiveSignal('empty') : executiveSignal('complete', 100 * summary.coverage);
}

export const executiveStaffingNeedStatusValues = ['open', 'partially_staffed', 'staffed'] as const;
export const executiveStaffingAssignmentStatusValues = ['planned', 'confirmed', 'active'] as const;
const executiveStaffingNeedStatuses = new Set<string>(executiveStaffingNeedStatusValues);
const executiveStaffingAssignmentStatuses = new Set<string>(executiveStaffingAssignmentStatusValues);

/**
 * Builds an exact exercise reading from the dated Staffing masters. Hours are
 * totals for their whole record period: a record crossing an exercise boundary
 * cannot be prorated without an attested allocation rule, so coverage is partial.
 */
export function executiveStaffingPeriodSignal(
  needs: readonly ExecutiveStaffingNeed[],
  assignments: readonly ExecutiveStaffingAssignment[],
  visibleProjectIds: ReadonlySet<string>,
  from: string,
  to: string,
) {
  if (!validDay(from) || !validDay(to) || from > to) return executiveSignal('unavailable');
  const overlaps = (row: {start_date:string; end_date:string}) => validDay(row.start_date) && validDay(row.end_date)
    && row.start_date <= to && row.end_date >= from;
  const candidateNeeds = needs.filter(row => visibleProjectIds.has(row.project_id) && executiveStaffingNeedStatuses.has(row.staffing_status));
  const scopedNeeds = candidateNeeds.filter(overlaps);
  const demandProjectIds = new Set(scopedNeeds.map(row => row.project_id));
  const candidateAssignments = assignments.filter(row => demandProjectIds.has(row.project_id)
    && executiveStaffingAssignmentStatuses.has(row.assignment_status));
  const scopedAssignments = candidateAssignments.filter(overlaps);
  const malformed = [...candidateNeeds, ...candidateAssignments].some(row => !validDay(row.start_date)
    || !validDay(row.end_date) || row.start_date > row.end_date);
  const crossesBoundary = [...scopedNeeds, ...scopedAssignments].some(row => row.start_date < from || row.end_date > to);
  if (malformed || crossesBoundary || scopedNeeds.some(row => p6MeasuredNumber(row.requested_hours) === null)
      || scopedAssignments.some(row => p6MeasuredNumber(row.planned_hours) === null)) return executiveSignal('partial');
  if (!scopedNeeds.length) return executiveSignal('empty');

  const byProject = new Map<string, {staffing_need_count:number; requested_hours:number; assigned_hours:number; remaining_to_staff_hours:number}>();
  for (const need of scopedNeeds) {
    const current = byProject.get(need.project_id) ?? {staffing_need_count:0, requested_hours:0, assigned_hours:0, remaining_to_staff_hours:0};
    current.staffing_need_count += 1;
    current.requested_hours += p6MeasuredNumber(need.requested_hours)!;
    byProject.set(need.project_id, current);
  }
  for (const assignment of scopedAssignments) {
    const current = byProject.get(assignment.project_id);
    if (current) current.assigned_hours += p6MeasuredNumber(assignment.planned_hours)!;
  }
  for (const current of byProject.values()) current.remaining_to_staff_hours = Math.max(current.requested_hours - current.assigned_hours, 0);
  return executiveStaffingSignal([...byProject.values()]);
}

export function executiveStaffingHref(orgId: string, scope: ExecutiveScope) {
  if (!orgId || !scope.valid || scope.year && !/^(?:19|20|21)\d{2}$/.test(scope.year)) return null;
  const projectId = canonicalExecutiveId(scope.projectId);
  if (scope.projectId && !projectId) return null;
  const search = new URLSearchParams({charge_view:'needs'});
  if (projectId) search.set('projectId', projectId);
  if (scope.year) {
    search.set('charge_period', 'custom');
    search.set('charge_from', scope.year + '-01-01');
    search.set('charge_to', scope.year + '-12-31');
    search.set('charge_scale', 'month');
    search.set('charge_offset', '0');
  }
  return '/' + encodeURIComponent(orgId) + '/rh/charge?' + search;
}

function validDay(date: unknown): date is string {
  if (typeof date !== 'string') return false;
  try { dateDay(date); return true; } catch { return false; }
}

const activeMilestoneStatuses = new Set(['draft', 'open', 'todo', 'planned', 'active', 'in_progress', 'pending', 'on_hold', 'blocked', 'review']);
const terminalMilestoneStatuses = new Set(['done', 'completed', 'closed', 'cancelled', 'archived']);

export function executiveMilestoneWithEvidence(rows: readonly ExecutiveMilestone[], today: string) {
  const overdue: ExecutiveMilestoneEvidenceItem[] = [];
  let unqualifiedCount = 0;
  for (const row of rows) {
    const status = typeof row.status === 'string' ? row.status.trim().toLowerCase() : '';
    const actualProvided = row.actual_date !== null && row.actual_date !== undefined && row.actual_date !== '';
    if (actualProvided && !validDay(row.actual_date)) {
      unqualifiedCount += 1;
      continue;
    }
    if (validDay(row.actual_date) || terminalMilestoneStatuses.has(status)) continue;
    const forecastProvided = row.forecast_date !== null && row.forecast_date !== undefined && row.forecast_date !== '';
    const due = forecastProvided ? row.forecast_date : row.planned_date;
    const id = canonicalExecutiveId(row.id);
    const projectId = canonicalExecutiveId(row.project_id);
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    if (!activeMilestoneStatuses.has(status) || !validDay(due) || !id || !projectId || !name) {
      unqualifiedCount += 1;
      continue;
    }
    if (due < today) overdue.push({id, projectId, due, name, code: typeof row.code === 'string' && row.code.trim() ? row.code.trim() : id});
  }
  overdue.sort((first, second) => first.due.localeCompare(second.due) || first.id.localeCompare(second.id));
  return {
    ...executiveSignal(unqualifiedCount > 0 ? 'partial' : 'complete', unqualifiedCount > 0 ? null : overdue.length),
    evidence:{milestones:overdue.slice(0, 8), confirmedCount:overdue.length, unqualifiedCount},
  };
}

export function executiveMilestoneSourceSignal(
  source: {state:'complete'; rows:readonly ExecutiveMilestone[]} | {state:'unavailable'|'denied'|'notApplicable'},
  today: string,
) {
  return source.state === 'complete' ? executiveMilestoneWithEvidence(source.rows, today) : executiveSignal(source.state);
}

export function executiveMilestoneHref(orgId: string, milestone: Pick<ExecutiveMilestoneEvidenceItem, 'id'|'projectId'>) {
  const id = canonicalExecutiveId(milestone.id);
  const projectId = canonicalExecutiveId(milestone.projectId);
  if (!orgId || !id || !projectId) return null;
  const search = new URLSearchParams({view:'planning', planningMilestone:id});
  return '/' + encodeURIComponent(orgId) + '/projects/' + projectId + '?' + search;
}

export function executiveDocumentReviewSignal(rows: readonly DocumentReviewEntry[], unqualifiedCount = 0) {
  const ids = new Set<string>();
  let incompatible = Number.isSafeInteger(unqualifiedCount) && unqualifiedCount >= 0 ? unqualifiedCount : 1;
  for (const row of rows) {
    const id = canonicalExecutiveId(row.id);
    if (!id || ids.has(id) || !['review','pending'].includes(row.status)) incompatible += 1;
    else ids.add(id);
  }
  return executiveSignal(incompatible > 0 ? 'partial' : 'complete', incompatible > 0 ? null : rows.length);
}

export function executiveDocumentReviewSourceSignal(
  source: {state:'complete'; rows:readonly DocumentReviewEntry[]; unqualifiedCount?:number} | {state:'unavailable'|'denied'},
) {
  return source.state === 'complete' ? executiveDocumentReviewSignal(source.rows, source.unqualifiedCount) : executiveSignal(source.state);
}

function qualityActionDeadlines(rows: readonly Record<string, unknown>[], today: string) {
  const open = rows.filter(qualityActionIsOpen).map(row => ({row, due: qualityActionDueDate(row)}));
  const undatedCount = open.filter(entry => !validDay(entry.due)).length;
  const overdue = open.flatMap(({row, due}) => validDay(due) && due < today ? [{row, due}] : []);
  return {overdue, undatedCount};
}

export function executiveQualitySignal(rows: readonly Record<string, unknown>[], today: string) {
  const {state, value} = executiveQualityWithEvidence(rows, today);
  return {state, value};
}

export function executiveQualityWithEvidence(rows: readonly Record<string, unknown>[], today: string) {
  const {overdue, undatedCount} = qualityActionDeadlines(rows, today);
  const field = (value:unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;
  const actions = overdue.flatMap(({row, due}) => {
    const id = canonicalExecutiveId(row.id);
    const title = field(row.title);
    if (!id || !title) return [];
    return [{id, title, due, code: field(row.code) ?? id, owner: field(row.owner_name), projectId: field(row.project_id)}];
  }).sort((first, second) => first.due.localeCompare(second.due) || first.id.localeCompare(second.id)).slice(0, 8);
  return {
    ...executiveSignal(undatedCount > 0 ? 'partial' : 'complete', undatedCount > 0 ? null : overdue.length),
    evidence:{actions, confirmedCount:overdue.length, undatedCount},
  };
}

export function executiveCapaClosures(rows: readonly Record<string, unknown>[], today: string, year?: string | null) {
  const closed = rows.flatMap(row => {
    const id = canonicalExecutiveId(row.id);
    const projectId = canonicalExecutiveId(row.project_id);
    const signedOn = typeof row.closure_validated_at === 'string' ? row.closure_validated_at.slice(0,10) : null;
    const closedOn = typeof row.closed_at === 'string' ? row.closed_at.slice(0,10) : null;
    const title = typeof row.title === 'string' ? row.title.trim() : '';
    if (!id || !projectId || !title || row.archived_at || row.status !== 'closed' || !qualityActionNeedsEffectiveness(row)
      || qualityActionIsOpen(row) || !validDay(signedOn) || !validDay(closedOn) || closedOn > today || signedOn > today
      || (year && !closedOn.startsWith(year + '-'))) return [];
    return [{id, projectId, title, code: typeof row.code === 'string' && row.code.trim() ? row.code : id, closedOn}];
  });
  const latest = closed.sort((left, right) => right.closedOn.localeCompare(left.closedOn) || left.id.localeCompare(right.id));
  return {count:latest.length, actions:latest.slice(0, 8)};
}

export function executiveRiskTreatments(risks:readonly ExecutiveRisk[], actions:readonly Record<string,unknown>[]):ExecutiveRiskTreatment[]{
  const byId=new Map(risks.map(risk=>[risk.id,risk]));
  return actions.flatMap(row=>{
    if(row.source_entity_type!=='risk'||typeof row.source_entity_id!=='string'||!qualityActionIsOpen(row))return [];
    const risk=byId.get(row.source_entity_id);
    const id=canonicalExecutiveId(row.id), due=qualityActionDueDate(row);
    if(!risk||risk.project_id!==row.project_id||!id||!validDay(due)||typeof row.code!=='string'||typeof row.title!=='string'||typeof row.status!=='string')return [];
    const score=riskScore(risk.probability,risk.impact);
    if(score===null)return [];
    return [{
      risk:{id:risk.id,code:risk.code,title:risk.title,projectId:risk.project_id,score},
      action:{id,code:row.code,title:row.title,projectId:risk.project_id,owner:typeof row.owner_name==='string'?row.owner_name:null,due},
      status:row.status,
    }];
  }).sort((a,b)=>a.action.due.localeCompare(b.action.due)||a.action.id.localeCompare(b.action.id)).slice(0,8);
}

export function executiveQualityActionHref(orgId: string, action: Pick<ExecutiveQualityAction,'id'|'projectId'>) {
  const id = canonicalExecutiveId(action.id);
  const project = canonicalExecutiveId(action.projectId);
  if (!orgId || !id || (action.projectId && !project)) return null;
  const search = new URLSearchParams({view:'pilotage', recordId:id});
  if (project) search.set('projectId', project);
  return '/' + encodeURIComponent(orgId) + '/qualite/actions?' + search;
}

const activeRiskStatuses = new Set(['open', 'in_progress', 'mitigating', 'monitoring']);
const terminalRiskStatuses = new Set(['accepted', 'closed']);

/** Mirrors the critical-open KPI of the canonical Quality plan. */
export function executiveRiskWithEvidence(rows: readonly ExecutiveRisk[], minimumScore = 8) {
  const critical: ExecutiveRiskEvidenceItem[] = [];
  const unique = new Map<string, ExecutiveRisk>();
  const conflicts = new Set<string>();
  let unqualifiedCount = 0;
  for (const row of rows) {
    const id = canonicalExecutiveId(row.id);
    if (!id) {
      if (!terminalRiskStatuses.has(String(row.status ?? '').trim().toLowerCase())) unqualifiedCount += 1;
      continue;
    }
    const prior = unique.get(id);
    if (!prior) unique.set(id, row);
    else if (prior.project_id !== row.project_id || prior.code !== row.code || prior.title !== row.title ||
      prior.status !== row.status || prior.probability !== row.probability || prior.impact !== row.impact) conflicts.add(id);
  }
  unqualifiedCount += conflicts.size;
  for (const [id, row] of unique) {
    if (conflicts.has(id)) continue;
    const status = typeof row.status === 'string' ? row.status.trim().toLowerCase() : '';
    if (terminalRiskStatuses.has(status)) continue;
    const projectId = canonicalExecutiveId(row.project_id);
    const code = typeof row.code === 'string' ? row.code.trim() : '';
    const title = typeof row.title === 'string' ? row.title.trim() : '';
    const score = riskScore(row.probability, row.impact);
    if (!activeRiskStatuses.has(status) || !projectId || !code || !title || score === null) {
      unqualifiedCount += 1;
      continue;
    }
    if (score >= minimumScore) critical.push({id, projectId, code, title, score});
  }
  critical.sort((first, second) => second.score - first.score || first.code.localeCompare(second.code) || first.id.localeCompare(second.id));
  return {
    ...executiveSignal(unqualifiedCount > 0 ? 'partial' : 'complete', unqualifiedCount > 0 ? null : critical.length),
    evidence:{risks:critical.slice(0, 8), confirmedCount:critical.length, unqualifiedCount},
  };
}

export function executiveRiskHref(orgId:string, risk:Pick<ExecutiveRiskEvidenceItem,'id'|'projectId'>) {
  const id = canonicalExecutiveId(risk.id);
  const projectId = canonicalExecutiveId(risk.projectId);
  if (!orgId || !id || !projectId) return null;
  const search = new URLSearchParams({view:'pilotage', projectId, riskRecord:id});
  return '/' + encodeURIComponent(orgId) + '/qualite/risques?' + search;
}

export function executiveObjectiveHref(orgId: string, projectId?: string | null, objectiveId?: string, create = false, year?: string | null, attention = false) {
  const search = new URLSearchParams();
  if (projectId) search.set('pilotage_project', projectId);
  if (objectiveId) search.set('pilotage_objective', objectiveId);
  if (year) search.set('pilotage_year', year);
  if (year !== undefined) search.set('pilotage_origin', 'executive');
  if (year !== undefined && attention) search.set('pilotage_objectives_view', 'attention');
  if (create && !projectId && !objectiveId) search.set('pilotage_create', '1');
  const query = search.toString();
  return '/' + encodeURIComponent(orgId) + '/pilotage/objectifs' + (query ? '?' + query : '');
}

export function executiveObjectiveSourceHref(
  orgId: string,
  objective: Pick<ExecutiveObjectiveReading, 'id' | 'sourceProjectId'>,
  originScope: ExecutiveScope,
  attention = false,
) {
  const objectiveId = canonicalExecutiveId(objective.id);
  const sourceProjectId = canonicalExecutiveId(objective.sourceProjectId);
  if (!orgId || !originScope.valid || !objectiveId || !sourceProjectId) return null;
  if (originScope.projectId && originScope.projectId !== sourceProjectId) return null;
  const search = new URLSearchParams({
    pilotage_project: sourceProjectId,
    pilotage_objective: objectiveId,
    pilotage_origin: 'executive',
    pilotage_origin_project: originScope.projectId ?? 'all',
  });
  if (originScope.year) search.set('pilotage_year', originScope.year);
  if (attention) search.set('pilotage_objectives_view', 'attention');
  return '/' + encodeURIComponent(orgId) + '/pilotage/objectifs?' + search;
}

/** Starts the existing governed measurement command from one exact executive
 * decision. The target page still verifies WRITE and command availability. */
export function executiveObjectiveMeasurementHref(
  allowed:boolean,
  orgId:string,
  objective:Pick<ExecutiveObjectiveReading,'id'|'sourceProjectId'>,
  originScope:ExecutiveScope,
) {
  if(!allowed)return null;
  const href=executiveObjectiveSourceHref(orgId,objective,originScope,true);
  if(!href)return null;
  const url=new URL(href,'https://p6one.local');
  url.searchParams.set(objectiveMeasurementRecordParameter,'record');
  return url.pathname+'?'+url.searchParams.toString();
}

export function readExecutiveObjectiveNavigation(search: Pick<URLSearchParams,'getAll'>) {
  const value = (key: string) => {
    const values = search.getAll(key);
    return values.length === 0 ? undefined : values.length === 1 ? values[0] : values;
  };
  const scope = readExecutiveScope({pilotage_project: value('pilotage_project'), pilotage_year: value('pilotage_year')});
  return {scope, fromExecutive: value('pilotage_origin') === 'executive', attention: value('pilotage_objectives_view') === 'attention'};
}

export function readExecutiveObjectiveReturnScope(search: Pick<URLSearchParams,'getAll'>, fallback: ExecutiveScope): ExecutiveScope {
  const values = search.getAll('pilotage_origin_project');
  if (values.length === 0) return fallback;
  if (values.length !== 1 || !fallback.valid) return {...fallback, valid:false};
  if (values[0] === 'all') return {projectId:null, year:fallback.year, valid:true};
  return readExecutiveScope({pilotage_project:values[0], pilotage_year:fallback.year ?? undefined});
}

export function executiveObjectiveReturnHref(orgId: string, scope: ExecutiveScope, attention: boolean) {
  if (!scope.valid) return null;
  const href = executiveScopeHref(orgId, scope);
  return attention ? href + (href.includes('?') ? '&' : '?') + 'pilotage_objectives_view=attention' : href;
}

export function objectiveMatchesDueYear(due: unknown, year: string | null) {
  return !year || (validDay(due) && due.startsWith(year + '-'));
}

function canonicalExecutiveId(value:unknown) {
  return typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value) ? value.toLowerCase() : null;
}

function objectiveSourceProjectId(row: ExecutiveObjective) {
  const projectIds = pilotageRecordProjectIds('objectives', row);
  return projectIds.length === 1 ? projectIds[0] : null;
}

function sameObjectiveMeasurement(left: ExecutiveObjectiveMeasurement, right: ExecutiveObjectiveMeasurement) {
  return p6MeasuredNumber(left.measured_value) === p6MeasuredNumber(right.measured_value)
    && p6MeasuredNumber(left.target_value) === p6MeasuredNumber(right.target_value);
}

export function executiveObjectiveRequest(values: string[]) {
  return values.length === 1 ? canonicalExecutiveId(values[0]) : null;
}

export function executiveObjectives(
  rows: readonly ExecutiveObjective[],
  history: readonly ExecutiveObjectiveMeasurement[] | null,
  projectId: string | null,
  year: string | null,
  today: string,
): ExecutiveObjectiveReading[] {
  const projectRows = projectId ? pilotageRowsForProject(rows, 'objectives', projectId) : rows;
  const scoped = projectRows.filter(row => objectiveMatchesDueYear(row.target_date, year));
  const objectiveIds = new Set(scoped.map(row => row.id));
  const measurementsByObjective = new Map<string, Map<string,{measurement:ExecutiveObjectiveMeasurement;ambiguous:boolean}>>();
  for (const item of history ?? []) {
    if (!objectiveIds.has(item.objective_id) || !validDay(item.measured_on) || item.measured_on > today ||
        year && !item.measured_on.startsWith(year + '-')) continue;
    const dates=measurementsByObjective.get(item.objective_id)??new Map();
    const sameDay=dates.get(item.measured_on);
    if(!sameDay)dates.set(item.measured_on,{measurement:item,ambiguous:false});
    else if(!sameObjectiveMeasurement(sameDay.measurement,item))sameDay.ambiguous=true;
    measurementsByObjective.set(item.objective_id,dates);
  }
  return scoped.map(row => {
    const dated=[...(measurementsByObjective.get(row.id)?.entries()??[])].sort(([left],[right])=>right.localeCompare(left));
    const latest=dated[0]?.[1];
    const previousDated=dated[1];
    const measurementAmbiguous = latest?.ambiguous===true;
    const measurement = measurementAmbiguous ? undefined : latest?.measurement;
    const previousMeasurement=previousDated&&!previousDated[1].ambiguous?previousDated[1].measurement:undefined;
    const periodMeasurementUnavailable = Boolean(year && history === null);
    const missingPeriodMeasurement = Boolean(year && history !== null && !measurement && !measurementAmbiguous);
    // current_value has no as-of date and must not be attributed to a selected
    // financial year when that year has no dated measurement of its own.
    const current = p6MeasuredNumber(measurementAmbiguous ? null : measurement ? measurement.measured_value : year ? null : row.current_value);
    const recordedTarget = p6MeasuredNumber(measurement?.target_value);
    const target = recordedTarget ?? p6MeasuredNumber(row.target_value);
    const progress = pilotageObjectiveProgress({...row, current_value: current, target_value: target});
    const previous=p6MeasuredNumber(previousMeasurement?.measured_value);
    const direction=row.improvement_direction;
    const regressing=Boolean(measurement&&previousMeasurement&&current!==null&&previous!==null
      &&(direction==='increase'?current<previous:direction==='decrease'?current>previous:false));
    const open = ['open', 'in_progress'].includes(row.status);
    const overdue = validDay(row.target_date) && row.target_date < today;
    const attention = row.status === 'blocked' ? 'blocked'
      : open && overdue && progress === null ? 'missing'
      : open && overdue && progress !== null && progress < 100 ? 'overdue'
      : open && regressing && progress !== null && progress < 100 ? 'regressing'
      : null;
    return {id: row.id, code: row.code, title: row.title, status: row.status, owner_name: row.owner_name,
      target_date: row.target_date, unit: row.unit, current, target,
      gap: current !== null && target !== null ? current - target : null,
      previous, previousMeasuredOn: previousMeasurement?.measured_on ?? null, regressing,
      progress, attention, targetFromMeasurement: recordedTarget !== null, missingPeriodMeasurement, periodMeasurementUnavailable, measurementAmbiguous,
      measuredOn: measurement?.measured_on ?? null, fromRegister: !measurement && !year && !measurementAmbiguous,
      sourceProjectId: objectiveSourceProjectId(row),
    };
  });
}
