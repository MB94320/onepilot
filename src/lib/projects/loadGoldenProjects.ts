import { createClient } from "@/lib/supabase/client";
import type { GoldenProject } from "./goldenModel";
import {assessedHealthStatus} from './projectHealthProjection';
import {auditProjectSummaryColumns} from './auditPublicReadModel';
import {projectClientResolver} from './projectClientReference';
import {projectFinanceOverview} from './projectFinanceOverview';

type QueryResult<T> = { data: T[] | null; error: { message: string } | null };
/** Bounded pagination; source failures and caps must remain visible, not become business zeroes. */
async function readRows<T>(name: string, request: (from: number, to: number) => PromiseLike<QueryResult<T>>, warnings: string[]) {
  const rows: T[] = [];
  for (let offset = 0; offset < 10000; offset += 500) {
    const result = await request(offset, offset + 499);
    if (result.error) { warnings.push(`${name} : source indisponible (${result.error.message}).`); return rows; }
    rows.push(...result.data || []);
    if ((result.data?.length || 0) < 500) return rows;
  }
  warnings.push(`${name} : limite de 10 000 lignes atteinte ; agrégats partiels.`);
  return rows;
}

export async function loadGoldenProjects(orgId: string) {
  const supabase = createClient();
  const orgRequest = supabase.from("organizations").select("id,name,slug");
  const org = await (/^[0-9a-f-]{36}$/i.test(orgId) ? orgRequest.eq("id", orgId) : orgRequest.eq("slug", orgId)).single();
  if (org.error || !org.data) throw new Error("Organisation inaccessible.");
  const organization = org.data;
  const warnings: string[] = [];
  const projects = await readRows("Projets", (from, to) => supabase.from("project_projects").select("*").eq("organization_id", organization.id).order("id").range(from, to), warnings);
  if (warnings.length && !projects.length) throw new Error(warnings.join(" "));
  const [clients, employees, risks, actions, deliverables, tasks, milestones, nonconformities, audits, financials, activity, health,canonicalClients] = await Promise.all([
    readRows("Clients", (from, to) => supabase.from("project_clients").select("id,name").eq("organization_id", organization.id).order("id").range(from, to), warnings),
    readRows("Responsables", (from, to) => supabase.from("hr_employee_overview").select("id,full_name,first_name,last_name").eq("organization_id", organization.id).order("id").range(from, to), warnings),
    readRows("Risques", (from, to) => supabase.from("project_risks").select("*").eq("organization_id", organization.id).is("archived_at", null).order("id").range(from, to), warnings),
    readRows("Actions", (from, to) => supabase.from("project_actions").select("*").eq("organization_id", organization.id).is("archived_at", null).order("id").range(from, to), warnings),
    readRows("Livrables", (from, to) => supabase.from("project_deliverables").select("*").eq("organization_id", organization.id).is("archived_at", null).order("id").range(from, to), warnings),
    readRows("Tâches", (from, to) => supabase.from("project_tasks").select("id,project_id,status").eq("organization_id", organization.id).is("archived_at", null).order("id").range(from, to), warnings),
    readRows("Jalons", (from, to) => supabase.from("project_milestones").select("*").eq("organization_id", organization.id).order("id").range(from, to), warnings),
    readRows("Non-conformités", (from, to) => supabase.from("project_nonconformities").select("*").eq("organization_id", organization.id).is("archived_at", null).order("id").range(from, to), warnings),
    readRows("Audits", (from, to) => supabase.from("project_audits").select(auditProjectSummaryColumns).eq("organization_id", organization.id).is("archived_at", null).order("audit_date", { ascending: false }).range(from, to), warnings),
    readRows("Finances", (from, to) => supabase.from("project_financial_metrics").select("project_id,period_start,pv,ev,ac,forecast_production_amount,forecast_cost_amount").eq("organization_id", organization.id).order("project_id").order("period_start").range(from, to), warnings),
    // Metadata only: never export the before/after business payloads of the audit log.
    readRows("Activité", (from, to) => supabase.from("project_audit_events").select("id,project_id,created_at,action,entity_table").eq("organization_id", organization.id).order("id").range(from, to), warnings),
    readRows("Santé évaluée", (from,to)=>supabase.from('project_health_snapshots').select('id,project_id,snapshot_date,health_status').eq('organization_id',organization.id).order('snapshot_date',{ascending:false}).order('id').range(from,to),warnings),
    readRows('Clients Commerce',(from,to)=>supabase.from('external_organizations').select('id,legal_name').eq('organization_id',organization.id).order('id').range(from,to),warnings),
  ]);
  const clientLabel=projectClientResolver(canonicalClients,clients);
  const employeeMap = new Map(employees.map((row) => [row.id, row.full_name || [row.first_name, row.last_name].filter(Boolean).join(" ")]));
  const healthMap=new Map<string,typeof health[number]>();for(const snapshot of health)if(!healthMap.has(snapshot.project_id))healthMap.set(snapshot.project_id,snapshot);
  const enriched: GoldenProject[] = projects.map((row) => ({ ...row,...projectFinanceOverview(row.id,financials),health_status:assessedHealthStatus(healthMap.get(row.id)), client_label:clientLabel(row), manager_name: employeeMap.get(row.project_manager_employee_id || "") || row.project_manager_name || "Non renseigné" }));
  const complete = (name: string) => !warnings.some(warning => warning.startsWith(name + " :"));
  const signalCoverage = {
    risks: complete("Risques"),
    actions: complete("Actions"),
    deliverables: complete("Livrables"),
    nonconformities: complete("Non-conformités"),
  };
  return { organization, projects: enriched, risks, actions, deliverables, tasks, milestones, nonconformities, audits, financials, activity, warnings, signalCoverage };
}
