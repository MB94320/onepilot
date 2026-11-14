import {qualityFieldReferences,qualityReferenceEntry} from '../business/taxonomies.ts';
import {projectFieldOptions} from './projectFieldReferences.ts';
import {milestoneDateIssue} from './planningRecord.ts';

export const PROJECT_MUTATION_FIELDS = {
  project_projects: [
    "code", "name", "description", "status", "start_date", "end_date", "client_id", "client_organization_id",
    "project_manager_employee_id", "ordered_budget", "budget_amount", "priority", "project_type",
    "sector_name", "business_unit_name", "source_id", "opportunity_id", "opportunity_number",
    "source_type", "source_reference",
  ],
  project_milestones: [
    "code", "name", "description", "owner_name", "status", "milestone_type", "planned_date",
    "forecast_date", "actual_date", "owner_employee_id",
  ],
  project_tasks: [
    "code", "name", "description", "status", "start_date", "due_date", "assignee_employee_id",
    "planned_hours", "actual_hours", "remaining_hours", "progress_percent", "priority", "task_type",
    "task_kind", "wbs_code", "deliverable_reference", "is_critical", "acceptance_criteria",
  ],
  project_actions: [
    "code", "title", "description", "owner_name", "status", "priority", "action_category", "origin_type",
    "origin_reference", "contributors_text", "opened_at", "due_date", "replanned_due_date",
    "actual_completion_date", "progress_percent", "expected_result", "actual_result", "impact", "root_cause",
    "proof_reference", "effectiveness_status", "effectiveness_comment", "effectiveness_review_date",
    "closure_comment", "comments", "generic_reason", "owner_employee_id",
  ],
  project_health_snapshots: [
    "snapshot_date", "progress_percent", "health_status", "schedule_score", "cost_score", "scope_score",
    "quality_score", "resource_score", "risk_score", "executive_comment",
  ],
  project_deliverables: [
    "task_id", "milestone_id",
    "code", "name", "description", "owner_name", "owner_employee_id", "status", "deliverable_type", "quality_status",
    "planned_date", "replanned_date", "actual_delivery_date", "accepted_date", "acceptance_criteria",
    "acceptance_decision", "acceptance_comment", "approver_name", "evidence_url", "rejection_reason",
  ],
  project_risks: [
    "code", "title", "description", "owner_name", "status", "category", "risk_type", "probability", "impact",
    "residual_probability", "residual_impact", "revenue_impact_amount", "cost_impact_amount",
    "schedule_impact_days", "response_strategy", "review_date", "trigger_condition", "mitigation_plan",
    "contingency_plan", "owner_employee_id",
  ],
  project_nonconformities: [
    "code", "title", "description", "owner_name", "status", "nonconformity_type", "severity", "detected_at",
    "due_date", "closed_at", "recurrence_count", "analysis_method", "impact_description", "containment_action",
    "root_cause", "correction_action", "corrective_action", "preventive_action", "effectiveness_status",
    "effectiveness_date", "effectiveness_comment", "evidence_url",
  ],
  project_task_assignments: [
    "resource_name", "assignment_role", "assignment_status", "start_date", "end_date", "allocation_percent",
    "planned_hours", "actual_hours", "planned_hourly_cost", "actual_hourly_cost",
  ],
  project_audit_responses: ["answer", "score", "comment", "evidence_reference"],
  project_skill_requirements: [
    "skill_id", "skill_code", "skill_name", "skill_family", "skill_chapter", "skill_subchapter",
    "required_level", "minimum_people", "importance", "planned_hours", "coverage_percent", "justification",
  ],
  project_satisfaction_surveys: [
    "survey_month", "customer_listening_score", "planning_score", "technical_skills_score",
    "monitoring_score", "risk_management_score", "verbatim",
  ],
} as const;

export type ProjectMutationTable = keyof typeof PROJECT_MUTATION_FIELDS;
export type ProjectMutationOperation = "modify" | "archive" | "reactivate";
export type ProjectMutationStatusMode = "preserve" | "management";
export type ProjectMutationScalar = string | number | boolean | null;
/** These fields belong to the audited delivery workflow, never the generic UPDATE command. */
export const DELIVERY_WORKFLOW_FIELDS = ['accepted_date','acceptance_decision','acceptance_comment','approver_name','rejection_reason','actual_delivery_date','quality_status'] as const;

export function isProjectMutationTable(value: unknown): value is ProjectMutationTable {
  return typeof value === "string" && Object.hasOwn(PROJECT_MUTATION_FIELDS, value);
}

export function isProjectMutationOperation(value: unknown): value is ProjectMutationOperation {
  return value === "modify" || value === "archive" || value === "reactivate";
}

export function sanitizeProjectMutationPatch(
  table: ProjectMutationTable,
  value: unknown,
): { ok: true; patch: Record<string, ProjectMutationScalar> } | { ok: false; code: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, code: "INVALID_MUTATION_PATCH" };
  const allowed = new Set<string>(PROJECT_MUTATION_FIELDS[table]);
  const patch: Record<string, ProjectMutationScalar> = {};
  for (const [key, candidate] of Object.entries(value)) {
    if(key==='code')return {ok:false,code:'BUSINESS_REFERENCE_IMMUTABLE'};
    if (!allowed.has(key)) return { ok: false, code: "MUTATION_FIELD_NOT_ALLOWED" };
    if (candidate === null || typeof candidate === "boolean") patch[key] = candidate;
    else if (typeof candidate === "number" && Number.isFinite(candidate)) patch[key] = candidate;
    else if (typeof candidate === "string" && candidate.length <= 20_000) patch[key] = candidate;
    else return { ok: false, code: "INVALID_MUTATION_VALUE" };
  }
  if (!Object.keys(patch).length) return { ok: false, code: "EMPTY_MUTATION_PATCH" };
  if(table==='project_projects'&&'client_organization_id' in patch&&patch.client_organization_id!==null&&(typeof patch.client_organization_id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(patch.client_organization_id)))return {ok:false,code:'INVALID_CLIENT_REFERENCE'};
  if (table === "project_milestones" && milestoneDateIssue(patch)) return {ok:false,code:'INVALID_MILESTONE_DATE'};
  if (table === "project_deliverables") {
    if (DELIVERY_WORKFLOW_FIELDS.some(key => key in patch)) return {ok:false,code:"DELIVERY_WORKFLOW_REQUIRED"};
    for (const key of ["task_id", "milestone_id"]) {
      if (!(key in patch)) continue;
      const reference = patch[key];
      if (reference === null && key === "milestone_id") continue;
      if (typeof reference !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reference)) {
        return { ok: false, code: "INVALID_PLANNING_REFERENCE" };
      }
    }
  }
  for(const [key,reference] of Object.entries(qualityFieldReferences[table]??{})){
    if(key in patch && patch[key]!==null && !qualityReferenceEntry(reference,patch[key]))return {ok:false,code:'INVALID_GOVERNED_VALUE'};
  }
  for(const [key,value] of Object.entries(patch)){const options=projectFieldOptions(table,key,value);if(options&&!options.some(option=>option.value===value))return {ok:false,code:'INVALID_GOVERNED_VALUE'};}
  if (table === "project_risks") {
    for (const key of ["probability", "impact", "residual_probability", "residual_impact"]) {
      if (!(key in patch)) continue;
      const score = patch[key];
      if (score !== null && (typeof score !== "number" || !Number.isInteger(score) || score < 1 || score > 4)) return { ok: false, code: "INVALID_RISK_SCORE" };
      if (score === null && ["probability", "impact"].includes(key)) return { ok: false, code: "INVALID_RISK_SCORE" };
    }
  }
  return { ok: true, patch };
}

export function lifecycleStatusFor(
  table: ProjectMutationTable,
  operation: Exclude<ProjectMutationOperation, "modify">,
  mode: ProjectMutationStatusMode,
) {
  if (mode !== "management") return null;
  if (operation === "archive" && ["project_projects", "project_milestones", "project_tasks", "project_actions"].includes(table)) {
    return "archived";
  }
  if (operation !== "reactivate") return null;
  return ({
    project_projects: "active",
    project_milestones: "planned",
    project_tasks: "todo",
    project_actions: "todo",
  } as Partial<Record<ProjectMutationTable, string>>)[table] ?? null;
}
