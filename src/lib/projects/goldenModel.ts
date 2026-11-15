import type { Database } from "@/lib/supabase/database.types";
import { projectStatusSemantic } from "./projectSemantics.ts";
import {riskScore} from '../business/taxonomies.ts';
import {actionBlocksCloseout} from '../business/qualityRecords.ts';

type Tables = Database["public"]["Tables"];
export type GoldenProject = Tables["project_projects"]["Row"] & { manager_name: string; client_label: string;forecast_revenue?:number|null;forecast_cost?:number|null };
export type GoldenRisk = Tables["project_risks"]["Row"];
export type GoldenAction = Tables["project_actions"]["Row"];
export type GoldenDeliverable = Tables["project_deliverables"]["Row"];
export type ProjectFilters = { search: string; status: string; manager: string; client: string; health: string; start: string; end: string; currency: string };
export const emptyProjectFilters: ProjectFilters = { search: "", status: "", manager: "", client: "", health: "", start: "", end: "", currency: "" };
export type SortDirection = "asc" | "desc";

export function sortGoldenRows<T>(rows: readonly T[], value: (row: T) => string | number | null | undefined, direction: SortDirection, locale = "fr"): T[] {
  const collator = new Intl.Collator(locale, { numeric: true });
  return [...rows].sort((a, b) => {
    const left = value(a); const right = value(b);
    // Missing values remain last in both directions.
    if (left == null || left === "") return right == null || right === "" ? 0 : 1;
    if (right == null || right === "") return -1;
    const comparison = typeof left === "number" && typeof right === "number" ? left - right : collator.compare(String(left), String(right));
    return comparison * (direction === "asc" ? 1 : -1);
  });
}

export function filterGoldenProjects(rows: readonly GoldenProject[], filters: ProjectFilters) {
  const term = filters.search.trim().toLocaleLowerCase("fr");
  return rows.filter((row) => (filters.status === "archived" ? Boolean(row.archived_at) : !row.archived_at) &&
    (!term || `${row.code} ${row.name} ${row.client_label} ${row.manager_name}`.toLocaleLowerCase("fr").includes(term)) &&
    (!filters.status || filters.status === "archived" || row.status === filters.status) && (!filters.manager || row.manager_name === filters.manager) &&
    (!filters.client || row.client_label === filters.client) && (!filters.health || row.health_status === filters.health) &&
    (!filters.currency || row.currency === filters.currency) &&
    (!filters.start || Boolean(row.start_date && row.start_date >= filters.start)) &&
    (!filters.end || Boolean(row.end_date && row.end_date <= filters.end)));
}

export type GoldenAlert = { id: string; projectId: string; severity: "Critique" | "Élevée"; title: string; message: string; action: string; owner: string; due: string | null; kind: "risk" | "action" | "deliverable"; recordId?: string; grossScore?: number };
const closedStatuses = new Set(["closed", "completed", "done", "cancelled", "archived"]);
export function buildGoldenAlerts(projectIds: ReadonlySet<string>, risks: readonly GoldenRisk[], actions: readonly GoldenAction[], deliverables: readonly GoldenDeliverable[], date: string): GoldenAlert[] {
  const result: GoldenAlert[] = [];
  for (const row of risks) {
    const score = riskScore(row.probability,row.impact);
    if (projectIds.has(row.project_id) && !row.archived_at && !row.closed_at && !closedStatuses.has(row.status) && row.status!=='accepted' && score!==null && score >= 8) result.push({ id: `risk-${row.id}`, projectId: row.project_id, severity: "Critique", kind: "risk", recordId: row.id, grossScore:score, title: row.title, message: `Score brut enregistré : ${score}/16. Le résiduel reste évalué séparément.`, action: row.mitigation_plan || "Compléter le plan de réduction en revue de risques.", owner: row.owner_name || "Non renseigné", due: row.review_date });
  }
  for (const row of actions) {
    const due = row.replanned_due_date || row.due_date;
    if (row.project_id && projectIds.has(row.project_id) && (actionBlocksCloseout(row)||!row.archived_at && !row.closed_at && !row.actual_completion_date && !closedStatuses.has(row.status) && due&&due<date)) result.push({ id: `action-${row.id}`, projectId: row.project_id, severity: row.priority==='critical'?'Critique':"Élevée", kind: "action", recordId: row.id, title: row.title, message: row.priority==='critical'?'Action critique non clôturée et validée — bloque la clôture, même avant l’échéance.':"Action ouverte après son échéance enregistrée.", action: row.expected_result ? `Sécuriser le résultat attendu : ${row.expected_result}` : "Confirmer le responsable et replanifier avec justification.", owner: row.owner_name || "Non renseigné", due });
  }
  for (const row of deliverables) {
    const due = row.replanned_date || row.planned_date;
    if (projectIds.has(row.project_id) && !row.archived_at && !row.actual_delivery_date && !row.accepted_date && !closedStatuses.has(row.status) && !["accepted", "delivered"].includes(row.status) && due && due < date) result.push({ id: `deliverable-${row.id}`, projectId: row.project_id, severity: "Élevée", kind: "deliverable", recordId: row.id, title: row.name, message: "Livrable non livré après son échéance enregistrée.", action: "Enregistrer la preuve de livraison ou justifier la replanification.", owner: row.owner_name || "Non renseigné", due });
  }
  return result;
}

export function goldenStatus(value: string | null | undefined) {
  return projectStatusSemantic(value).label;
}
