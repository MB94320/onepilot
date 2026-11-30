"use client";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {qualityWorkflowViews} from '@/lib/projects/qualityNavigation';
import {readCompatibleAuditSummary,legacyAuditSummaryNotice} from '@/lib/projects/auditSummaryCompatibility';
import {deliveryMetricReport} from '@/lib/projects/deliveryMetricSeries';
import {riskResidualDistribution,riskReviewDistribution} from '@/lib/projects/riskResidualDistribution';
import {useDeliveryMetricSources} from '@/components/projects/useDeliveryMetricSources';
import {DeliveryMetricReferences} from '@/components/projects/DeliveryMetricReferences';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {qualityRiskId,qualityRiskSelection,resolveQualityRisk,qualityRiskActions,qualityRiskRegisterActions,readQualityRiskActions} from '@/lib/projects/qualityRiskNavigation';
import {qualityDeliverableSelection,resolveQualityDeliverable} from '@/lib/projects/qualityDeliverableNavigation';
import {qualityNcActionParent,qualityNcSelection,readQualityNcSelection,resolveQualityNc} from '@/lib/projects/qualityNcNavigation';
import {qualityNcCopy,qualityNcLabel} from '@/components/quality/qualityNcCopy';
import {qualityDeliverablesCopy,qualityDeliverablesHelp,qualityDeliverableStatusLabel,qualityDeliverableStatusKey,qualityDeliverableStatusMatches,type QualityDeliverablesCopy} from '@/components/quality/qualityDeliverablesCopy';
import {P6BusinessAlert} from '@/components/p6/P6BusinessAlert';
import PageHelp from '@/components/ui/PageHelp';
import {formatP6Date,formatP6Month,formatP6Number} from '@/lib/p6-ui/formatters';
import {resourcePagedCollection,type ResourcePage} from '@/lib/hr/resourcePagedCollection';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';

import { use, useMemo, useRef, useState, type ReactNode } from "react";
import {useRouter,useSearchParams} from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BarChart3, CheckCircle2, ClipboardCheck, Euro, Plus, Search, ShieldAlert, SlidersHorizontal } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer } from "recharts";
import {P6ChartXAxis as XAxis,P6ChartYAxis as YAxis,P6ChartTooltip as Tooltip} from '@/components/p6/P6ChartFormatting';

import {
  HrActionMenu,
  HrChartCard,
  HrColumnFilterMenu,
  HrMetricCard,
  HrResetFilters,
  HrSectionCard,
  HrStatusBadge,
  hrCancelButtonClassName,
  hrInputClassName,
  hrSaveButtonClassName,
  hrSelectClassName,
  hrTableClassName,
  hrTableHeaderClassName,
} from "@/components/hr/HrReferenceUi";
import { ProjectAlertsPanel } from "@/components/projects/ProjectReferenceUi";
import {P6Drawer,P6SemanticBadge,P6EmptyState,P6Loading,P6PageShell,P6KpiGroup,P6KpiCard,P6SectionCard,P6PropertyGrid,P6Button,P6CoverageNotice,P6ActionMenu} from '@/components/p6/P6Primitives';
import {ProjectRequirementsPanel} from '@/components/projects/ProjectRequirementsPanel';
import {auditDecisionLabel} from '@/lib/projects/auditAssessment';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6SearchableSelect} from '@/components/p6/P6SearchableSelect';
import {GoldenFilterPanel,formatGoldenResultCount} from '@/components/golden/GoldenPage';
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import ProjectRiskMatrix from "@/components/projects/ProjectRiskMatrix";
import {AuditMetadataForm,type AuditMetadataValues} from '@/components/quality/AuditMetadataForm';
import AuditComplianceBoard from "@/components/quality/AuditComplianceBoard";
import { CanonicalQualityContextForm } from "@/components/quality/CanonicalQualityRecordForm";
import { QualityRegistry } from '@/components/quality/QualityRegistry';
import {P6GovernedBadge} from "@/components/p6/P6BusinessBadge";
import {QualityDeliverableContext} from '@/components/quality/QualityDeliverableContext';
import {P6WorkflowSelector} from '@/components/p6/P6LocalSectionSelect';
import {canonicalNcProjection,qualityActionIsOpen,qualityActionDueDate} from '@/lib/business/qualityRecords';
import {operationalStatusEntry,operationalStatusIsMastered,operationalStatusIsTerminal,qualityReferenceLabel,riskCriticalityEntry,riskScore} from '@/lib/business/taxonomies';
import {measureRecordedRiskExposure} from '@/lib/business/riskExposure';
import {formatRiskExposure,riskExposureCopy} from '@/lib/p6-ui/riskExposurePresentation';
import DataExportMenu, { type ExportColumn } from "@/components/ui/DataExportMenu";
import PageHeader from "@/components/ui/PageHeader";
import PageTutorial from "@/components/ui/PageTutorial";
import { createClient } from "@/lib/supabase/client";
import { resolveAdvancedQuality } from "@/lib/subscription/featureGate";
import {HelpRegistry} from '@/lib/v18-core';
import {mutateProjectRecord} from '@/lib/projects/projectMutations';
import {isProjectMutationTable} from '@/lib/projects/projectMutationContract';

type DynamicValue = ReturnType<typeof JSON.parse>;
type AnyRow = Record<string, DynamicValue>;
type QualityMode = "quality" | "risks" | "deliverables" | "nonconformities" | "audits";
type FinanceMode = "finance" | "margins" | "billing" | "cash" | "collections" | "expenses";
export type OperationalMode = QualityMode | FinanceMode;
type Tab = "summary" | "pilotage" | "analyses" | "charts" | "matrix" | "actions" | "alerts" | "requirements";
type Column = { key: string; label: string; value: (row: AnyRow) => ReactNode; raw: (row: AnyRow) => unknown; exportValue?:ExportColumn<AnyRow>['value']; displayValue?:(row:AnyRow)=>string; width?: string; kind?: "date"; secondary?:boolean };

const supabase = createClient();
const isFinance = (mode: OperationalMode) => ["finance", "margins", "billing", "cash", "collections"].includes(mode);
const isQuality = (mode: OperationalMode) => ['quality','risks','deliverables','nonconformities','audits'].includes(mode);
const qualityContextDefaults={view:'summary',search:'',project:'',status:'',riskRecord:'',riskAction:'',recordId:'',recordProjectId:'',...qualityNcSelection()};
const qualityContextAliases={search:'q',project:'projectId'};

function readRiskRegisterCursor(search:Pick<URLSearchParams,'getAll'>){
 const records=search.getAll('riskRecord'),actions=search.getAll('riskAction');
 const requested=records.length>0||actions.length>0;
 const record=records.length===1?qualityRiskId(records[0]):null;
 const action=actions.length===1?qualityRiskId(actions[0]):null;
 const valid=Boolean(record)&&(actions.length===0||Boolean(action));
 return {requested,record:valid?record:null,action:valid?action??'':''};
}
const configs: Record<OperationalMode, { title: string; subtitle: string; singular: string; table?: string; prefix?: string }> = {
  quality: { title: "Qualité & risques", subtitle: "Pilotez les risques, livrables, non-conformités et audits dans un registre transverse unique.", singular: "élément qualité" },
  risks: { title: "Registre des risques", subtitle: "Identifiez, valorisez et traitez les menaces et opportunités projet ou transverses.", singular: "risque", table: "project_risks", prefix: "RIS" },
  deliverables: { title: "Livrables", subtitle: "Suivez les engagements, leur acceptation, leur ponctualité et leur conformité du premier coup.", singular: "livrable", table: "project_deliverables", prefix: "LIV" },
  nonconformities: { title: "Non-conformités", subtitle: "Centralisez les écarts, causes racines, corrections, preuves et contrôles d’efficacité.", singular: "non-conformité", table: "project_nonconformities", prefix: "NC" },
  audits: { title: "Audits", subtitle: "Planifiez les audits AVV et Delivery, mesurez la conformité et suivez les décisions.", singular: "audit", table: "project_audits", prefix: "AUD" },
  finance: { title: "Finance", subtitle: "Réconciliez valeur planifiée, valeur acquise, coûts, production, facturation et encaissement.", singular: "période financière", table: "project_financial_periods" },
  margins: { title: "Marges", subtitle: "Analysez les marges prévisionnelles et réelles, leurs écarts et leurs causes.", singular: "période financière", table: "project_financial_periods" },
  billing: { title: "Facturation", subtitle: "Pilotez production, bons de livraison, autorisations de facturation et factures.", singular: "période de facturation", table: "project_financial_periods" },
  cash: { title: "Trésorerie", subtitle: "Suivez facturation, encaissements, décaissements et besoin de trésorerie.", singular: "flux financier", table: "project_financial_periods" },
  collections: { title: "Relances & recouvrement", subtitle: "Priorisez les encours, retards de paiement et actions de recouvrement.", singular: "encours", table: "project_financial_periods" },
  expenses: { title: "Notes de frais", subtitle: "Saisissez, contrôlez et validez les dépenses, justificatifs et rattachements analytiques projet.", singular: "note de frais", table: "finance_expense_reports", prefix: "NDF" },
};

const number = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : 0;
const text = (value: unknown) => String(value ?? "").trim();
const euro = (value: unknown) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(number(value));
const percent = (value: unknown) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(number(value))} %`;
const date = (value: unknown) => value ? new Intl.DateTimeFormat("fr-FR").format(new Date(`${String(value).slice(0, 10)}T12:00:00`)) : "—";
const month = (value: unknown) => value ? new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit" }).format(new Date(`${String(value).slice(0, 10)}T12:00:00`)) : "—";
const projectLabel = (row: AnyRow) => row.project_code ? `${row.project_code} · ${row.project_name}` : "Dossier transverse";

function frenchStatus(value: unknown) {
  return operationalStatusEntry(value).label;
}
function tone(value: unknown) {
  return ({success:'completed',warning:'in_progress',danger:'blocked',info:'planned',neutral:'unassessed'} as const)[operationalStatusEntry(value).tone];
}
function measuredRisk(row:AnyRow){return riskScore(row.probability,row.impact);}
function strategy(value: unknown) { return qualityReferenceLabel('risk_strategy',value); }

async function resolveOrganization(orgId: string) {
  const request = (supabase.from("organizations" as never) as unknown as DynamicValue).select("id,name,slug");
  const result = /^[0-9a-f-]{36}$/i.test(orgId) ? await request.eq("id", orgId).maybeSingle() : await request.eq("slug", orgId).maybeSingle();
  if (result.error) throw new Error(result.error.message);
  if (!result.data?.id) throw new Error("Organisation introuvable.");
  return result.data as AnyRow;
}
async function loadOperational(orgId: string, mode: OperationalMode) {
  const organization = await resolveOrganization(orgId);
  const advancedQuality = ["quality","audits","nonconformities"].includes(mode) ? await resolveAdvancedQuality({
    check: async () => {
      const r = await supabase.rpc("p6_feature_authorized" as never, {p_tenant:organization.id,p_feature:"quality.capa",p_permission:"READ"} as never);
      return {data:r.data as unknown as boolean|null,error:r.error};
    },
    legacyVersion: async () => {
      const r = await (supabase.from("platform_subscriptions" as never) as unknown as DynamicValue).select("platform_plan_versions(version)").eq("organization_id",organization.id).eq("is_current",true).maybeSingle();
      return r.error ? null : r.data?.platform_plan_versions?.version ?? null;
    },
  }) : false;
  if (["audits","nonconformities"].includes(mode) && !advancedQuality) throw Error("Cette capacité Qualité avancée n’est pas incluse dans votre offre. Les risques et actions essentiels restent accessibles selon vos droits.");
  const [projectResult, employeeResult] = await Promise.all([
    (supabase.from("project_projects" as never) as unknown as DynamicValue).select("*").eq("organization_id", organization.id).is("archived_at", null).order("code"),
    (supabase.from("hr_employee_overview" as never) as unknown as DynamicValue).select("*").eq("organization_id", organization.id).order("full_name"),
  ]);
  if (projectResult.error) throw new Error(projectResult.error.message);
  if (employeeResult.error) throw new Error(employeeResult.error.message);
  const projects: AnyRow[] = projectResult.data || [];
  const employees: AnyRow[] = employeeResult.data || [];
  const write=isQuality(mode)?await supabase.rpc('p6one_authorize' as never,{p_organization_id:organization.id,p_module_key:'quality',p_permission_key:'WRITE'} as never):{data:false,error:null};
  const readWarnings:string[]=[];
  const common={organization,projects,employees,advancedQuality,readWarnings,canWrite:!write.error&&write.data===true,writeAvailable:!write.error,actionsAvailable:true,actions:[] as AnyRow[]};
  const projectMap = new Map(projects.map((project) => [project.id, project]));
  const employeeMap=new Map(employees.map(employee=>[employee.id,employee.full_name||employee.employee_number]));
  const read = async (table: string) => {
    const projectAndOwner = (row: AnyRow) => ({ ...row,
      ...(row.owner_employee_id && !row.owner_name ? {owner_name:employeeMap.get(row.owner_employee_id)??(mode==='deliverables'||mode==='nonconformities'?null:'Ressource non accessible')} : {}),
      project_code:projectMap.get(row.project_id)?.code, project_name:projectMap.get(row.project_id)?.name,
    });
    if (table === 'project_nonconformities') {
      const rows=await resourcePagedCollection<AnyRow>((from,to) =>
        (supabase.from(table as never) as unknown as DynamicValue).select('*',{count:'exact'})
          .eq('organization_id',organization.id).is('archived_at',null).order('created_at',{ascending:false}).order('id').range(from,to) as PromiseLike<ResourcePage<AnyRow>>,
        row=>String(row.id??''));
      if (rows.some(row=>row.organization_id!==organization.id)) throw Error('Périmètre Qualité incohérent.');
      return rows.map(projectAndOwner);
    }
    const rows:AnyRow[]=[];
    for(let offset=0;offset<10000;offset+=500){
      const request=(columns:string)=>{const query=(supabase.from(table as never) as unknown as DynamicValue).select(columns).eq("organization_id", organization.id).is("archived_at", null).order("created_at", { ascending: false });return isQuality(mode)?query.order('id').range(offset,offset+499):query.limit(1000);};
      const result=table==='project_audits'?await readCompatibleAuditSummary<AnyRow>(request):await request('*');
      if(table==='project_audits'&&result.readModel==='legacy'&&!result.error&&!readWarnings.includes(legacyAuditSummaryNotice))readWarnings.push(legacyAuditSummaryNotice);
      if(result.error)throw new Error(result.error.message);
      rows.push(...result.data||[]);
      if(!isQuality(mode)||(result.data?.length??0)<500)return rows.map(projectAndOwner);
    }
    throw Error('Périmètre Qualité trop volumineux : aucun agrégat partiel n’est présenté comme complet.');
  };
  if (mode === "quality") {
    const [risks, deliverables, nonconformities, audits, actions] = await Promise.all([read("project_risks"), read("project_deliverables"), advancedQuality ? read("project_nonconformities") : Promise.resolve([]), advancedQuality ? read("project_audits") : Promise.resolve([]), read("project_actions")]);
    const linkedActions = (sourceType: string, sourceId: string) => actions.filter((action: AnyRow) =>
      (action.source_entity_type === sourceType && action.source_entity_id === sourceId)
      || (action.origin_type === sourceType && action.origin_id === sourceId));
    return { ...common, actions, rows: [
      ...risks.map((row: AnyRow) => ({ ...row, entity_type: "Risque", display_code: row.code, display_name: row.title, _actions: linkedActions("risk", row.id) })),
      ...deliverables.map((row: AnyRow) => ({ ...row, entity_type: "Livrable", display_code: row.code, display_name: row.name, _actions: linkedActions("deliverable", row.id) })),
      ...nonconformities.map((row: AnyRow) => ({ ...canonicalNcProjection(row,actions), entity_type: "Non-conformité", display_code: row.code, display_name: row.title, _actions: linkedActions("nonconformity", row.id) })),
      ...audits.map((row: AnyRow) => ({ ...row, entity_type: "Audit", display_code: row.audit_number, display_name: auditDecisionLabel(row.decision), _actions: linkedActions("audit", row.id) })),
    ] };
  }
  let rows:AnyRow[] = configs[mode].table ? await read(configs[mode].table!) : [];
  if(mode==='risks'){
    const {actions,available}=await readQualityRiskActions(()=>read("project_actions"));
    return {...common,actions,actionsAvailable:available,rows:rows.map(row=>({...row,_actions:qualityRiskActions(row,actions)}))};
  }
  if (["deliverables", "nonconformities", "audits"].includes(mode)) {
    const actions = await read("project_actions");
    common.actions=actions;
    const sourceType = mode === "deliverables" ? "deliverable" : mode === "nonconformities" ? "nonconformity" : "audit";
    rows = rows.map((row: AnyRow) => ({ ...(mode==='nonconformities'?canonicalNcProjection(row,actions):row), _actions: actions.filter((action: AnyRow) =>
      (action.source_entity_type === sourceType && action.source_entity_id === row.id)
      || (action.origin_type === sourceType && action.origin_id === row.id)) }));
  }
  const normalizedRows = mode === "expenses" ? rows.map((row: AnyRow) => ({ ...row, period_start: row.expense_month, production_amount: row.total_amount, owner_name: row.employee_name })) : rows;
  return { ...common, rows: normalizedRows };
}

function columnsFor(mode: OperationalMode,english=false): Column[] {
  const entry=(value:unknown,row?:AnyRow)=>operationalStatusEntry(value,mode==='quality'?({Risque:'project_risks',Livrable:'project_deliverables','Non-conformité':'project_nonconformities',Audit:'project_audits'} as Record<string,string>)[row?.entity_type]:configs[mode].table??undefined);
  const frenchStatus=(value:unknown,row?:AnyRow)=>entry(value,row).label;
  const badge = (value: unknown,row?:AnyRow) => <P6SemanticBadge tone={entry(value,row).tone} label={frenchStatus(value,row)} />;
  const commonProject: Column[] = [{key:"description",label:"Description",raw:row=>row.description||null,value:row=>row.description||"Non renseignée",secondary:true},{key:"project",label:"N° projet",value:row=>row.project_code||"Non renseigné",raw:row=>row.project_code||null},{key:"project_name",label:"Intitulé projet",value:row=>row.project_name||"Non renseigné",raw:row=>row.project_name||null}];
  if (mode === "quality") return [
    { key: "type", label: "Type", value: (row) => row.entity_type, raw: (row) => row.entity_type },
    { key: "code", label: "Référence", value: (row) => row.display_code || "—", raw: (row) => row.display_code || "—" }, ...commonProject,
    { key: "name", label: "Désignation", value: (row) => row.display_name || "—", raw: (row) => row.display_name || "—", width: "min-w-72" },
    { key: "status", label: "Statut", value: (row) => badge(row.status,row), raw: (row) => frenchStatus(row.status,row) },
    { key: "owner", label: "Responsable", value: (row) => row.owner_name || row.auditor_name || "Non affecté", raw: (row) => row.owner_name || row.auditor_name || "Non affecté" },
    { key: "date", label: "Échéance / revue", value: (row) => date(row.review_date || row.planned_date || row.due_date || row.audit_date), raw: (row) => row.review_date || row.planned_date || row.due_date || row.audit_date || null, kind: 'date' },
  ];
  if (mode === "risks") return [
    { key: "code", label: "N° risque", value: (row) => row.code, raw: (row) => row.code }, ...commonProject,
    { key: "title", label: "Risque", value: (row) => row.title, raw: (row) => row.title, width: "min-w-72" },
    { key: "probability", label: "Probabilité", value: (row) => row.probability, raw: (row) => row.probability },
    { key: "impact", label: "Impact", value: (row) => row.impact, raw: (row) => row.impact },
    { key: "criticality", label: "Criticité", value: (row) => {const entry=riskCriticalityEntry(measuredRisk(row));return <P6SemanticBadge label={entry.label} tone={entry.tone}/>;}, raw: (row) => riskCriticalityEntry(measuredRisk(row)).label },
    ...(['gross','residual'] as const).map(basis => {
      const amount = (row: AnyRow) => measureRecordedRiskExposure(row)[basis].exposure;
      return {
        key: `exposure-${basis}`,
        label: riskExposureCopy(english)[basis],
        raw: amount,
        exportValue: amount,
        value: (row: AnyRow) => formatRiskExposure(amount(row),english),
      };
    }),
    { key: "strategy", label: "Stratégie", value: (row) => strategy(row.response_strategy), raw: (row) => strategy(row.response_strategy) },
    { key: "action_plan", label: "Plan d’actions", value: (row) => `${row._actions?.length || 0} action(s)`, raw: (row) => `${row._actions?.length || 0} action(s)` },
    { key: "owner", label: "Responsable", value: (row) => row.owner_name || "Non affecté", raw: (row) => row.owner_name || "Non affecté" },
    { key: "status", label: "Statut", value: (row) => badge(row.status), raw: (row) => frenchStatus(row.status) },
    { key: "review", label: "Prochaine revue", value: (row) => date(row.review_date), raw: (row) => row.review_date || null, kind: 'date' },
  ];
  if (mode === "deliverables") {
    const copy=qualityDeliverablesCopy(english),locale=english?'en':'fr';
    const dateColumn=(key:string,label:string,field:string):Column=>{
      const displayValue=(row:AnyRow)=>formatP6Date(row[field],{locale,fallback:''});
      return {key,label,value:row=>displayValue(row)||'—',displayValue,raw:row=>row[field]||null,kind:'date'};
    };
    const name=(row:AnyRow)=>row.name||copy.missing;
    const owner=(row:AnyRow)=>row.owner_name||(row.owner_employee_id?copy.ownerUnavailable:copy.unassigned);
    const firstPass=(row:AnyRow)=>row.first_time_right===true?copy.pass:row.first_time_right===false?copy.rework:copy.notAssessed;
    const statusLabel=(row:AnyRow)=>qualityDeliverableStatusLabel(row.status,english);
    return [
      {key:'code',label:copy.reference,value:row=>row.code||copy.missing,raw:row=>row.code},
      {key:'description',label:'Description',value:row=>row.description||copy.missing,raw:row=>row.description||null,secondary:true},
      {key:'project',label:copy.projectCode,value:row=>row.project_code||copy.missing,raw:row=>row.project_code||null},
      {key:'project_name',label:copy.projectName,value:row=>row.project_name||copy.missing,raw:row=>row.project_name||null},
      {key:'name',label:copy.name,value:name,raw:row=>row.name,width:'min-w-72'},
      {key:'owner',label:copy.owner,value:owner,raw:owner},
      dateColumn('planned',copy.planned,'planned_date'),dateColumn('forecast',copy.forecast,'replanned_date'),
      dateColumn('actual',copy.actual,'actual_delivery_date'),dateColumn('acceptance',copy.accepted,'accepted_date'),
      dateColumn('ftr_date',copy.ftrDate,'first_time_right_date'),
      {key:'status',label:copy.status,value:row=><P6SemanticBadge tone={entry(row.status).tone} label={statusLabel(row)}/>,raw:statusLabel},
      {key:'quality',label:copy.firstPass,value:row=><P6SemanticBadge tone={row.first_time_right===true?'success':row.first_time_right===false?'warning':'neutral'} label={firstPass(row)}/>,raw:firstPass},
    ];
  }
  if (mode === "nonconformities") {
    const copy=qualityNcCopy(english);
    return [
    { key: "code", label: copy.reference, value: (row) => row.code, raw: (row) => row.code },
    ...commonProject.map(c=>({...c,label:c.key==='project'?copy.projectNumber:c.key==='project_name'?copy.projectName:c.label,value:(row:AnyRow)=>c.raw(row)==null?copy.missing:c.value(row)})),
    { key: "title", label: english?"Nonconformity":"Non-conformité", value: (row) => row.title, raw: (row) => row.title, width: "min-w-72" },
    { key: "severity", label: english?"Severity":"Gravité", value: (row) => <HrStatusBadge status={text(row.severity) === "critical" ? "blocked" : text(row.severity) === "major" ? "in_progress" : "planned"} label={qualityNcLabel("nc_severity",row.severity,english)} />, raw: (row) => qualityNcLabel("nc_severity",row.severity,english) },
    { key: "detected", label: english?"Detected on":"Détectée le", value: (row) => formatP6Date(row.detected_at,{locale:english?"en":"fr"}), raw: (row) => row.detected_at || null, kind: 'date' },
    { key: "due", label: copy.due, value: row => formatP6Date(row.due_date,{locale:english?"en":"fr"}), raw: row => row.due_date ?? null, kind: 'date' },
    { key: "owner", label: copy.owner, value: row => row.owner_name || (row.owner_employee_id?copy.ownerUnavailable:copy.unassigned), raw: row => row.owner_name ?? null },
    { key: "recurrence", label: english?"Recurrence":"Récurrence", value: (row) => row.recurrence_count ?? qualityNcCopy(english).missing, raw: (row) => row.recurrence_count ?? null, exportValue: (row) => row.recurrence_count ?? null },
    { key: "effectiveness", label: english?"Effectiveness":"Efficacité", value: (row) => qualityNcLabel("effectiveness",row.effectiveness_status,english), raw: (row) => qualityNcLabel("effectiveness",row.effectiveness_status,english) },
    { key: "status", label: copy.status, value: row => <P6SemanticBadge semanticValue={row.status} tone={operationalStatusEntry(row.status,'project_nonconformities').tone} label={qualityNcLabel('nc_status',row.status,english)}/>, raw: row => qualityNcLabel('nc_status',row.status,english) },
    ];
  }
  if (mode === "audits") return [
    { key: "code", label: "N° audit", value: (row) => row.audit_number, raw: (row) => row.audit_number }, ...commonProject,
    { key: "type", label: "Type", value: (row) => qualityReferenceLabel('audit_type',row.audit_type), raw: (row) => qualityReferenceLabel('audit_type',row.audit_type) },
    { key: "date", label: "Date", value: (row) => date(row.audit_date), raw: (row) => row.audit_date || null, kind: 'date' },
    { key: "auditor", label: "Responsable", value: (row) => row.responsible_name || row.auditor_name || "Non affecté", raw: (row) => row.responsible_name || row.auditor_name || "Non affecté" },
    { key: "score", label: "Conformité", value: (row) => percent(row.overall_score), raw: (row) => number(row.overall_score) },
    { key: "previous", label: "Audit précédent", value: (row) => percent(row.previous_score), raw: (row) => number(row.previous_score) },
    { key: "decision", label: "Décision", value: (row) => row.decision || "À statuer", raw: (row) => row.decision || "À statuer" },
    { key: "checklist", label: "Checklist", value: (row) => <HrStatusBadge status={row.checklist_status === "completed" ? "completed" : row.checklist_status === "in_progress" ? "in_progress" : "planned"} label={row.checklist_status === "completed" ? "Terminée" : row.checklist_status === "in_progress" ? "En cours" : "À passer"} />, raw: (row) => row.checklist_status === "completed" ? "Terminée" : row.checklist_status === "in_progress" ? "En cours" : "À passer" },
    { key: "status", label: "Statut", value: (row) => badge(row.status), raw: (row) => frenchStatus(row.status) },
  ];
  if (mode === "expenses") return [
    { key: "code", label: "N° note de frais", value: (row) => row.report_number, raw: (row) => row.report_number },
    { key: "employee", label: "Ressource", value: (row) => row.employee_name, raw: (row) => row.employee_name, width: "min-w-52" },
    { key: "number", label: "Matricule", value: (row) => row.employee_number || "—", raw: (row) => row.employee_number || "—" },
    ...commonProject,
    { key: "client", label: "Client", value: (row) => row.client_name || "—", raw: (row) => row.client_name || "—" },
    { key: "month", label: "Mois", value: (row) => month(row.expense_month), raw: (row) => month(row.expense_month) },
    { key: "amount", label: "Montant", value: (row) => euro(row.total_amount), raw: (row) => number(row.total_amount) },
    { key: "billable", label: "Refacturable", value: (row) => row.billable_to_client ? "Oui" : "Non", raw: (row) => row.billable_to_client ? "Oui" : "Non" },
    { key: "manager", label: "Validation manager", value: (row) => row.manager_approved_at ? "Validée" : "À valider", raw: (row) => row.manager_approved_at ? "Validée" : "À valider" },
    { key: "finance", label: "Validation Finance", value: (row) => row.finance_approved_at ? "Validée" : "À valider", raw: (row) => row.finance_approved_at ? "Validée" : "À valider" },
    { key: "status", label: "Statut", value: (row) => badge(row.status), raw: (row) => frenchStatus(row.status) },
  ];
  return [
    ...commonProject,
    { key: "period", label: "Période", value: (row) => row.period_start ? new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date(`${String(row.period_start).slice(0, 10)}T12:00:00`)) : "—", raw: (row) => row.period_start ? new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date(`${String(row.period_start).slice(0, 10)}T12:00:00`)) : "—" },
    { key: "pv", label: "VP", value: (row) => euro(row.planned_value), raw: (row) => number(row.planned_value) },
    { key: "ev", label: "VA", value: (row) => euro(row.earned_value), raw: (row) => number(row.earned_value) },
    { key: "ac", label: "CR", value: (row) => euro(row.actual_cost), raw: (row) => number(row.actual_cost) },
    { key: "production", label: "Production", value: (row) => euro(row.production_amount), raw: (row) => number(row.production_amount) },
    { key: "invoiced", label: "Facturé", value: (row) => euro(row.invoiced_amount), raw: (row) => number(row.invoiced_amount) },
    { key: "collected", label: "Encaissé", value: (row) => euro(row.collected_amount), raw: (row) => number(row.collected_amount) },
    { key: "margin", label: "Marge réelle", value: (row) => percent(number(row.production_amount) ? ((number(row.production_amount) - number(row.actual_cost)) / number(row.production_amount)) * 100 : 0), raw: (row) => number(row.production_amount) ? ((number(row.production_amount) - number(row.actual_cost)) / number(row.production_amount)) * 100 : 0 },
    { key: "outstanding", label: "Encours", value: (row) => euro(row.outstanding_amount || Math.max(0, number(row.invoiced_amount) - number(row.collected_amount))), raw: (row) => number(row.outstanding_amount || Math.max(0, number(row.invoiced_amount) - number(row.collected_amount))) },
    { key: "pca", label: "PCA", value: (row) => euro(row.pca_amount || Math.max(0, number(row.invoiced_amount) - number(row.production_amount))), raw: (row) => number(row.pca_amount || Math.max(0, number(row.invoiced_amount) - number(row.production_amount))) },
    { key: "fae", label: "FAE", value: (row) => euro(row.unbilled_revenue_amount || Math.max(0, number(row.production_amount) - number(row.invoiced_amount))), raw: (row) => number(row.unbilled_revenue_amount || Math.max(0, number(row.production_amount) - number(row.invoiced_amount))) },
    { key: "terms", label: "Délai de paiement", value: (row) => `${number(row.payment_terms_days || 30)} jours`, raw: (row) => `${number(row.payment_terms_days || 30)} jours` },
    { key: "reliability", label: "Fiabilité", value: (row) => percent(row.reporting_reliability_percent), raw: (row) => number(row.reporting_reliability_percent) },
  ];
}

const blankForm = () => ({ project_id: "", code: "", name: "", description: "", owner_name: "", employee_id: "", employee_number: "", company_name: "ONEPILOT", agency_name: "", client_name: "", billable_to_client: false, training_related: false, payment_terms_days: "30", status: "open", date1: "", date2: "", date3: "", date4: "", date5: "", probability: "1", impact: "1", amount1: "0", amount2: "0", amount3: "0", amount4: "0", amount5: "0", amount6: "0", amount7: "0", amount8: "0", amount9: "0", strategy: "mitigate", severity: "minor", quality_status: "pending", first_time_right: "", audit_type: "delivery", score: "", previous_score: "", decision: "", comment: "", action_title: "", action_due_date: "", action_priority: "medium", containment_action: "", root_cause: "", correction_action: "", preventive_action: "", why1: "", why2: "", why3: "", why4: "", why5: "" });

export default function OperationalModulePage({ params, mode }: { params: Promise<{ orgId: string }>; mode: OperationalMode }) {
  const { orgId } = use(params);
  const english=useP6SelectorLanguage()==='EN';
  const router=useRouter();
  const searchParams=useSearchParams();
  const ncCopy=qualityNcCopy(english);
  const ncPage=mode==='nonconformities';
  const ncEnglish=ncPage&&english;
  const deliveryCopy=mode==='deliverables'?qualityDeliverablesCopy(english):null;
  const deliveryLocale=english?'en':'fr';
  const riskActionsCopy=english
   ?{title:'Linked risk actions',create:'Create an action',unavailable:'Linked actions unavailable',empty:'No linked action in the current scope'}
   :{title:'Actions liées aux risques',create:'Créer une action',unavailable:'Actions liées indisponibles',empty:'Aucune action liée dans le périmètre courant'};
  const page = deliveryCopy?{...configs.deliverables,title:deliveryCopy.title,subtitle:deliveryCopy.description}:mode==='nonconformities'?{...configs.nonconformities,title:ncCopy.title,subtitle:ncCopy.description}:configs[mode];
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["operational-module", orgId, mode], queryFn: () => loadOperational(orgId, mode) });
  const [localTab,setLocalTab]=useState<Tab>('pilotage');
  const [context,updateContext]=useWorkspaceQuery(qualityContextDefaults,qualityContextAliases);
  const allowedQualityViews:Tab[]=['summary','pilotage','analyses','charts','alerts',...(mode==='quality'?['requirements' as const]:[]),...(mode==='risks'?['matrix' as const]:[]),...(['quality','risks','nonconformities'].includes(mode)?['actions' as const]:[])];
  const ncSelection=readQualityNcSelection(searchParams);
  const requestedQualityView=mode==='deliverables'&&context.recordId&&context.view==='summary'?'pilotage':
    mode==='nonconformities'&&ncSelection.state!=='none'&&context.view==='summary'?'pilotage':context.view;
  const tab:Tab=isQuality(mode)?allowedQualityViews.find(view=>view===requestedQualityView)??'summary':localTab;
  const setTab=(value:Tab)=>isQuality(mode)?updateContext({view:value,...(mode==='risks'&&value!==tab?qualityRiskSelection(null):{}),...(mode==='deliverables'&&value!=='pilotage'?qualityDeliverableSelection():{}),...(mode==='nonconformities'?qualityNcSelection():{})}):setLocalTab(value);
  const [view, setView] = useState<"cards" | "table">("cards");
  const [localSearch,setLocalSearch]=useState(''),[localProject,setLocalProject]=useState(''),[localStatus,setLocalStatus]=useState('');
  const search=isQuality(mode)?context.search:localSearch,project=isQuality(mode)?context.project:localProject,status=isQuality(mode)?context.status:localStatus;
  const setSearch=(value:string)=>isQuality(mode)?updateContext({search:value}):setLocalSearch(value);
  const setProject=(value:string)=>isQuality(mode)?updateContext({project:value}):setLocalProject(value);
  const setStatus=(value:string)=>isQuality(mode)?updateContext({status:value}):setLocalStatus(value);
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({});
  const [selected, setSelected] = useState<AnyRow | null>(null);
  const [editing, setEditing] = useState<AnyRow | null>(null);
  const [qualityEditing, setQualityEditing] = useState<{table:'project_risks'|'project_nonconformities'|'project_actions';row:AnyRow} | null>(null);
  const [qualityDelivery,setQualityDelivery]=useState<{mode:'view'|'edit'|'create';row?:AnyRow}|null>(null);
  const [qualityAction,setQualityAction]=useState<AnyRow|null>(null);
  const [form, setForm] = useState(blankForm());
  const tableRef = useRef<HTMLElement | null>(null);
  const rows: AnyRow[] = query.data?.rows || [];
  const columns=useMemo(()=>columnsFor(mode,english),[mode,english]);
  const valueFor = (row: AnyRow, column: Column) => String(column.raw(row) ?? "—");
  const filteredRows = rows.filter((row) => {
    const locale=deliveryCopy?deliveryLocale:'fr';
    const haystack = columns.map(column=>[valueFor(row,column),column.kind==='date'?(column.displayValue?.(row)??date(String(column.raw(row)??''))):''].join(' ')).join(' ').toLocaleLowerCase(locale);
    const statusMatches=deliveryCopy?qualityDeliverableStatusMatches(row.status,status):!status||(ncPage?status===String(row.status??'_unspecified')||status===frenchStatus(row.status):columns.find(c=>c.key==='status')?.raw(row)===status);
    return (!search.trim() || haystack.includes(search.trim().toLocaleLowerCase(locale))) && (!project || row.project_id === project) && statusMatches && columns.every((column) => !columnFilters[column.key]?.length || columnFilters[column.key].includes(valueFor(row, column)));
  });
  const riskCursor=readRiskRegisterCursor(searchParams);
  const riskRecordRequested=mode==='risks'&&['pilotage','actions'].includes(tab)&&riskCursor.requested;
  const selectedRisk=riskRecordRequested&&riskCursor.record?resolveQualityRisk(riskCursor.record,filteredRows):null;
  const deliverableRequested=mode==='deliverables'&&tab==='pilotage'&&Boolean(context.recordId);
  const selectedDeliverable=deliverableRequested?resolveQualityDeliverable(context,filteredRows):null;
  const closeDeliverable=()=>updateContext({view:'pilotage',...qualityDeliverableSelection()});
  const ncRecordRequested=mode==='nonconformities'&&['pilotage','actions'].includes(tab)&&ncSelection.state!=='none';
  const selectedNc=ncRecordRequested&&ncSelection.state==='ready'?resolveQualityNc(ncSelection,filteredRows,query.data?.organization.id??''):null;
  const closeNc=()=>updateContext({view:tab,...qualityNcSelection()});
  const filtersActive = Boolean(search || project || status || Object.values(columnFilters).some((values) => values.length));
  const statuses = [...new Set(rows.map((row) => deliveryCopy?(qualityDeliverableStatusKey(row.status)||'_unspecified'):ncPage?String(row.status??'_unspecified'):String(columns.find(c=>c.key==='status')?.raw(row)??'Non renseigné')))].sort((a, b) => deliveryCopy?qualityDeliverableStatusLabel(a,english).localeCompare(qualityDeliverableStatusLabel(b,english),deliveryLocale):a.localeCompare(b, 'fr'));
  const exportColumns: ExportColumn<AnyRow>[] = columns.map((column) => ({ key: column.key, label: column.label, value: column.exportValue ?? ((row) => valueFor(row, column)) }));
  const resetFilters = () => { setSearch(""); setProject(""); setStatus(""); setColumnFilters({}); };

  const financialSeries = useMemo(() => {
    const map = new Map<string, AnyRow>();
    filteredRows.forEach((row) => { const key = String(row.period_start || "").slice(0, 7); if (!key) return; const current = map.get(key) || { key, month: month(row.period_start), pv: 0, ev: 0, ac: 0, production: 0, invoiced: 0, collected: 0 }; current.pv += number(row.planned_value); current.ev += number(row.earned_value); current.ac += number(row.actual_cost); current.production += number(row.production_amount); current.invoiced += number(row.invoiced_amount); current.collected += number(row.collected_amount); current.margin = current.production ? ((current.production - current.ac) / current.production) * 100 : 0; map.set(key, current); });
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [filteredRows]);
  const monthlySeries = useMemo(() => {
    const map = new Map<string, AnyRow>();
    filteredRows.forEach((row) => { const source = row.audit_date || row.detected_at || row.planned_date || row.review_date || row.created_at; const key = String(source || "").slice(0, 7); if (!key) return; const current = map.get(key) || { key, month: ncEnglish?formatP6Month(source,{locale:"en"}):month(source), total: 0, critical: 0 }; current.total += 1; if (mode === "risks" || row.entity_type === "Risque" ? (measuredRisk(row) ?? 0) >= 8 : tone(row.status) === "blocked" || row.severity === "critical") current.critical += 1; map.set(key, current); });
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [filteredRows, mode, ncEnglish]);
  const deliveryRows=filteredRows.filter(row=>mode==='deliverables'||row.entity_type==='Livrable');
  const deliverySources=useDeliveryMetricSources(orgId,deliveryRows,tab==='charts'&&(mode==='quality'||mode==='deliverables'));
  const deliveryReport = useMemo(() => {
    const deliverables = filteredRows.filter((row) => mode === "deliverables" || row.entity_type === "Livrable");
    return deliveryMetricReport(deliverables,{asOf:new Date().toISOString().slice(0,10),sources:deliverySources.isError?[]:deliverySources.data?.sources??[]});
  }, [filteredRows, mode,deliverySources.data,deliverySources.isError]);
  const deliverableSeries=deliveryReport.series.map(period=>({...period,month:deliveryCopy?formatP6Month(`${period.key}-01`,{locale:deliveryLocale}):month(`${period.key}-01`)}));

  const openForm = (row?: AnyRow) => {
    if(isQuality(mode)&&!query.data?.canWrite)return;
    if(mode==='deliverables'&&context.recordId)closeDeliverable();
    if(mode==='nonconformities'&&ncRecordRequested)closeNc();
    if(mode==='deliverables'||mode==='quality'&&row?.entity_type==='Livrable'){setQualityDelivery({mode:row?.id?'edit':'create',row:row??(project?{project_id:project}:undefined)});return;}
    if(mode === "risks" || mode === "nonconformities" || mode==='quality'&&['Risque','Non-conformité'].includes(row?.entity_type)) { setQualityEditing({table:mode==='risks'||row?.entity_type==='Risque'?'project_risks':'project_nonconformities',row:row||{}}); return; }
    setEditing(row || {});
    setForm(row ? {
      project_id: row.project_id || "", code: row.code || row.audit_number || row.report_number || "", name: row.title || row.name || "", description: row.description || "", owner_name: row.responsible_name || row.owner_name || row.auditor_name || row.employee_name || "", employee_id: row.responsible_employee_id || row.owner_employee_id || row.employee_id || "", employee_number: row.employee_number || "", company_name: row.company_name || "ONEPILOT", agency_name: row.agency_name || "", client_name: row.client_name || "", billable_to_client: Boolean(row.billable_to_client), training_related: Boolean(row.training_related), payment_terms_days: String(row.payment_terms_days || 30), status: row.status || "open",
      date1: row.review_date || row.planned_date || row.detected_at || row.audit_date || row.period_start || row.expense_month || "", date2: row.replanned_date || row.due_date || row.period_end || "", date3: row.actual_delivery_date || "", date4: row.accepted_date || "", date5: row.first_time_right_date || "",
      probability: String(row.probability || 1), impact: String(row.impact || 1), amount1: String(row.revenue_impact_amount || row.baseline_budget || row.total_amount || 0), amount2: String(row.cost_impact_amount || row.planned_value || row.reimbursable_amount || 0), amount3: String(row.schedule_impact_days || row.earned_value || 0), amount4: String(row.actual_cost || 0), amount5: String(row.production_amount || 0), amount6: String(row.invoiced_amount || 0), amount7: String(row.collected_amount || 0), amount8: String(row.outstanding_amount || 0), amount9: String(row.reporting_reliability_percent || 0),
      strategy: row.response_strategy || "mitigate", severity: row.severity || "minor", quality_status: row.quality_status || "pending", first_time_right: row.first_time_right == null ? "" : String(row.first_time_right), audit_type: row.audit_type || "delivery", score: String(row.overall_score ?? ""), previous_score: String(row.previous_score ?? ""), decision: row.decision || row.effectiveness_status || "", comment: row.comments || row.comment || row.mitigation_plan || row.acceptance_criteria || row.corrective_action || "", action_title: row._actions?.[0]?.title || "", action_due_date: row._actions?.[0]?.due_date || "", action_priority: row._actions?.[0]?.priority || "medium", containment_action: row.containment_action || "", root_cause: row.root_cause || "", correction_action: row.correction_action || "", preventive_action: row.preventive_action || "", why1: row.five_whys?.[0] || "", why2: row.five_whys?.[1] || "", why3: row.five_whys?.[2] || "", why4: row.five_whys?.[3] || "", why5: row.five_whys?.[4] || "",
    } : { ...blankForm(), status: mode === "audits" ? "planned" : "open" });
  };

  const saveMutation = useMutation({
    mutationFn: async (auditValues?:AuditMetadataValues) => {
      if (!page.table || !editing) return;
      if (!(auditValues??form).project_id && mode !== "expenses") throw new Error("Sélectionnez un projet ou créez d’abord un dossier projet transverse.");
      if (mode === "expenses" && !form.employee_id && !form.owner_name.trim()) throw new Error("Sélectionnez ou renseignez la ressource concernée.");
      const year = new Date().getFullYear();
      let generatedCode = form.code;
      if (!generatedCode && page.prefix && ["risks", "deliverables", "nonconformities", "audits"].includes(mode)) {
        const codeResult = await (supabase.rpc("next_project_code" as never, { target_organization_id: query.data!.organization.id, target_year: year, code_prefix: page.prefix } as never) as unknown as DynamicValue);
        if (codeResult.error) throw new Error(codeResult.error.message);
        generatedCode = codeResult.data;
      }
      generatedCode ||= `${page.prefix || "REF"}-${year}-${String(rows.length + 1).padStart(4, "0")}`;
      let payload: AnyRow;
      if (mode === "risks") payload = { project_id: form.project_id, code: generatedCode, title: form.name, description: form.description, owner_employee_id: form.employee_id || null, owner_name: form.owner_name, status: form.status, probability: number(form.probability), impact: number(form.impact), revenue_impact_amount: number(form.amount1), cost_impact_amount: number(form.amount2), schedule_impact_days: number(form.amount3), response_strategy: form.strategy, mitigation_plan: form.comment, review_date: form.date1 || null };
      else if (mode === "deliverables") payload = { project_id: form.project_id, code: generatedCode, name: form.name, description: form.description, owner_employee_id: form.employee_id || null, owner_name: form.owner_name, status: form.status, quality_status: form.quality_status, planned_date: form.date1, replanned_date: form.date2 || null, actual_delivery_date: form.date3 || null, accepted_date: form.date4 || null, first_time_right_date: form.first_time_right === "true" ? (form.date5 || form.date4 || null) : null, first_time_right: form.first_time_right === "" ? null : form.first_time_right === "true", acceptance_decision: form.quality_status || null, acceptance_criteria: form.comment };
      else if (mode === "nonconformities") payload = { project_id: form.project_id, code: generatedCode, title: form.name, description: form.description, owner_employee_id: form.employee_id || null, owner_name: form.owner_name, status: form.status, severity: form.severity, detected_at: form.date1 || new Date().toISOString().slice(0, 10), due_date: form.date2 || null, closed_at: form.status === "completed" || form.status === "closed" ? (form.date3 || new Date().toISOString().slice(0, 10)) : null, effectiveness_status: form.decision || null, containment_action: form.containment_action || null, root_cause: form.root_cause || null, correction_action: form.correction_action || null, corrective_action: form.comment || null, preventive_action: form.preventive_action || null, analysis_method: "8D + 5 pourquoi", five_whys: [form.why1, form.why2, form.why3, form.why4, form.why5].filter(Boolean), eight_d: { d1_team: form.owner_name, d2_problem: form.description, d3_containment: form.containment_action, d4_root_causes: form.root_cause, d5_corrective_choice: form.correction_action, d6_implementation: form.comment, d7_prevention: form.preventive_action, d8_closure: form.decision } };
       else if (mode === "audits") {const values=auditValues??form;payload = { project_id: values.project_id, audit_number: generatedCode, audit_type: values.audit_type, audit_date: values.date1, responsible_employee_id: values.employee_id || null, auditor_name: values.owner_name, responsible_name: values.owner_name, status: values.status, ...(!editing.id ? {overall_score:null,previous_score:null,decision:null,checklist_status:"not_started"}:{}), comments: values.comment };}
       else if (mode === "expenses") payload = { employee_id: form.employee_id || null, employee_name: form.owner_name, employee_number: form.employee_number || null, report_number: generatedCode, expense_month: form.date1, company_name: form.company_name || null, agency_name: form.agency_name || null, project_id: form.project_id || null, client_name: form.client_name || null, training_related: form.training_related, billable_to_client: form.billable_to_client, status: form.status, total_amount: number(form.amount1), reimbursable_amount: number(form.amount2 || form.amount1), comments: form.comment || null };
       else payload = { project_id: form.project_id, period_start: form.date1, period_end: form.date2, baseline_budget: number(form.amount1), planned_value: number(form.amount2), earned_value: number(form.amount3), actual_cost: number(form.amount4), production_amount: number(form.amount5), invoiced_amount: number(form.amount6), collected_amount: number(form.amount7), outstanding_amount: number(form.amount8), reporting_reliability_percent: number(form.amount9), payment_terms_days: number(form.payment_terms_days || 30), comment: form.comment };
      payload.organization_id = query.data!.organization.id;
      const request = editing.id
        ? (supabase.from(page.table as never) as unknown as DynamicValue).update(payload).eq("id", editing.id)
        : isFinance(mode) && mode !== "expenses"
          ? (supabase.from(page.table as never) as unknown as DynamicValue).upsert(payload, { onConflict: "organization_id,project_id,period_start" })
          : (supabase.from(page.table as never) as unknown as DynamicValue).insert(payload);
      const result = await request;
      if (result.error) throw new Error(result.error.message);
      if (["risks", "nonconformities", "audits"].includes(mode) && form.action_title.trim()) {
        const codeColumn = mode === "audits" ? "audit_number" : "code";
        const sourceResult = await (supabase.from(page.table as never) as unknown as DynamicValue).select("id").eq("organization_id", query.data!.organization.id).eq(codeColumn, generatedCode).maybeSingle();
        if (sourceResult.error) throw new Error(sourceResult.error.message);
        if (sourceResult.data?.id) {
          const sourceType = mode === "risks" ? "risk" : mode === "nonconformities" ? "nonconformity" : "audit";
          const existingAction = await (supabase.from("project_actions" as never) as unknown as DynamicValue).select("id,status").eq("organization_id", query.data!.organization.id).eq("source_entity_type", sourceType).eq("source_entity_id", sourceResult.data.id).is("archived_at", null).order("created_at", { ascending: true }).limit(1).maybeSingle();
          if (existingAction.error) throw new Error(existingAction.error.message);
          const actionPayload = { organization_id: query.data!.organization.id, project_id: form.project_id, action_type: "corrective", title: form.action_title || `Traiter ${generatedCode} · ${form.name || (mode === "audits" ? "écart d’audit" : page.singular)}`, description: form.comment || form.action_title, status: existingAction.data?.status || "open", priority: form.action_priority || (mode === "risks" && number(form.probability) * number(form.impact) >= 8 || mode === "nonconformities" && form.severity === "critical" ? "high" : "medium"), owner_name: form.owner_name || "Non affecté", opened_at: new Date().toISOString().slice(0, 10), due_date: form.action_due_date || form.date2 || form.date1 || null, origin_type: sourceType, origin_id: sourceResult.data.id, origin_reference: generatedCode, source_entity_type: sourceType, source_entity_id: sourceResult.data.id, source_reference: generatedCode, root_cause: form.root_cause || null, recommendation: form.comment || form.action_title, expected_result: "Risque ou écart ramené à un niveau acceptable avec preuve d’efficacité." };
          if (!existingAction.data?.id) {
            const actionCode = await (supabase.rpc("next_project_code" as never, { target_organization_id: query.data!.organization.id, target_year: year, code_prefix: "ACT" } as never) as unknown as DynamicValue);
            if (actionCode.error) throw new Error(actionCode.error.message);
            const actionInsert = await (supabase.from("project_actions" as never) as unknown as DynamicValue).insert({ ...actionPayload, code: actionCode.data });
            if (actionInsert.error) throw new Error(actionInsert.error.message);
          }
        }
      }
    },
    onSuccess: async () => { setEditing(null); setForm(blankForm()); await queryClient.invalidateQueries({ queryKey: ["operational-module", orgId, mode] }); },
  });
  const archiveMutation = useMutation({ mutationFn: async (row: AnyRow) => {
    if (!page.table) throw Error('Aucun objet archivable dans ce contexte.');
    if(isQuality(mode)){
      if(!row.project_id||!isProjectMutationTable(page.table))throw Error('Archivage canonique non disponible pour cet objet.');
      await mutateProjectRecord({orgId,projectId:String(row.project_id),recordId:String(row.id),table:page.table,operation:'archive'});return;
    }
    const result = await (supabase.from(page.table as never) as unknown as DynamicValue).update({ archived_at: new Date().toISOString() }).eq("id", row.id); if (result.error) throw new Error(result.error.message);
  }, onSuccess: async () => queryClient.invalidateQueries({ queryKey: ["operational-module", orgId, mode] }) });

  if (query.isLoading) return isQuality(mode)?<P6Loading label={deliveryCopy?.loading}/>:<div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm font-bold text-slate-500">Chargement de {page.title.toLowerCase()}…</div>;
  if ((query.error || !query.data) && ncPage) return <P6EmptyState title={ncCopy.unavailable} action={<P6Button onClick={()=>void query.refetch()}>{ncCopy.retry}</P6Button>}/>;
  if (query.error || !query.data) return deliveryCopy?<P6EmptyState title={deliveryCopy.unavailable} description={deliveryCopy.readError} action={<P6Button onClick={()=>void query.refetch()}>{deliveryCopy.retry}</P6Button>}/>:isQuality(mode)?<P6EmptyState title="Données Qualité indisponibles" description={query.error instanceof Error?query.error.message:'Lecture non vérifiée.'}/>:<div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-bold text-rose-700">Impossible de charger la page : {query.error instanceof Error ? query.error.message : "erreur inconnue"}</div>;

  const mastered = filteredRows.filter((row) => operationalStatusIsMastered(row.status)).length;
  const critical = filteredRows.filter((row) => mode==='risks'||row.entity_type==='Risque'?riskCriticalityEntry(measuredRisk(row)).tone==='danger':tone(row.status) === "blocked" || row.severity === "critical").length;
  const unassigned = filteredRows.filter((row) => !row.owner_employee_id && !row.responsible_employee_id && !row.owner_name && !row.auditor_name && !isFinance(mode)).length;
  const overdue = filteredRows.filter((row) => { const due = row.review_date || row.planned_date || row.due_date; return due && new Date(`${due}T23:59:59`) < new Date() && !operationalStatusIsTerminal(row.status); }).length;
  const alerts = [
    { label: "Éléments critiques", count: critical, impact: "Risque élevé de dérive, non-conformité ou perte financière.", action: "Nommer un responsable et sécuriser un plan daté avec preuve de clôture.", accent: "rose" as const },
    { label: "Échéances dépassées", count: overdue, impact: "Retard susceptible d’affecter les engagements client et la trajectoire.", action: "Arbitrer le reste à faire, replanifier et informer les parties prenantes.", accent: "amber" as const },
    { label: "Responsables manquants", count: unassigned, impact: "Élément sans propriétaire ni redevabilité opérationnelle.", action: "Affecter le bon rôle et une date de prochaine revue.", accent: "sky" as const },
    { label: "Éléments maîtrisés", count: mastered, impact: "Clôtures et conformités disponibles comme preuves.", action: "Capitaliser les causes de succès et les standards réutilisables.", accent: "emerald" as const },
  ];

  const qualityViews=qualityWorkflowViews(mode).map(item=>{
   if(deliveryCopy)return {...item,label:deliveryCopy.views[item.key]};
   if(mode!=='nonconformities'&&mode!=='risks')return item;
   if(item.key==='actions')return {...item,label:mode==='risks'?riskActionsCopy.title:ncCopy.actions};
   const views:Partial<Record<Tab,string>>={summary:'Summary',pilotage:'Register',analyses:'Project analysis',charts:'Charts',alerts:'Alerts',matrix:'Risk matrix'};
   return english?{...item,label:views[item.key]??item.label}:item;
  });
  const qualityDetailTable=mode==='quality'&&selected?.entity_type==='Risque'?'project_risks':mode==='quality'&&selected?.entity_type==='Non-conformité'?'project_nonconformities':null;
  const closeRiskRecord=()=>updateContext(qualityRiskSelection(null));
  const openDetail=(row:AnyRow)=>{if(mode==='risks'){updateContext({view:'pilotage',...qualityRiskSelection(row.id)});}else if(mode==='deliverables'){setQualityDelivery(null);updateContext({view:'pilotage',...qualityDeliverableSelection(row)});}else if(mode==='nonconformities'){updateContext({view:'pilotage',...qualityNcSelection(row)});}else if(mode==='audits'||mode==='quality'&&row.entity_type==='Audit'){router.push(`/${encodeURIComponent(orgId)}/qualite/audit?auditId=${encodeURIComponent(String(row.id))}`);}else if(mode==='quality'&&row.entity_type==='Livrable'){setQualityDelivery({mode:'view',row});}else setSelected(row);};
  const riskLinks=mode==='risks'?qualityRiskRegisterActions(filteredRows,query.data.actions):[];
  const riskLinksByAction=new Map(riskLinks.map(link=>[link.id,link]));
  const scopedActions:AnyRow[]=mode==='risks'?riskLinks.map(link=>link.action):
   query.data.actions.filter((a:AnyRow)=>(!project||a.project_id===project)&&(mode!=='nonconformities'||qualityNcActionParent(a,filteredRows)!==null));
  const openScopedAction=(action:AnyRow)=>{
   if(mode==='risks'){
    const selection=riskLinksByAction.get(qualityRiskId(action.id)??'');
    if(selection)updateContext({view:'actions',...qualityRiskSelection(selection.risk.id),riskAction:selection.id});
    return;
   }
   if(mode!=='nonconformities'){setQualityAction(action);return;}
   const source=qualityNcActionParent(action,filteredRows);
   if(source)updateContext({view:'actions',...qualityNcSelection(source,action.id)});
  };
  const latestQualityAudit=filteredRows.filter(r=>mode==='audits'||r.entity_type==='Audit').slice().sort((a,b)=>String(b.audit_date).localeCompare(String(a.audit_date)))[0];
  const projectAnalysis=query.data.projects.map((p:AnyRow)=>{const items=filteredRows.filter(row=>row.project_id===p.id);return {id:String(p.id),project:`${p.code} · ${p.name}`,total:items.length,open:items.filter(row=>!operationalStatusIsTerminal(row.status)).length,critical:items.filter(row=>row.entity_type==='Risque'||mode==='risks'?riskCriticalityEntry(measuredRisk(row)).tone==='danger':row.severity==='critical').length};}).filter(p=>p.total>0);
  const qualitySummaryItems=[
    ...(['quality','risks'].includes(mode)?[{label:'Risques non évalués',value:filteredRows.filter(r=>(mode==='risks'||r.entity_type==='Risque')&&measuredRisk(r)===null).length}]:[]),
    ...(['quality','nonconformities'].includes(mode)?[{label:'NC ouvertes',value:filteredRows.filter(r=>(mode==='nonconformities'||r.entity_type==='Non-conformité')&&!operationalStatusIsTerminal(r.status)).length}]:[]),
    ...(deliveryCopy?[{label:deliveryCopy.scopeDeliveries,value:filteredRows.length},{label:deliveryCopy.recordedDelivery,value:filteredRows.filter(r=>Boolean(r.actual_delivery_date)).length},{label:deliveryCopy.clientAcceptances,value:filteredRows.filter(r=>r.acceptance_decision==='accepted'&&Boolean(r.accepted_date)).length},{label:deliveryCopy.clientRefusals,value:filteredRows.filter(r=>r.acceptance_decision==='rejected').length}]:[]),
    {label:deliveryCopy?.overdueActions??(mode==='risks'&&english?'Overdue actions in scope':'Actions du périmètre en retard'),value:(mode==='risks'||Boolean(deliveryCopy))&&!query.data.actionsAvailable?(deliveryCopy?.metricUnavailable??(english?'Unavailable':'Indisponible')):scopedActions.filter((a:AnyRow)=>qualityActionIsOpen(a)&&Boolean(qualityActionDueDate(a))&&qualityActionDueDate(a)!<new Date().toISOString().slice(0,10)).length},
    ...(['quality','audits'].includes(mode)?[{label:'Audits ouverts',value:query.data.advancedQuality?filteredRows.filter(r=>(mode==='audits'||r.entity_type==='Audit')&&r.status!=='completed'&&!['validated','closed'].includes(String(r.workflow_stage))).length:'Capacité avancée non incluse'}]:[]),
  ];
  const quality = isQuality(mode);
  const legacyEditor = <>
    {editing && !isFinance(mode) && mode !== "expenses" && mode !== "audits" && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/35 p-4" onMouseDown={(event) => { if (event.currentTarget === event.target) setEditing(null); }}><section className="max-h-[92vh] w-full max-w-5xl overflow-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"><header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-sky-50 via-white to-indigo-50 px-5 py-4"><div><h2 className="text-lg font-black text-slate-950">{editing.id ? `Modifier ${page.singular}` : `Nouveau ${page.singular}`}</h2><p className="mt-1 text-xs text-slate-500">Référence automatique, tenant sécurisé et synchronisation avec le portefeuille.</p></div><button type="button" onClick={() => setEditing(null)} className={hrCancelButtonClassName}>Annuler</button></header><div className="space-y-5 p-5"><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><Field label="Projet / dossier"><select value={form.project_id} onChange={(event) => setForm((current) => ({ ...current, project_id: event.target.value }))} className={`${hrSelectClassName} w-full`}><option value="">Sélectionner…</option>{query.data.projects.map((item: AnyRow) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></Field><Field label={mode === "deliverables" ? "Désignation du livrable" : mode === "risks" ? "Intitulé du risque" : "Intitulé de la non-conformité"}><input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Responsable interne"><select value={form.employee_id} onChange={(event) => { const employee = query.data.employees.find((item: AnyRow) => item.id === event.target.value); setForm((current) => ({ ...current, employee_id: event.target.value, owner_name: employee?.full_name || current.owner_name })); }} className={`${hrSelectClassName} w-full`}><option value="">Saisie manuelle / module RH non souscrit</option>{query.data.employees.map((employee: AnyRow) => <option key={employee.id} value={employee.id}>{employee.full_name || employee.employee_number}</option>)}</select></Field><Field label="Nom du responsable"><input value={form.owner_name} onChange={(event) => setForm((current) => ({ ...current, owner_name: event.target.value, employee_id: "" }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Statut"><select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))} className={`${hrSelectClassName} w-full`}><option value="planned">Planifié</option><option value="open">Ouvert</option><option value="in_progress">En cours</option><option value="pending">En attente</option><option value="blocked">Bloqué</option><option value="completed">Clos</option><option value="cancelled">Annulé</option>{mode === "deliverables" && <option value="delivered">Livré</option>}{mode === "deliverables" && <option value="accepted">Accepté</option>}</select></Field>
        {mode === "risks" && <><Field label="Probabilité (1 à 4)"><input type="number" min="1" max="4" value={form.probability} onChange={(event) => setForm((current) => ({ ...current, probability: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Impact (1 à 4)"><input type="number" min="1" max="4" value={form.impact} onChange={(event) => setForm((current) => ({ ...current, impact: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Impact chiffre d’affaires (€)"><input type="number" value={form.amount1} onChange={(event) => setForm((current) => ({ ...current, amount1: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Impact coût (€)"><input type="number" value={form.amount2} onChange={(event) => setForm((current) => ({ ...current, amount2: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Impact délai (jours)"><input type="number" value={form.amount3} onChange={(event) => setForm((current) => ({ ...current, amount3: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Stratégie"><select value={form.strategy} onChange={(event) => setForm((current) => ({ ...current, strategy: event.target.value }))} className={`${hrSelectClassName} w-full`}><option value="mitigate">Réduire</option><option value="avoid">Éviter</option><option value="transfer">Transférer</option><option value="accept">Accepter</option></select></Field><Field label="Prochaine revue"><input type="date" value={form.date1} onChange={(event) => setForm((current) => ({ ...current, date1: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Action de réduction liée"><input value={form.action_title} onChange={(event) => setForm((current) => ({ ...current, action_title: event.target.value }))} placeholder="Ex. Sécuriser la compétence critique" className={`${hrInputClassName} w-full`} /></Field><Field label="Priorité de l’action"><select value={form.action_priority} onChange={(event) => setForm((current) => ({ ...current, action_priority: event.target.value }))} className={`${hrSelectClassName} w-full`}><option value="low">Basse</option><option value="medium">Moyenne</option><option value="high">Haute</option></select></Field><Field label="Échéance de l’action"><input type="date" value={form.action_due_date} onChange={(event) => setForm((current) => ({ ...current, action_due_date: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field></>}
        {mode === "deliverables" && <><Field label="Date planifiée"><input type="date" value={form.date1} onChange={(event) => setForm((current) => ({ ...current, date1: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Date replanifiée"><input type="date" value={form.date2} onChange={(event) => setForm((current) => ({ ...current, date2: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Date réelle de livraison"><input type="date" value={form.date3} onChange={(event) => setForm((current) => ({ ...current, date3: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Date de validation client"><input type="date" value={form.date4} onChange={(event) => setForm((current) => ({ ...current, date4: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Décision d’acceptation"><select value={form.quality_status} onChange={(event) => setForm((current) => ({ ...current, quality_status: event.target.value }))} className={`${hrSelectClassName} w-full`}><option value="pending">À valider</option><option value="review">En revue</option><option value="accepted">Accepté</option><option value="accepted_with_reservations">Accepté avec réserves</option><option value="rejected">Refusé</option></select></Field><Field label="Bon du premier coup"><select value={form.first_time_right} onChange={(event) => setForm((current) => ({ ...current, first_time_right: event.target.value, date5: event.target.value === "true" ? (current.date5 || current.date4) : "" }))} className={`${hrSelectClassName} w-full`}><option value="">À évaluer</option><option value="true">Oui</option><option value="false">Non — reprise nécessaire</option></select></Field><Field label="Date du bon du premier coup"><input type="date" value={form.date5} disabled={form.first_time_right !== "true"} onChange={(event) => setForm((current) => ({ ...current, date5: event.target.value }))} className={`${hrInputClassName} w-full disabled:bg-slate-100 disabled:text-slate-400`} /></Field></>}
        {mode === "nonconformities" && <><Field label="Gravité"><select value={form.severity} onChange={(event) => setForm((current) => ({ ...current, severity: event.target.value }))} className={`${hrSelectClassName} w-full`}><option value="minor">Mineure</option><option value="major">Majeure</option><option value="critical">Critique</option></select></Field><Field label="Date de détection"><input type="date" value={form.date1} onChange={(event) => setForm((current) => ({ ...current, date1: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Échéance"><input type="date" value={form.date2} onChange={(event) => setForm((current) => ({ ...current, date2: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Efficacité"><select value={form.decision} onChange={(event) => setForm((current) => ({ ...current, decision: event.target.value }))} className={`${hrSelectClassName} w-full`}><option value="">À vérifier</option><option value="effective">Efficace</option><option value="partially_effective">Partiellement efficace</option><option value="ineffective">Inefficace</option></select></Field><Field label="D3 · Action de sécurisation immédiate"><textarea rows={2} value={form.containment_action} onChange={(event) => setForm((current) => ({ ...current, containment_action: event.target.value }))} placeholder="Contenir l’impact avant l’analyse causale." className={`${hrInputClassName} h-auto w-full py-2`} /></Field><Field label="D4 · Cause racine"><textarea rows={2} value={form.root_cause} onChange={(event) => setForm((current) => ({ ...current, root_cause: event.target.value }))} placeholder="Cause démontrée par les faits et les preuves." className={`${hrInputClassName} h-auto w-full py-2`} /></Field><Field label="D5 · Correction retenue"><textarea rows={2} value={form.correction_action} onChange={(event) => setForm((current) => ({ ...current, correction_action: event.target.value }))} placeholder="Correction choisie et justification." className={`${hrInputClassName} h-auto w-full py-2`} /></Field><Field label="D7 · Prévention de la récurrence"><textarea rows={2} value={form.preventive_action} onChange={(event) => setForm((current) => ({ ...current, preventive_action: event.target.value }))} placeholder="Standard, contrôle, formation ou processus à modifier." className={`${hrInputClassName} h-auto w-full py-2`} /></Field>{[["why1","Pourquoi 1"],["why2","Pourquoi 2"],["why3","Pourquoi 3"],["why4","Pourquoi 4"],["why5","Pourquoi 5"]].map(([key, label]) => <Field key={key} label={label}><input value={(form as AnyRow)[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} placeholder={key === "why1" ? "Pourquoi l’écart s’est-il produit ?" : "Pourquoi cette cause existe-t-elle ?"} className={`${hrInputClassName} w-full`} /></Field>)}</>}
        {mode === "nonconformities" && <><Field label="Date de clôture"><input type="date" value={form.date3} disabled={!['completed','closed'].includes(form.status)} onChange={(event) => setForm((current) => ({ ...current, date3: event.target.value }))} className={`${hrInputClassName} w-full disabled:bg-slate-100 disabled:text-slate-400`} /></Field><Field label="Action corrective liée"><input value={form.action_title} onChange={(event) => setForm((current) => ({ ...current, action_title: event.target.value }))} placeholder="Action synchronisée avec le module Actions" className={`${hrInputClassName} w-full`} /></Field><Field label="Échéance de l’action"><input type="date" value={form.action_due_date} onChange={(event) => setForm((current) => ({ ...current, action_due_date: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field></>}
        {isFinance(mode) && <><Field label="Début de période"><input type="date" value={form.date1} onChange={(event) => setForm((current) => ({ ...current, date1: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Fin de période"><input type="date" value={form.date2} onChange={(event) => setForm((current) => ({ ...current, date2: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field>{[["Budget de référence", "amount1"], ["Valeur planifiée (VP)", "amount2"], ["Valeur acquise (VA)", "amount3"], ["Coûts réels (CR)", "amount4"], ["Production", "amount5"], ["Facturé", "amount6"], ["Encaissé", "amount7"], ["Encours", "amount8"], ["Fiabilité du reporting (%)", "amount9"]].map(([label, key]) => <Field key={key} label={label}><input type="number" value={(form as AnyRow)[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field>)}</>}
      </div>{!isFinance(mode) && <Field label="Description"><textarea rows={3} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field>}<Field label={mode === "risks" ? "Plan de réduction" : mode === "deliverables" ? "Critères d’acceptation" : mode === "nonconformities" ? "Action corrective" : "Commentaires"}><textarea rows={3} value={form.comment} onChange={(event) => setForm((current) => ({ ...current, comment: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field>{saveMutation.error && <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-700">{saveMutation.error instanceof Error ? saveMutation.error.message : "Enregistrement impossible."}</p>}<div className="flex justify-end gap-3"><button type="button" onClick={() => setEditing(null)} className={hrCancelButtonClassName}>Annuler</button><button type="button" onClick={() => saveMutation.mutate(undefined)} disabled={saveMutation.isPending} className={hrSaveButtonClassName}>{saveMutation.isPending ? "Enregistrement…" : "Enregistrer"}</button></div></div></section></div>}
  </>;
  const qualityForm = (qualityDelivery || qualityEditing || riskRecordRequested || deliverableRequested || ncRecordRequested || (selected && qualityDetailTable) || qualityAction || editing) && <>
    {qualityDelivery&&<QualityDeliverableContext orgId={orgId} organizationId={query.data.organization.id} projects={query.data.projects.map(p=>({id:String(p.id),code:String(p.code),name:String(p.name)}))} row={qualityDelivery.row} initialMode={qualityDelivery.mode} canWrite={query.data.canWrite} onClose={()=>setQualityDelivery(null)} onSaved={()=>{setQualityDelivery(null);void query.refetch();}}/>}
    {!qualityDelivery&&selectedDeliverable&&<QualityDeliverableContext key={String(selectedDeliverable.id)} orgId={orgId} organizationId={query.data.organization.id} projects={[]} row={selectedDeliverable} initialMode="view" canWrite={query.data.canWrite} onClose={closeDeliverable} onSaved={()=>{closeDeliverable();void query.refetch();}}/>}
    {!qualityDelivery&&deliverableRequested&&!selectedDeliverable&&<P6EmptyState title={english?'Deliverable unavailable':'Livrable indisponible'} description={english?'The requested deliverable is unavailable in the visible Quality register for this project.':'Le livrable demandé est indisponible dans le registre Qualité visible pour ce projet.'} action={<P6Button onClick={closeDeliverable}>{english?'Back to the deliverables register':'Retour au registre des livrables'}</P6Button>}/>}
    {qualityEditing&&<CanonicalQualityContextForm orgId={orgId} table={qualityEditing.table} row={qualityEditing.row} projects={query.data.projects.map(project=>({id:String(project.id),code:String(project.code),name:String(project.name)}))} onClose={()=>setQualityEditing(null)} onSaved={()=>{setQualityEditing(null);void queryClient.invalidateQueries({queryKey:["operational-module",orgId,mode]});}}/>}
    {selected&&qualityDetailTable&&<CanonicalQualityContextForm initialMode="view" orgId={orgId} table={qualityDetailTable} row={selected} projects={query.data.projects.map(p=>({id:String(p.id),code:String(p.code),name:String(p.name)}))} onClose={()=>setSelected(null)} onSaved={()=>{setSelected(null);void query.refetch();}}/>}
    {selectedRisk&&<CanonicalQualityContextForm key={String(selectedRisk.id)} initialMode="view" orgId={orgId} table="project_risks" row={selectedRisk} projects={[]} selectedActionId={riskCursor.action} onSelectedActionIdChange={riskAction=>updateContext({riskAction})} onClose={closeRiskRecord} onSaved={()=>void query.refetch()}/>}
    {riskRecordRequested&&!selectedRisk&&<P6EmptyState title={english?'Risk unavailable':'Risque indisponible'} description={english?'The requested risk is outside the visible Quality register scope.':'Le risque demandé est indisponible dans le périmètre visible du registre Qualité.'} action={<P6Button onClick={closeRiskRecord}>{english?'Back to the risk register':'Retour au registre des risques'}</P6Button>}/>}
    {selectedNc&&ncSelection.state==='ready'&&<CanonicalQualityContextForm key={String(selectedNc.id)} initialMode="view" orgId={orgId} table="project_nonconformities" row={selectedNc} projects={[]} selectedActionId={ncSelection.ncAction} onSelectedActionIdChange={ncAction=>updateContext({ncAction})} onClose={closeNc} onSaved={()=>void query.refetch()}/>}
    {ncRecordRequested&&!selectedNc&&<P6CoverageNotice title={english?'Nonconformity unavailable':'Non-conformité indisponible'} tone="warning" action={<P6Button onClick={closeNc}>{english?'Back to the current list':'Retour à la liste courante'}</P6Button>}>{english?'The requested record is outside the visible nonconformity scope for this project.':'La fiche demandée ne figure pas dans le périmètre des non-conformités visibles de ce projet.'}</P6CoverageNotice>}
    {qualityAction&&<CanonicalQualityContextForm initialMode="view" orgId={orgId} table="project_actions" row={qualityAction} projects={query.data.projects.map(p=>({id:String(p.id),code:String(p.code),name:String(p.name)}))} onClose={()=>setQualityAction(null)} onSaved={()=>{setQualityAction(null);void query.refetch();}}/>}
    {legacyEditor}
  </>;
  const content = <>
    {archiveMutation.error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{deliveryCopy?.archiveError??`Archivage non confirmé : ${archiveMutation.error instanceof Error?archiveMutation.error.message:'action refusée sous les droits courants.'}`}</p>}
    {query.data.readWarnings.map(warning=><p key={warning} role="status" className="text-sm text-amber-800 dark:text-amber-200">{warning}</p>)}
    {!isQuality(mode)&&<div className="flex justify-center"><div className="inline-flex gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">{([{ key: "pilotage", label: "Pilotage", active: "bg-indigo-600 text-white" }, { key: "analyses", label: "Analyses", active: "bg-violet-600 text-white" }, { key: "alerts", label: "Alertes", active: "bg-emerald-600 text-white" }] as const).map((item) => <button key={item.key} type="button" onClick={() => setTab(item.key)} className={`h-10 rounded-xl px-5 text-sm font-bold ${tab === item.key ? item.active : "text-slate-500 hover:bg-slate-50"}`}>{item.label}</button>)}</div></div>}
    {isQuality(mode)&&tab==='summary'&&<><P6SectionCard title={mode==='quality'?'Synthèse Qualité du périmètre':page.title} right={<P6Button onClick={()=>setTab('pilotage')}>{deliveryCopy?.openRegister??'Ouvrir le registre'}</P6Button>}><P6PropertyGrid items={qualitySummaryItems}/><p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{deliveryCopy?.summaryNote??'Chaque contrôle reste distinct : une action terminée ne valide ni l’efficacité, ni l’exigence, ni l’acceptation client.'}</p></P6SectionCard>{mode==='quality'&&<div className="grid gap-4 lg:grid-cols-2"><P6SectionCard title="Exigences canoniques" right={<P6Button onClick={()=>setTab('requirements')}>Ouvrir les exigences</P6Button>}><p className="text-sm">Les mêmes exigences AVV et Projet, leur conformité, leurs preuves et leur traçabilité. Sélectionnez un projet existant ; aucune copie Qualité.</p></P6SectionCard><P6SectionCard title="Audit et Quality Target" right={<P6Button onClick={()=>router.push(`/${encodeURIComponent(orgId)}/qualite/audit`)}>Ouvrir les audits</P6Button>}><P6PropertyGrid columns={2} items={[{label:'Audit de référence',value:latestQualityAudit?String(latestQualityAudit.audit_number):'Aucun audit dans le périmètre'},{label:'Résultat',value:latestQualityAudit?auditDecisionLabel(latestQualityAudit.decision):'Non évalué'}]}/><p className="mt-2 text-xs">Un audit identifié et sa version, jamais une moyenne silencieuse de plusieurs projets.</p></P6SectionCard></div>}</>}
    {isQuality(mode)&&tab==='requirements'&&(project?<ProjectRequirementsPanel orgId={orgId} projectId={project}/>:<P6EmptyState title="Sélectionner le projet des exigences" description="Utilisez le filtre Projet du périmètre. Les exigences sont lues depuis le registre canonique, sans ressaisie ni copie." action={<P6SearchableSelect label="Projet des exigences" value={project} onChange={setProject} options={query.data.projects.map(p=>({value:String(p.id),label:`${p.code} · ${p.name}`}))}/>}/>)}
    {isQuality(mode)&&tab==='analyses'&&<P6DataTable label={deliveryCopy?.byProject??'Analyse du périmètre par projet'} rows={projectAnalysis} exportConfig={{fileName:'p6one-qualite-analyse-projets'}} columns={[{key:'project',label:deliveryCopy?.project??'Projet',value:r=>r.project},{key:'total',label:deliveryCopy?.scopeDeliveries??'Éléments',value:r=>r.total},{key:'open',label:deliveryCopy?.open??'Ouverts',value:r=>r.open},{key:'critical',label:deliveryCopy?.critical??'Critiques',value:r=>r.critical}]} actions={r=><P6Button onClick={()=>{setProject(r.id);setTab('pilotage');}}>{deliveryCopy?.openProject??'Ouvrir le registre du projet'}</P6Button>}/>}
    {mode==='nonconformities'&&tab==='actions'&&<P6DataTable<AnyRow&{id:string}> contextKey="quality-nc-actions" label={ncCopy.actions} rows={scopedActions.map((a):AnyRow&{id:string}=>({...a,id:String(a.id)}))} onSelect={openScopedAction}
      columns={[
       {key:'code',label:ncCopy.reference,value:a=>a.code??ncCopy.missing}, {key:'title',label:ncCopy.object,value:a=>a.title??ncCopy.missing},
       {key:'origin',label:ncCopy.origin,value:a=>qualityNcLabel('action_origin',a.source_entity_type??a.origin_type,english)},
       {key:'source',label:ncCopy.source,value:a=>qualityNcActionParent(a,filteredRows)?.code??ncCopy.missing},
       {key:'owner',label:ncCopy.owner,value:a=>a.owner_name??ncCopy.unassigned},
       {key:'status',label:ncCopy.status,value:a=>qualityNcLabel('action_status',a.status,english),render:a=><P6SemanticBadge semanticValue={a.status} tone={operationalStatusEntry(a.status,'project_actions').tone} label={qualityNcLabel('action_status',a.status,english)}/>},
       {key:'priority',label:ncCopy.priority,value:a=>qualityNcLabel('action_priority',a.priority,english)},
       {key:'due',label:ncCopy.due,value:a=>a.replanned_due_date??a.due_date,displayValue:a=>formatP6Date(a.replanned_due_date??a.due_date,{locale:english?'en':'fr',fallback:ncCopy.missing}),filter:{kind:'date'}},
      ]} actions={a=><P6Button onClick={()=>openScopedAction(a)}>{ncCopy.openAction}</P6Button>}/>}
    {mode==='risks'&&tab==='actions'&&!query.data.actionsAvailable&&<P6CoverageNotice tone="warning" title={riskActionsCopy.unavailable} action={<P6Button onClick={()=>void query.refetch()}>{english?'Retry':'Réessayer'}</P6Button>}>{english?'The actions could not be read. The risk register remains available.':'La lecture des actions a échoué. Le registre des risques reste accessible.'}</P6CoverageNotice>}
    {mode==='risks'&&tab==='actions'&&query.data.actionsAvailable&&<P6DataTable<AnyRow&{id:string}> contextKey="quality-risk-actions" label={riskActionsCopy.title}
      emptyTitle={riskActionsCopy.empty} rows={scopedActions.map(a=>({...a,id:String(a.id)}))} onSelect={openScopedAction}
      exportConfig={{fileName:'p6one-qualite-actions-risques'}}
      toolbarActions={query.data.canWrite?<P6Button onClick={()=>setQualityEditing({table:'project_actions',row:project?{project_id:project}:{}})}>{riskActionsCopy.create}</P6Button>:undefined}
      columns={[
       {key:'code',label:ncCopy.reference,value:a=>a.code??ncCopy.missing},
       {key:'title',label:ncCopy.object,value:a=>a.title??ncCopy.missing},
       {key:'origin',label:ncCopy.origin,value:()=>qualityNcLabel('action_origin','risk',english)},
       {key:'source',label:ncCopy.source,value:a=>riskLinksByAction.get(qualityRiskId(a.id)??'')?.risk.code??ncCopy.missing},
       {key:'owner',label:ncCopy.owner,value:a=>a.owner_name??ncCopy.unassigned},
       {key:'status',label:ncCopy.status,value:a=>qualityNcLabel('action_status',a.status,english),render:a=><P6SemanticBadge semanticValue={a.status} tone={operationalStatusEntry(a.status,'project_actions').tone} label={qualityNcLabel('action_status',a.status,english)}/>},
       {key:'priority',label:ncCopy.priority,value:a=>qualityNcLabel('action_priority',a.priority,english),render:a=><P6SemanticBadge semanticValue={a.priority} tone={operationalStatusEntry(a.priority,'project_actions').tone} label={qualityNcLabel('action_priority',a.priority,english)}/>},
       {key:'due',label:ncCopy.due,value:a=>a.replanned_due_date??a.due_date,displayValue:a=>formatP6Date(a.replanned_due_date??a.due_date,{locale:english?'en':'fr',fallback:ncCopy.missing}),filter:{kind:'date'}},
      ]} actions={a=><P6Button onClick={()=>openScopedAction(a)}>{ncCopy.openAction}</P6Button>}/>}
    {isQuality(mode)&&mode!=='nonconformities'&&mode!=='risks'&&tab==='actions'&&<P6DataTable<AnyRow&{id:string}> label="Plan d’actions canonique lié" rows={scopedActions.map((a:AnyRow)=>({...a,id:String(a.id)}))} exportConfig={{fileName:'p6one-qualite-actions-liees'}} toolbarActions={query.data.canWrite?<P6Button onClick={()=>setQualityEditing({table:'project_actions',row:project?{project_id:project}:{}})}>Créer une action</P6Button>:undefined} columns={[{key:'code',label:'Action',value:a=>String(a.code)},{key:'title',label:'Objet',value:a=>String(a.title)},{key:'origin',label:'Origine',value:a=>qualityReferenceLabel('action_origin',a.source_entity_type??a.origin_type)},{key:'source',label:'Objet source',value:a=>String(a.source_reference??a.origin_reference??'Non renseigné')},{key:'owner',label:'Responsable',value:a=>String(a.owner_name??'Non affecté')},{key:'status',label:'Statut',value:a=>qualityReferenceLabel('action_status',a.status),render:a=><P6GovernedBadge reference="action_status" value={a.status}/>},{key:'priority',label:'Priorité',value:a=>qualityReferenceLabel('action_priority',a.priority),render:a=><P6GovernedBadge reference="action_priority" value={a.priority}/>},{key:'due',label:'Échéance',value:a=>date(a.replanned_due_date??a.due_date)}]} actions={a=><P6Button onClick={()=>openScopedAction(a)}>Voir</P6Button>}/>}
{tab === "pilotage" && isQuality(mode) && <QualityRegistry searchControl={{value:search,onChange:setSearch}} title={page.title} copy={deliveryCopy??(ncPage?{...ncCopy,name:ncCopy.object}:undefined)} rows={filteredRows as (AnyRow&{id:string})[]} columns={columns} projectLabel={row=>deliveryCopy&&!row.project_code?deliveryCopy.noProject:projectLabel(row)} onView={openDetail} badge={row=>columns.find(c=>c.key==='status')?.value(row)} actions={row=>deliveryCopy||ncPage?<P6ActionMenu label={String(row.title||row.name||deliveryCopy?.name||ncCopy.object)} onView={()=>openDetail(row)} onEdit={query.data.canWrite?()=>openForm(row):undefined} onArchive={query.data.canWrite?()=>archiveMutation.mutate(row):undefined}/>:<HrActionMenu labels={{view:`Voir ${page.singular}`,edit:`Modifier ${page.singular}`,archive:`Archiver ${page.singular}`,restore:`Réactiver ${page.singular}`}} onView={()=>openDetail(row)} onEdit={page.table&&query.data.canWrite?()=>openForm(row):undefined} onArchive={page.table&&query.data.canWrite?()=>archiveMutation.mutate(row):undefined}/>}/>}
    {tab === "pilotage" && !isQuality(mode) && <section ref={tableRef} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm fullscreen:overflow-auto"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-sky-50 via-white to-indigo-50 px-5 py-4"><div className="flex items-center gap-3"><span className="rounded-xl bg-indigo-100 p-2.5 text-indigo-700"><BarChart3 className="h-4 w-4" /></span><div><h2 className="text-sm font-black text-slate-950">Pilotage — {page.title}</h2><p className="mt-1 text-xs text-slate-500">Lecture opérationnelle et managériale issue des registres communs.</p></div></div><div className="flex items-center gap-2"><ProjectVisualActions targetRef={tableRef} fileName={`onepilot_${mode}`} label={page.title} /><button type="button" onClick={() => setView("cards")} className={`rounded-xl px-3 py-2 text-xs font-bold ${view === "cards" ? "bg-indigo-600 text-white" : "border border-slate-200 text-slate-600"}`}>Cartes</button><button type="button" onClick={() => setView("table")} className={`rounded-xl px-3 py-2 text-xs font-bold ${view === "table" ? "bg-indigo-600 text-white" : "border border-slate-200 text-slate-600"}`}>Tableau</button></div></div>
      {view === "cards" ? <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">{filteredRows.map((row) => <article key={`${row.entity_type || mode}-${row.id}`} role="button" tabIndex={0} onClick={() => setSelected(row)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") setSelected(row); }} className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-400"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-wide text-indigo-600">{row.code || row.audit_number || row.entity_type || month(row.period_start)}</p><h3 className="mt-1 line-clamp-2 text-sm font-bold text-slate-950">{row.title || row.name || row.display_name || projectLabel(row)}</h3></div><span onClick={(event) => event.stopPropagation()}><HrActionMenu labels={{ view: `Voir ${page.singular}`, edit: `Modifier ${page.singular}`, archive: `Archiver ${page.singular}`, restore: `Réactiver ${page.singular}` }} onView={() => setSelected(row)} onEdit={page.table ? () => openForm(row) : undefined} onArchive={page.table ? () => archiveMutation.mutate(row) : undefined} /></span></div><p className="mt-3 text-xs font-semibold text-slate-500">{projectLabel(row)}</p><div className="mt-3 flex items-center justify-between"><HrStatusBadge status={tone(row.status)} label={isFinance(mode) ? month(row.period_start) : frenchStatus(row.status)} /><span className="text-xs font-bold text-slate-500">{row.responsible_name || row.owner_name || row.auditor_name || (isFinance(mode) ? euro(row.production_amount) : "Non affecté")}</span></div></article>)}{!filteredRows.length && <p className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm font-bold text-slate-500">Aucune donnée dans ce périmètre.</p>}</div> : <div data-visual-scroll className="max-h-[460px] overflow-auto"><table className={`${hrTableClassName} min-w-[1700px]`}><thead className={hrTableHeaderClassName}><tr>{columns.map((column, index) => <th key={column.key} className={`${column.width || "min-w-36"} ${index === 0 ? "sticky left-0 z-30 bg-sky-50" : ""} text-left`}><HrColumnFilterMenu label={column.label} values={rows.map((row) => valueFor(row, column))} selected={columnFilters[column.key] || []} onChange={(values) => setColumnFilters((current) => ({ ...current, [column.key]: values }))} /></th>)}<th className="sticky right-0 z-30 min-w-32 bg-sky-50 text-right">Actions</th></tr></thead><tbody>{filteredRows.map((row) => <tr key={`${row.entity_type || mode}-${row.id}`}>{columns.map((column, index) => <td key={column.key} className={`${index === 0 ? "sticky left-0 z-10 bg-white font-bold text-indigo-700" : "font-normal"}`}>{column.value(row)}</td>)}<td className="sticky right-0 bg-white text-right"><HrActionMenu labels={{ view: `Voir ${page.singular}`, edit: `Modifier ${page.singular}`, archive: `Archiver ${page.singular}`, restore: `Réactiver ${page.singular}` }} onView={() => setSelected(row)} onEdit={page.table ? () => openForm(row) : undefined} onArchive={page.table ? () => archiveMutation.mutate(row) : undefined} /></td></tr>)}</tbody></table></div>}
    </section>}
    {(tab === "matrix" || mode === "quality" && tab === "charts") && (mode === "quality" || mode === "risks") && <RiskMatrixCard risks={filteredRows.filter((row) => mode === "risks" || row.entity_type === "Risque")} />}
    {tab === "charts" && (mode === "quality" || mode === "risks") && <RiskDistributionCharts risks={filteredRows.filter((row) => mode === "risks" || row.entity_type === "Risque")} />}
    {tab === "charts" && (mode === "quality" || mode === "deliverables") && <div className="space-y-5"><DeliveryMetricReferences references={deliveryReport.references} rows={deliveryRows} pending={deliverySources.isFetching} error={deliverySources.isError}/>{deliverySources.isFetching&&!deliverySources.data?<P6Loading label={deliveryCopy?.chartLoading??'Chargement des sources de mesure des livrables…'} rows={2}/>:<DeliverableCharts data={deliverableSeries} copy={deliveryCopy} locale={deliveryCopy?deliveryLocale:'fr'} />}</div>}
    {tab === "charts" && (mode === "quality" || mode === "nonconformities") && <NonConformityCharts english={english} rows={filteredRows.filter((row) => mode === "nonconformities" || row.entity_type === "Non-conformité")} />}
    {tab === "charts" && (mode === "quality" || mode === "audits") && <AuditComplianceBoard organizationId={query.data.organization.id} projectId={project||undefined} />}
    {(tab === "analyses" && !isQuality(mode) || tab === "charts" && isQuality(mode)) && <div className="space-y-5">{isFinance(mode) ? <P6ChartGrid><HrChartCard title="Courbe en S — VP, VA et CR" description="VP : valeur planifiée · VA : valeur acquise · CR : coûts réels." exportConfig={{ type: "line", data: financialSeries, nameKey: "month", series: [{ key: "pv", label: "Valeur planifiée", color: "#818cf8" }, { key: "ev", label: "Valeur acquise", color: "#34d399" }, { key: "ac", label: "Coûts réels", color: "#fb7185" }] }}><ResponsiveContainer width="100%" height="100%"><LineChart data={financialSeries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" interval={0} /><YAxis /><Tooltip formatter={(value) => euro(value)} /><Legend /><Line dataKey="pv" name="Valeur planifiée" stroke="#818cf8" strokeWidth={3} /><Line dataKey="ev" name="Valeur acquise" stroke="#34d399" strokeWidth={3} /><Line dataKey="ac" name="Coûts réels" stroke="#fb7185" strokeWidth={3} /></LineChart></ResponsiveContainer></HrChartCard><HrChartCard title="Coûts, production et marge" description="Lecture mensuelle de la production, des coûts et de la marge réelle." exportConfig={{ type: "bar", data: financialSeries, nameKey: "month", series: [{ key: "production", label: "Production", color: "#38bdf8" }, { key: "ac", label: "Coûts", color: "#fb7185" }, { key: "margin", label: "Marge (%)", color: "#34d399" }] }}><ResponsiveContainer width="100%" height="100%"><BarChart data={financialSeries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" interval={0} /><YAxis /><Tooltip /><Legend /><Bar dataKey="production" name="Production" fill="#38bdf8" radius={[5, 5, 0, 0]} /><Bar dataKey="ac" name="Coûts" fill="#fb7185" radius={[5, 5, 0, 0]} /><Bar dataKey="margin" name="Marge (%)" fill="#34d399" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></HrChartCard></P6ChartGrid> : <P6ChartGrid><HrChartCard title={ncPage?ncCopy.charts.trend:"Évolution du volume et des criticités"} description={ncPage?ncCopy.charts.trendDetail:"Tendance mensuelle des éléments suivis et des points critiques."} exportConfig={{ type: "bar", data: monthlySeries, nameKey: "month", series: [{ key: "total", label: "Volume", color: "#818cf8" }, { key: "critical", label: ncEnglish?"Critical":"Critiques", color: "#fb7185" }] }}><ResponsiveContainer width="100%" height="100%"><BarChart data={monthlySeries}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" interval={0} /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="total" name="Volume" fill="#818cf8" radius={[5, 5, 0, 0]} /><Bar dataKey="critical" name={ncEnglish?"Critical":"Critiques"} fill="#fb7185" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></HrChartCard><HrSectionCard icon={ShieldAlert} title={ncEnglish?"Decision summary":"Synthèse décisionnelle"} description={ncEnglish?"Consolidated view of the filtered scope.":"Lecture consolidée du périmètre filtré."}><div className="grid gap-3 sm:grid-cols-2"><div className="rounded-2xl bg-indigo-50 p-4"><p className="text-xs font-bold text-indigo-700">{ncEnglish?"Tracked records":"Volume suivi"}</p><p className="mt-2 text-2xl font-black text-indigo-950">{filteredRows.length}</p></div><div className="rounded-2xl bg-rose-50 p-4"><p className="text-xs font-bold text-rose-700">{ncEnglish?"Critical":"Critiques"}</p><p className="mt-2 text-2xl font-black text-rose-950">{critical}</p></div><div className="rounded-2xl bg-amber-50 p-4"><p className="text-xs font-bold text-amber-700">{ncEnglish?"Overdue":"Échéances dépassées"}</p><p className="mt-2 text-2xl font-black text-amber-950">{overdue}</p></div><div className="rounded-2xl bg-emerald-50 p-4"><p className="text-xs font-bold text-emerald-700">{ncEnglish?"Closed / treated":"Maîtrisés"}</p><p className="mt-2 text-2xl font-black text-emerald-950">{mastered}</p></div></div></HrSectionCard></P6ChartGrid>}</div>}
    {tab === "alerts" && (deliveryCopy
      ?<P6SectionCard title={deliveryCopy.alertTitle} description={deliveryCopy.alertDescription}>
        {critical||overdue||unassigned?<div className="grid gap-3 lg:grid-cols-2">
         {([
          {count:critical,title:deliveryCopy.critical,tone:'critical',key:'critical'},
          {count:overdue,title:deliveryCopy.overdue,tone:'warning',key:'overdue'},
          {count:unassigned,title:deliveryCopy.unowned,tone:'info',key:'unowned'},
         ] as const).filter(item=>item.count>0).map(item=><P6BusinessAlert key={item.key} tone={item.tone} title={item.title}
          observed={formatP6Number(item.count,{locale:deliveryLocale})} source={deliveryCopy.alertSource}
          recommendation={deliveryCopy.alertRecommendations[item.key]} action={<P6Button onClick={()=>setTab('pilotage')}>{deliveryCopy.openRegister}</P6Button>}/>)}
        </div>:<P6EmptyState title={deliveryCopy.noAlerts}/>}
       </P6SectionCard>
      :<ProjectAlertsPanel title={`Alertes — ${page.title}`} description="Synthèse, détection, recommandation et condition de clôture sur le périmètre courant." items={alerts} />)}
    {selected && mode !== "audits" && !qualityDetailTable && <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/35 p-4" onMouseDown={(event) => { if (event.currentTarget === event.target) setSelected(null); }}><section className="max-h-[90vh] w-full max-w-5xl overflow-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"><header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-sky-50 via-white to-indigo-50 p-5"><div><p className="text-[10px] font-black uppercase tracking-wide text-indigo-600">{selected.code || selected.entity_type || month(selected.period_start)}</p><h2 className="mt-1 text-lg font-black text-slate-950">{selected.title || selected.name || selected.display_name || projectLabel(selected)}</h2></div><button type="button" onClick={() => setSelected(null)} className={hrCancelButtonClassName}>Fermer</button></header><div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-3">{columns.map((column) => <div key={column.key} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-[10px] font-black uppercase tracking-wide text-slate-500">{column.label}</p><div className="mt-1 text-sm font-semibold text-slate-900">{column.value(selected)}</div></div>)}</div>{selected._actions?.length > 0 && <div className="border-t border-slate-200 p-5"><h3 className="text-sm font-black text-slate-950">Actions synchronisées</h3><p className="mt-1 text-xs text-slate-500">Ces actions sont pilotées dans le module Actions et leur avancement est repris ici automatiquement.</p><div className="mt-3 space-y-2">{selected._actions.map((action: AnyRow) => <div key={action.id} className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 md:grid-cols-[130px_minmax(220px,1fr)_150px_150px]"><span className="text-xs font-black text-indigo-700">{action.code}</span><span className="text-xs font-semibold text-slate-800">{action.title}</span><HrStatusBadge status={tone(action.status)} label={frenchStatus(action.status)} /><span className="text-xs font-semibold text-slate-500">Échéance {date(action.due_date)}</span></div>)}</div></div>}</section></div>}
    {editing && mode === "audits" && <P6Drawer title={editing.id?"Modifier l’audit":"Créer un audit"} subtitle="Métadonnées · résultats gouvernés par la checklist" onClose={()=>setEditing(null)}><AuditMetadataForm key={editing.id??"new"} initial={form} editing={Boolean(editing.id)} checklistStarted={Boolean(editing.id&&editing.checklist_status&&editing.checklist_status!=="not_started")} projects={query.data.projects.map((item:AnyRow)=>({id:item.id,label:`${item.code} · ${item.name}`}))} employees={query.data.employees.map((item:AnyRow)=>({id:item.id,label:item.full_name||item.employee_number}))} onCancel={()=>setEditing(null)} onSave={async value=>{await saveMutation.mutateAsync(value);}}/></P6Drawer>}
    {editing && mode === "expenses" && <div className="fixed inset-0 z-[125] flex items-center justify-center bg-slate-950/35 p-4" onMouseDown={(event) => { if (event.currentTarget === event.target) setEditing(null); }}><section className="max-h-[94vh] w-full max-w-6xl overflow-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"><header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-sky-50 via-white to-indigo-50 px-5 py-4"><div><p className="text-[10px] font-black uppercase tracking-wide text-indigo-600">{form.code || "Référence automatique NDF-AAAA-0001"}</p><h2 className="mt-1 text-lg font-black text-slate-950">{editing.id ? "Modifier la note de frais" : "Nouvelle note de frais"}</h2><p className="mt-1 text-xs text-slate-500">Saisie mensuelle, rattachement analytique, refacturation client et double validation.</p></div><button type="button" onClick={() => setEditing(null)} className={hrCancelButtonClassName}>Fermer</button></header><div className="space-y-5 p-5"><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><Field label="Ressource"><select value={form.employee_id} onChange={(event) => { const employee = query.data.employees.find((item: AnyRow) => item.id === event.target.value); setForm((current) => ({ ...current, employee_id: event.target.value, owner_name: employee?.full_name || current.owner_name, employee_number: employee?.employee_number || current.employee_number })); }} className={`${hrSelectClassName} w-full`}><option value="">Ressource manuelle / RH non souscrit</option>{query.data.employees.map((employee: AnyRow) => <option key={employee.id} value={employee.id}>{employee.full_name || employee.employee_number}</option>)}</select></Field><Field label="Nom de la ressource"><input value={form.owner_name} onChange={(event) => setForm((current) => ({ ...current, owner_name: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Matricule"><input value={form.employee_number} onChange={(event) => setForm((current) => ({ ...current, employee_number: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Mois de dépenses"><input type="month" value={form.date1 ? form.date1.slice(0, 7) : ""} onChange={(event) => setForm((current) => ({ ...current, date1: `${event.target.value}-01` }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Société"><input value={form.company_name} onChange={(event) => setForm((current) => ({ ...current, company_name: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Agence"><input value={form.agency_name} onChange={(event) => setForm((current) => ({ ...current, agency_name: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Projet / dossier"><select value={form.project_id} onChange={(event) => { const selectedProject = query.data.projects.find((item: AnyRow) => item.id === event.target.value); setForm((current) => ({ ...current, project_id: event.target.value, client_name: selectedProject?.client_name || selectedProject?.client || current.client_name })); }} className={`${hrSelectClassName} w-full`}><option value="">Frais non rattaché à un projet</option>{query.data.projects.map((projectItem: AnyRow) => <option key={projectItem.id} value={projectItem.id}>{projectItem.code} · {projectItem.name}</option>)}</select></Field><Field label="Client"><input value={form.client_name} onChange={(event) => setForm((current) => ({ ...current, client_name: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Statut"><select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))} className={`${hrSelectClassName} w-full`}><option value="draft">Brouillon</option><option value="submitted">Envoyé</option><option value="manager_approved">Validé manager</option><option value="finance_approved">Validé Finance</option><option value="rejected">Refusé</option><option value="paid">Remboursé</option></select></Field><Field label="Montant total (€)"><input type="number" step="0.01" min="0" value={form.amount1} onChange={(event) => setForm((current) => ({ ...current, amount1: event.target.value, amount2: current.amount2 === "0" ? event.target.value : current.amount2 }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Montant remboursable (€)"><input type="number" step="0.01" min="0" value={form.amount2} onChange={(event) => setForm((current) => ({ ...current, amount2: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field></div><div className="flex flex-wrap gap-3"><label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-600"><input type="checkbox" checked={form.billable_to_client} onChange={(event) => setForm((current) => ({ ...current, billable_to_client: event.target.checked }))} />Refacturable au client</label><label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-600"><input type="checkbox" checked={form.training_related} onChange={(event) => setForm((current) => ({ ...current, training_related: event.target.checked }))} />Lié à une formation</label></div><Field label="Commentaires et pièces justificatives"><textarea rows={4} value={form.comment} onChange={(event) => setForm((current) => ({ ...current, comment: event.target.value }))} placeholder="Préciser l’objet, le déplacement, la référence des justificatifs et toute anomalie." className={`${hrInputClassName} h-auto w-full py-2`} /></Field><div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-4 text-xs leading-5 text-sky-900">Les lignes détaillées (date, nature, ville, fournisseur, devise, TVA, kilométrage et justificatif) sont conservées dans le registre de dépenses. Le total de l’en-tête est recalculable depuis ces lignes avant validation Finance.</div>{saveMutation.error && <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-700">{saveMutation.error instanceof Error ? saveMutation.error.message : "Enregistrement impossible."}</p>}<div className="flex justify-end gap-3"><button type="button" onClick={() => setEditing(null)} className={hrCancelButtonClassName}>Annuler</button><button type="button" onClick={() => saveMutation.mutate(undefined)} disabled={saveMutation.isPending} className={hrSaveButtonClassName}>{saveMutation.isPending ? "Enregistrement…" : "Enregistrer"}</button></div></div></section></div>}
    {editing && isFinance(mode) && <div className="fixed inset-0 z-[125] flex items-center justify-center bg-slate-950/35 p-4" onMouseDown={(event) => { if (event.currentTarget === event.target) setEditing(null); }}><section className="max-h-[94vh] w-full max-w-6xl overflow-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"><header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-sky-50 via-white to-indigo-50 px-5 py-4"><div><h2 className="text-lg font-black text-slate-950">{editing.id ? "Modifier la période financière" : "Nouvelle période financière"}</h2><p className="mt-1 text-xs text-slate-500">Les valeurs de référence et EVM proviennent de l’AVV, du planning et de l’avancement ; la production, le coût, la facturation et l’encaissement décrivent la période.</p></div><button type="button" onClick={() => setEditing(null)} className={hrCancelButtonClassName}>Fermer</button></header><div className="space-y-5 p-5"><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><Field label="Projet"><select value={form.project_id} onChange={(event) => { const selectedProject = query.data.projects.find((item: AnyRow) => item.id === event.target.value); const budget = selectedProject?.ordered_budget || selectedProject?.baseline_budget || selectedProject?.budget_amount || 0; setForm((current) => ({ ...current, project_id: event.target.value, amount1: current.amount1 === "0" ? String(budget) : current.amount1 })); }} className={`${hrSelectClassName} w-full`}><option value="">Sélectionner…</option>{query.data.projects.map((projectItem: AnyRow) => <option key={projectItem.id} value={projectItem.id}>{projectItem.code} · {projectItem.name}</option>)}</select></Field><Field label="Mois de production"><input type="month" value={form.date1 ? form.date1.slice(0, 7) : ""} onChange={(event) => { const [yearValue, monthValue] = event.target.value.split("-").map(Number); const endDate = new Date(Date.UTC(yearValue, monthValue, 0)).toISOString().slice(0, 10); setForm((current) => ({ ...current, date1: `${event.target.value}-01`, date2: endDate })); }} className={`${hrInputClassName} w-full`} /></Field><Field label="Délai de paiement client"><select value={form.payment_terms_days} onChange={(event) => setForm((current) => ({ ...current, payment_terms_days: event.target.value }))} className={`${hrSelectClassName} w-full`}><option value="0">Comptant</option><option value="30">30 jours</option><option value="45">45 jours</option><option value="60">60 jours</option><option value="90">90 jours</option></select></Field><Field label="Budget de référence (€)"><input type="number" value={form.amount1} onChange={(event) => setForm((current) => ({ ...current, amount1: event.target.value }))} className={`${hrInputClassName} w-full`} /><span className="mt-1 block text-[10px] text-slate-500">Repris de l’AVV ; saisie autorisée uniquement comme repli autonome.</span></Field><Field label="Production de la période (€)"><input type="number" value={form.amount5} onChange={(event) => setForm((current) => ({ ...current, amount5: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Coût de la période (€)"><input type="number" value={form.amount4} onChange={(event) => setForm((current) => ({ ...current, amount4: event.target.value }))} className={`${hrInputClassName} w-full`} /><span className="mt-1 block text-[10px] text-slate-500">Heures × coût chargé + achats + logiciels + déplacements + notes de frais.</span></Field><Field label="Facturé sur la période (€)"><input type="number" value={form.amount6} onChange={(event) => setForm((current) => ({ ...current, amount6: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Encaissé sur la période (€)"><input type="number" value={form.amount7} onChange={(event) => setForm((current) => ({ ...current, amount7: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field><Field label="Fiabilité du reporting (%)"><input type="number" min="0" max="100" value={form.amount9} onChange={(event) => setForm((current) => ({ ...current, amount9: event.target.value }))} className={`${hrInputClassName} w-full`} /></Field></div><HrSectionCard icon={Euro} title="Calculs automatiques de la période" description="Ces montants sont recalculés à chaque enregistrement et servent aux analyses portefeuille, projet et Finance."><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><div className="rounded-xl bg-emerald-50 p-4"><p className="text-[10px] font-black uppercase text-emerald-700">Marge</p><p className="mt-2 text-xl font-black text-emerald-950">{euro(number(form.amount5) - number(form.amount4))}</p><p className="mt-1 text-xs text-emerald-700">{percent(number(form.amount5) ? (number(form.amount5) - number(form.amount4)) / number(form.amount5) * 100 : 0)}</p></div><div className="rounded-xl bg-amber-50 p-4"><p className="text-[10px] font-black uppercase text-amber-700">PCA</p><p className="mt-2 text-xl font-black text-amber-950">{euro(Math.max(0, number(form.amount6) - number(form.amount5)))}</p><p className="mt-1 text-xs text-amber-700">Facturé avant production</p></div><div className="rounded-xl bg-sky-50 p-4"><p className="text-[10px] font-black uppercase text-sky-700">FAE</p><p className="mt-2 text-xl font-black text-sky-950">{euro(Math.max(0, number(form.amount5) - number(form.amount6)))}</p><p className="mt-1 text-xs text-sky-700">Produit réalisé non facturé</p></div><div className="rounded-xl bg-rose-50 p-4"><p className="text-[10px] font-black uppercase text-rose-700">Encours client</p><p className="mt-2 text-xl font-black text-rose-950">{euro(Math.max(0, number(form.amount6) - number(form.amount7)))}</p><p className="mt-1 text-xs text-rose-700">Facturé non encaissé</p></div></div></HrSectionCard><div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3"><p className="text-[10px] font-black uppercase text-indigo-700">Valeur planifiée (VP)</p><p className="mt-1 text-lg font-black text-indigo-950">{euro(form.amount2)}</p></div><div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3"><p className="text-[10px] font-black uppercase text-emerald-700">Valeur acquise (VA)</p><p className="mt-1 text-lg font-black text-emerald-950">{euro(form.amount3)}</p></div><div className="rounded-xl border border-rose-100 bg-rose-50/50 p-3"><p className="text-[10px] font-black uppercase text-rose-700">Coût réel (CR)</p><p className="mt-1 text-lg font-black text-rose-950">{euro(form.amount4)}</p></div></div><Field label="Commentaire de gestion"><textarea rows={4} value={form.comment} onChange={(event) => setForm((current) => ({ ...current, comment: event.target.value }))} placeholder="Expliquer les écarts majeurs et l’action décidée." className={`${hrInputClassName} h-auto w-full py-2`} /></Field>{saveMutation.error && <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-700">{saveMutation.error instanceof Error ? saveMutation.error.message : "Enregistrement impossible."}</p>}<div className="flex justify-end gap-3"><button type="button" onClick={() => setEditing(null)} className={hrCancelButtonClassName}>Annuler</button><button type="button" onClick={() => saveMutation.mutate(undefined)} disabled={saveMutation.isPending} className={hrSaveButtonClassName}>{saveMutation.isPending ? "Enregistrement…" : "Enregistrer"}</button></div></div></section></div>}
  </>;
  const englishRiskActions=english&&mode==='risks'&&tab==='actions';
  const englishRiskStatuses:Record<string,string>={open:'Open',in_progress:'Under analysis',mitigating:'In treatment',monitoring:'Under monitoring',accepted:'Accepted',closed:'Closed'};
  if (quality) return <P6PageShell className="onepilot-business-page" composition={{
    header: <PageHeader flush title={englishRiskActions?'Risk register':page.title} subtitle={mode==='risks'&&tab==='pilotage'?riskExposureCopy(english).scope:englishRiskActions?'Monitor project and cross-functional threats and opportunities.':page.subtitle} help={deliveryCopy?undefined:HelpRegistry.get('quality')} helpAction={deliveryCopy?<PageHelp title={deliveryCopy.title} content={qualityDeliverablesHelp(english)}/>:undefined} primaryAction={page.table && query.data.canWrite &&
      <P6Button variant="primary" onClick={() => openForm()}><Plus className="h-4 w-4" aria-hidden />{deliveryCopy?.create??(mode === 'nonconformities' ? ncCopy.create : englishRiskActions?'Create a risk':'Créer un ' + page.singular)}</P6Button>
    } />,
    form: qualityForm,
    kpis: <P6KpiGroup><P6KpiCard meaning="volume" label={deliveryCopy?.items??(ncPage?ncCopy.inScope:englishRiskActions?'Risks in scope':'Éléments suivis')} value={filteredRows.length} description={deliveryCopy?.itemDetails??(ncPage?ncCopy.registerDetails:englishRiskActions?'Canonical registers in the current scope':'Registres canoniques du périmètre')}/><P6KpiCard meaning="completed" label={deliveryCopy?.completed??(ncPage?ncCopy.treated:englishRiskActions?'Closed / accepted':'Clôturés / acceptés')} value={mastered} tone={mastered?"success":"neutral"} description={deliveryCopy?.completedDetails??(ncPage?ncCopy.statusDetails:englishRiskActions?'Recorded statuses':'Statuts constatés, pas une conformité industrielle présumée')}/><P6KpiCard meaning="overdue" label={deliveryCopy?.overdue??(ncPage?ncCopy.overdue:englishRiskActions?'Overdue risks':'Échéances dépassées')} value={overdue} tone={overdue?"danger":"neutral"}/><P6KpiCard meaning="critical" label={deliveryCopy?.critical??(ncPage?ncCopy.critical:englishRiskActions?'Critical risks':'Critiques')} value={critical} tone={critical?"danger":"neutral"}/></P6KpiGroup>,
    scope: <GoldenFilterPanel title={deliveryCopy?.scope??(ncPage?ncCopy.scope:englishRiskActions?"Quality scope":"Périmètre Qualité")} summary={deliveryCopy||ncPage?formatGoldenResultCount(filteredRows.length,rows.length,deliveryLocale):englishRiskActions?`${filteredRows.length} of ${rows.length} results`:`${filteredRows.length} résultat(s) sur ${rows.length}` } active={filtersActive} onReset={resetFilters}><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">{deliveryCopy?.project??(ncPage?ncCopy.project:englishRiskActions?'Project':'Projet')}<select value={project} onChange={event=>setProject(event.target.value)} className={hrSelectClassName}><option value="">{deliveryCopy?.allProjects??(ncPage?ncCopy.allProjects:englishRiskActions?'All projects':'Tous les projets')}</option>{query.data.projects.map((item:AnyRow)=><option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></label><label className="text-sm">{deliveryCopy?.status??(ncPage?ncCopy.status:englishRiskActions?'Risk status':'Statut')}<select value={status} onChange={event=>setStatus(event.target.value)} className={hrSelectClassName}><option value="">{deliveryCopy?.allStatuses??(ncPage?ncCopy.allStatuses:englishRiskActions?'All statuses':'Tous les statuts')}</option>{statuses.map(item=><option key={item} value={item}>{deliveryCopy?qualityDeliverableStatusLabel(item,english):ncPage?qualityNcLabel('nc_status',item==='_unspecified'?null:item,english):englishRiskActions?(Object.hasOwn(englishRiskStatuses,item)?englishRiskStatuses[item]:item==='Non renseigné'?ncCopy.missing:'Unclassified legacy value'):item}</option>)}</select></label></div></GoldenFilterPanel>,
    selector: <P6WorkflowSelector label={deliveryCopy?.view??(english&&(mode==='nonconformities'||mode==='risks')?'Quality view':'Vue Qualité')} value={tab} items={qualityViews} onChange={setTab}/>,
  }}>{content}</P6PageShell>;
  return <div className="onepilot-business-page space-y-6">
    <PageHeader title={page.title} subtitle={page.subtitle} actions={<div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
      {page.table && <button type="button" onClick={() => openForm()} className={hrSaveButtonClassName}><Plus className="h-4 w-4" />Nouveau {page.singular}</button>}
      <DataExportMenu data={filteredRows} columns={exportColumns} fileName={`onepilot_${mode}`} sheetName={page.title} disabled={!filteredRows.length} />
    </div>} />
    {!isQuality(mode)&&<PageTutorial title="Guide de la page" description={`${page.subtitle}\nLes données sont partagées avec le portefeuille et les cockpits projets : une modification n’est saisie qu’une seule fois.`} objectives={["Piloter les écarts du portefeuille jusqu’à leur traitement vérifié.", "Conserver une lecture exploitable même lorsque le module Projets n’est pas souscrit."]} steps={[{ title: "Cadrer", description: "Sélectionner le projet ou le dossier transverse, le responsable et l’échéance." }, { title: "Analyser", description: "Comparer tendance, criticité, coût, qualité et reste à traiter." }, { title: "Agir", description: "Décider, affecter et contrôler la preuve avant clôture." }]} recommendations={["Aucune clôture sans responsable, preuve et contrôle d’efficacité.", "Réutiliser les mêmes références dans les actions, audits et reporting financier."]} />}
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><HrMetricCard icon={isFinance(mode) ? Euro : ClipboardCheck} label="Éléments suivis" value={filteredRows.length} description="Périmètre filtré et synchronisé" accent="indigo" /><HrMetricCard icon={CheckCircle2} label="Maîtrisés" value={mastered} description="Clôturés, acceptés ou conformes" accent="emerald" /><HrMetricCard icon={AlertTriangle} label="Échéances dépassées" value={overdue} description="À replanifier ou sécuriser" accent="amber" /><HrMetricCard icon={ShieldAlert} label="Critiques" value={critical} description="Priorité de décision" accent="rose" /></section>
    <HrSectionCard icon={SlidersHorizontal} title="Périmètre d’analyse" description="Les filtres pilotent les cartes, le tableau, les analyses, les alertes et l’export." right={<HrStatusBadge status="planned" label={`${filteredRows.length} résultat(s) sur ${rows.length}`} />}><div className="space-y-4"><label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" /><input value={search} onChange={(event) => setSearch(event.target.value)} className={`${hrInputClassName} w-full pl-10`} placeholder="Rechercher une référence, un projet, un responsable ou un statut…" /></label><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"><select value={project} onChange={(event) => setProject(event.target.value)} className={hrSelectClassName}><option value="">Tous les projets</option>{query.data.projects.map((item: AnyRow) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select><select value={status} onChange={(event) => setStatus(event.target.value)} className={hrSelectClassName}><option value="">Tous les statuts</option>{statuses.map((item) => <option key={item}>{item}</option>)}</select></div>{filtersActive && <HrResetFilters onReset={resetFilters} />}</div></HrSectionCard>
    {content}
    {legacyEditor}
  </div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="block"><span className="mb-1 block text-xs font-bold text-slate-600">{label}</span>{children}</label>; }

function RiskMatrixCard({ risks }: { risks: AnyRow[] }) {
  return <ProjectRiskMatrix risks={risks} />;
}

function groupRows(rows: AnyRow[], labelFor: (row: AnyRow) => string) {
  const counts = new Map<string, number>();
  rows.forEach((row) => {
    const label = labelFor(row) || "Non renseigné";
    counts.set(label, (counts.get(label) || 0) + 1);
  });
  return [...counts.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "fr"));
}

function DistributionChart({ title, description, data, color, countLabel="Nombre" }: { title: string; description: string; data: AnyRow[]; color: string; countLabel?:string }) {
  return <HrChartCard title={title} description={description} exportConfig={{ type: "bar", data, nameKey: "label", series: [{ key: "value", label: countLabel, color }] }}><ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{ left: 0, right: 48 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--p6-table-border)" /><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="label" width={148} tick={{ fontSize: 11,fill:'var(--p6-table-text)' }} /><Tooltip /><Bar dataKey="value" name={countLabel} fill={color} radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></HrChartCard>;
}

function RiskDistributionCharts({ risks }: { risks: AnyRow[] }) {
  if (!risks.length) return null;
  const criticalities = groupRows(risks, (row) => riskCriticalityEntry(measuredRisk(row)).label);
  const strategies = groupRows(risks, (row) => strategy(row.response_strategy));
  const statuses = groupRows(risks, (row) => frenchStatus(row.status));
  const residual=riskResidualDistribution(risks);
  const reviews=riskReviewDistribution(risks,new Date().toISOString().slice(0,10));
  return <P6ChartGrid><DistributionChart title="Risques par criticité" description="Répartition du registre selon la matrice probabilité × impact." data={criticalities} color="#fb7185" /><DistributionChart title="Risques par stratégie" description="Équilibre entre réduction, évitement, transfert et acceptation." data={strategies} color="#818cf8" /><DistributionChart title="Risques par statut" description="Avancement des risques et des décisions de traitement." data={statuses} color="#38bdf8" />{residual.measured>0?<DistributionChart title="Exposition résiduelle des risques" description={`${residual.measured} risque(s) évalué(s) sur ${residual.total}. Exposition restante déclarée après traitement ; les données absentes restent « Non évalué ». Ce n’est pas une preuve d’efficacité.`} data={residual.data} color="#d97706"/>:reviews.measured>0?<DistributionChart title="Échéances des revues de risque" description={`${reviews.measured} revue(s) datée(s) sur ${reviews.total} risques non clos. Dates de revue du registre, comparées à la date de mesure UTC ; aucune échéance de traitement inventée.`} data={reviews.data} color="#d97706"/>:null}</P6ChartGrid>;
}

function NonConformityCharts({rows,english}: {rows: AnyRow[]; english: boolean}) {
  if (!rows.length) return null;
  const {charts}=qualityNcCopy(english);
  const severities=groupRows(rows,row=>qualityNcLabel('nc_severity',row.severity,english));
  const statuses=groupRows(rows,row=>qualityNcLabel('nc_status',row.status,english));
  const effectiveness=groupRows(rows,row=>qualityNcLabel('effectiveness',row.effectiveness_status,english));
  return <P6ChartGrid>
    <DistributionChart title={charts.severity} description={charts.severityDetail} data={severities} color="#fb7185" countLabel={charts.count}/>
    <DistributionChart title={charts.status} description={charts.statusDetail} data={statuses} color="#fbbf24" countLabel={charts.count}/>
    <DistributionChart title={charts.effectiveness} description={charts.effectivenessDetail} data={effectiveness} color="#34d399" countLabel={charts.count}/>
  </P6ChartGrid>;
}

function DeliverableCharts({data,copy,locale}:{data:AnyRow[];copy:QualityDeliverablesCopy|null;locale:'en'|'fr'}) {
  if (!data.length) return copy?<P6EmptyState title={copy.chartEmpty}/>:null;
  const charts = [
    { title: "Livrables prévus et livrés", key: "planned" as const, second: "delivered", unit: "", firstLabel: "Prévus", secondLabel: "Livrés", firstColor: "#818cf8", secondColor: "#38bdf8" },
    { title: "OTD — livrés sur la période", key: "otd" as const, unit: "%", firstLabel: "OTD", firstColor: "#34d399" },
    { title: "OQD — bons du premier coup", key: "oqd" as const, unit: "%", firstLabel: "OQD", firstColor: "#fbbf24" },
    { title: "DoD — profondeur du retard", key: "delay" as const, unit: "j", firstLabel: "DoD", firstColor: "#fb7185" },
  ];
  const descriptions:Record<string,string>={planned:'Prévus au mois courant du planning ; livrés au mois réel, à la date de mesure UTC.',otd:'Livrés à temps / livrés dans le mois. Échéance de la dernière baseline validée applicable avant la livraison, sans révision rétroactive.',oqd:'Bon du premier coup / livrés dans le mois. Un état de qualité manquant reste non renseigné ; acceptation client ≠ premier passage conforme.',delay:'Jours ouvrés de retard selon la baseline applicable et le calendrier canonique du projet. Donnée absente = mesure non disponible.'};
  return <P6ChartGrid>{charts.map(baseChart=>{
   const labels=copy?.charts[baseChart.key];
   const chart=labels?{...baseChart,title:labels[0],firstLabel:labels[1],secondLabel:labels[2],unit:baseChart.key==='delay'?copy!.days:baseChart.unit}:baseChart;
   return <HrChartCard key={chart.key} title={chart.title} description={labels?.[3]??descriptions[chart.key]} exportConfig={{ type: "bar", data, nameKey: "month", unit:chart.unit, series: [{ key: chart.key, label: chart.firstLabel, color: chart.firstColor }, ...(chart.second ? [{ key: chart.second, label: chart.secondLabel!, color: chart.secondColor! }] : [])] }}><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" interval={0} /><YAxis /><Tooltip formatter={(value) => typeof value==='number'?formatP6Number(value,{locale,precision:Number.isInteger(value)?0:1})+(chart.unit?' '+chart.unit:''):copy?.missing??'Non renseigné'} /><Legend /><Bar dataKey={chart.key} name={chart.firstLabel} fill={chart.firstColor} radius={[5, 5, 0, 0]} />{chart.second && <Bar dataKey={chart.second} name={chart.secondLabel} fill={chart.secondColor} radius={[5, 5, 0, 0]} />}</BarChart></ResponsiveContainer></HrChartCard>;
  })}</P6ChartGrid>;
}
