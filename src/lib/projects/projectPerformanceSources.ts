import { dateDay } from "../business/calendar.ts";
import { deliveryIsOverdue } from "../business/deliveryDate.ts";
import { operationalStatusIsTerminal } from "../business/taxonomies.ts";
import { resourcePagedCollection, type ResourcePage } from "../hr/resourcePagedCollection.ts";
import { projectPortfolioReadFailure, verifyProjectPortfolioRows } from "./projectPortfolioScope.ts";

export const performanceProjectColumns = "id,organization_id,code,name,status,currency,start_date,end_date,archived_at";

const definitions = {
  profiles: ["project_projects", "id,organization_id,client_id,client_name,project_manager_employee_id,project_manager_name,description,portfolio_id,program_id,priority,budget_amount,ordered_budget,sold_amount,actual_cost_total,physical_progress_percent,progress_percent,baseline_budget,planned_value,earned_value,last_reporting_at,reporting_reliability_percent,updated_at"],
  clientLinks: ["project_projects", "id,organization_id,client_organization_id"],
  tasks: ["project_tasks", "id,organization_id,project_id,code,name,planned_hours,due_date,status,archived_at"],
  milestones: ["project_milestones", "id,organization_id,project_id,code,name,status,planned_date,forecast_date,actual_date,critical,archived_at"],
  actions: ["project_actions", "id,organization_id,project_id,title,status,due_date,replanned_due_date,priority,archived_at"],
  health: ["project_health_snapshots", "id,organization_id,project_id,snapshot_date,health_status,cpi,spi,estimate_at_completion,archived_at"],
  deliverables: ["project_deliverables", "id,organization_id,project_id,code,name,status,planned_date,replanned_date,actual_delivery_date,first_time_right,first_time_right_date,archived_at"],
  risks: ["project_risks", "id,organization_id,project_id,code,title,probability,impact,status,archived_at"],
  nonconformities: ["project_nonconformities", "id,organization_id,project_id,status,archived_at"],
  financials: ["project_financial_metrics", "organization_id,project_id,period_start,pv,ev,ac,bac,cpi,spi,production_amount,invoiced_amount,collected_amount,margin_rate,fae,pca,estimate_at_completion"],
  forecasts: ["project_financial_metrics", "organization_id,project_id,period_start,forecast_production_amount,forecast_cost_amount"],
  satisfaction: ["project_satisfaction_surveys", "id,organization_id,project_id,survey_month,customer_listening_score,planning_score,technical_skills_score,monitoring_score,risk_management_score,overall_score,respondent_name,respondent_role,verbatim,improvement_actions,archived_at"],
} as const;

const references = {
  clients: ["project_clients", "id,organization_id,name", "client_id"],
  canonicalClients: ["external_organizations", "id,organization_id,legal_name,status", "client_organization_id"],
  employees: ["hr_employee_overview", "id,organization_id,full_name,first_name,last_name", "project_manager_employee_id"],
  portfolios: ["project_portfolios", "id,organization_id,name", "portfolio_id"],
  programs: ["project_programs", "id,organization_id,name", "program_id"],
} as const;

export type PerformanceSource = keyof typeof definitions | keyof typeof references;
type Source = keyof typeof definitions;
type Row = Record<string, unknown>;

export function performanceOverdueActions(rows: readonly Row[], asOf: string): number {
  return rows.filter(row => {
    const due = row.replanned_due_date ?? row.due_date;
    if (row.archived_at || operationalStatusIsTerminal(row.status) || typeof due !== "string"
      || !/^\d{4}-\d{2}-\d{2}$/.test(due) || due >= asOf) return false;
    const date = new Date(`${due}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === due;
  }).length;
}

export function performanceOverduePlanning(rows: readonly Row[], asOf: string, kind: "milestone" | "deliverable"): number {
  if (kind === "deliverable") return rows.filter(row => deliveryIsOverdue(row, asOf)).length;
  return rows.filter(row => {
    if (row.archived_at || row.actual_date || operationalStatusIsTerminal(row.status)) return false;
    const due = row.forecast_date ?? row.planned_date;
    if (typeof due !== "string") return false;
    try { return dateDay(due) < dateDay(asOf); }
    catch { return false; }
  }).length;
}

export function summarizePerformanceRisk(rows: readonly Row[], sources: { risks?: "denied" | "unavailable"; health?: "denied" | "unavailable" }) {
  if (sources.risks === "denied" || sources.health === "denied") return { state: "denied", count: null } as const;
  if (sources.risks || sources.health) return { state: "unavailable", count: null } as const;

  let count = 0;
  for (const project of rows) {
    if (project.health_status === "red" || project.health_status === "amber"
      || (typeof project.critical_risks === "number" && project.critical_risks > 0)) {
      count++;
    } else if (project.health_status !== "green" || project.critical_risks !== 0) {
      return { state: "not-assessed", count: null } as const;
    }
  }
  return { state: "measured", count } as const;
}

export function projectPerformanceSurveyHistory(surveys: readonly Row[], projectId: unknown) {
  return surveys.flatMap(survey => {
    const month = typeof survey.survey_month === "string" && /^\d{4}-(?:0[1-9]|1[0-2])-01$/.test(survey.survey_month)
      ? survey.survey_month : null;
    if (survey.project_id !== projectId || survey.archived_at || !month) return [];
    return [{ survey, month }];
  }).sort((first, second) => second.month.localeCompare(first.month));
}

type SatisfactionMeasure =
  | { state: "measured"; score: number; month: string }
  | { state: "not-assessed" | "denied" | "unavailable"; score: null; month: null };

export function performanceSatisfaction(
  surveys: readonly Row[],
  projectId: unknown,
  unavailable?: "denied" | "unavailable",
): SatisfactionMeasure {
  if (unavailable) return { state: unavailable, score: null, month: null };
  let latest: Extract<SatisfactionMeasure, { state: "measured" }> | undefined;
  for (const survey of surveys) {
    if (survey.project_id !== projectId || survey.archived_at) continue;
    const raw = survey.overall_score;
    if (typeof raw !== "number" && (typeof raw !== "string" || !raw.trim())) continue;
    const score = Number(raw);
    const month = typeof survey.survey_month === "string"
      ? /^(\d{4}-(?:0[1-9]|1[0-2]))-01$/.exec(survey.survey_month)?.[1] : undefined;
    if (!month || !Number.isFinite(score) || score < 0 || score > 5 || (latest && month <= latest.month)) continue;
    latest = { state: "measured", score, month };
  }
  return latest ?? { state: "not-assessed", score: null, month: null };
}

export function summarizePerformanceSatisfaction(rows: readonly Row[]) {
  const state = rows.some(row => row.satisfaction_measure_state === "denied") ? "denied"
    : rows.some(row => row.satisfaction_measure_state === "unavailable") ? "unavailable"
    : null;
  if (state) return { state, score: null, month: null };
  const measured = rows.flatMap(row =>
    row.satisfaction_measure_state === "measured" && typeof row.satisfaction_score === "number"
      && typeof row.satisfaction_month === "string" ? [{ score: row.satisfaction_score, month: row.satisfaction_month }] : []);
  if (!rows.length || measured.length !== rows.length) return { state: "not-assessed", score: null, month: null };
  const { month } = measured[0];
  if (measured.some(row => row.month !== month)) return { state: "mixed-periods", score: null, month: null };
  return { state: "measured", score: Math.round(measured.reduce((sum, row) => sum + row.score * 20, 0) / measured.length), month };
}

type Read = (input: {
  table: string;
  columns: string;
  organizationId: string;
  projectIds?: readonly string[];
  projectKey: "id" | "project_id";
  order: readonly string[];
  from: number;
  to: number;
}) => PromiseLike<ResourcePage<Row>>;

function periodKey(row: Row) {
  return typeof row.project_id === "string" && typeof row.period_start === "string"
    ? row.project_id + "/" + row.period_start
    : "";
}

function errorCode(error: unknown): unknown {
  if (error instanceof Error && error.cause) return errorCode(error.cause);
  return error && typeof error === "object" && "code" in error ? error.code : null;
}

export class PerformanceSessionExpired extends Error {}

export async function readProjectPerformanceSources(organizationId: string, read: Read) {
  const projects = await resourcePagedCollection((from, to) => read({
    table: "project_projects", columns: performanceProjectColumns, organizationId,
    projectKey: "id", order: ["id"], from, to,
  }), row => String(row.id ?? "")).catch(error => {
    if (errorCode(error) === "PGRST301") throw new PerformanceSessionExpired();
    throw projectPortfolioReadFailure(error);
  });
  verifyProjectPortfolioRows(projects, organizationId);
  const ids = projects.map(row => String(row.id));
  const unavailable: Partial<Record<PerformanceSource, "denied" | "unavailable">> = {};
  const sources = Object.keys(definitions) as Source[];
  const entries = await Promise.all(sources.map(async (source) => {
    const [table, columns] = definitions[source];
    const projectKey = table === "project_projects" ? "id" : "project_id";
    const monthly = table === "project_financial_metrics";
    const order = monthly ? ["project_id", "period_start"] : ["id"];
    const rows: Row[] = [];
    try {
      for (let offset = 0; offset < ids.length; offset += 50) {
        const projectIds = ids.slice(offset, offset + 50);
        const page = await resourcePagedCollection((from, to) => read({
          table, columns, organizationId, projectIds, projectKey, order, from, to,
        }), row => monthly ? periodKey(row) : String(row.id ?? ""));
        const batch = new Set(projectIds);
        if (page.some(row => row.organization_id !== organizationId || !batch.has(String(row[projectKey])))) {
          throw new Error("PERFORMANCE_RELATION_OUTSIDE_SCOPE");
        }
        rows.push(...page);
      }
      return [source, rows] as const;
    } catch (error) {
      const code = errorCode(error);
      if (code === "PGRST301") throw new PerformanceSessionExpired();
      unavailable[source] = code === "42501" ? "denied" : "unavailable";
      return [source, []] as const;
    }
  }));
  const bySource = Object.fromEntries(entries) as Record<Source, Row[]>;
  const profiles = new Map(bySource.profiles.map(row => [row.id, row]));
  const clientLinks = new Map(bySource.clientLinks.map(row => [row.id, row]));
  const qualified = projects.map(row => ({ ...row, ...profiles.get(row.id), ...clientLinks.get(row.id) }));
  const forecastByPeriod = new Map(bySource.forecasts.map(row => [periodKey(row), row]));
  const financials = bySource.financials.map(row => ({ ...row, ...forecastByPeriod.get(periodKey(row)) }));
  const keys = Object.keys(references) as Array<keyof typeof references>;
  const referenceRows = await Promise.all(keys.map(async key => {
    const [table, columns, field] = references[key];
    const ids = [...new Set(qualified.map(row => row[field]).filter((id): id is string => typeof id === "string" && id !== ""))];
    const rows: Row[] = [];
    try {
      for (let offset = 0; offset < ids.length; offset += 50) {
        const batchIds = ids.slice(offset, offset + 50);
        const batch = await resourcePagedCollection((from, to) => read({
          table, columns, organizationId, projectIds: batchIds, projectKey: "id", order: ["id"], from, to,
        }), row => String(row.id ?? ""));
        if (batch.some(row => row.organization_id !== organizationId || !batchIds.includes(String(row.id)))) {
          throw new Error("PERFORMANCE_REFERENCE_OUTSIDE_SCOPE");
        }
        rows.push(...batch);
      }
      return [key, rows] as const;
    } catch (error) {
      const code = errorCode(error);
      if (code === "PGRST301") throw new PerformanceSessionExpired();
      unavailable[key] = code === "42501" ? "denied" : "unavailable";
      return [key, []] as const;
    }
  }));
  const directories = Object.fromEntries(referenceRows) as Record<keyof typeof references, Row[]>;
  return { ...bySource, ...directories, projects: qualified, financials, unavailable };
}
