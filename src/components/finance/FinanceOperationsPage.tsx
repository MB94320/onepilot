"use client";

import {documentCataloguePath,documentStatusLabel,documentVersionRequestPath,type DocumentVersionRead} from "@/lib/business/documentReferences";
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {P6BusinessAlert} from "@/components/p6/P6BusinessAlert";
import {ProjectTimeCostsPanel} from '@/components/finance/ProjectTimeCostsPanel';
import {confirmFinanceExpenseWrite, financeExpenseDeclaredAmounts, financeExpenseEditorTotal, financeExpenseLineValues, financeExpenseObservationMatches, financeExpenseReconciliation, type FinanceExpenseObservation, summarizeFinanceExpenseReconciliations, summarizeFinanceExpenses} from "@/lib/business/financeExpenses";
import {resourcePagedCollection, type ResourcePage} from "@/lib/hr/resourcePagedCollection";
import {financeClientFilterValue,financeClientsForProjects,financeProjectClientReference} from "@/lib/finance/financeClientScope";
import {summarizeFinancePeriods, financeSeriesCoverage, financialMonthAlreadyRegistered, readFinanceProjectScope, financeTimeCostsHref, financePeriodSourceHref, financeCashReconciliation, readFinanceRecordRequest, readFinancePeriodOrigin, readFinanceInvoiceScope, financeInvoiceScopeMatches, financeReceivable, financeReceivableStatus, financePeriodCashOutflow, financePeriodNetCash, financeCashOutflowNeedsReconciliation, financePeriodEconomics, financePeriodForecast, financeLatestProjectPeriods, financeLatestPortfolioForecast, financeReceivableAgeDetail, financeReceivableAgeBands, summarizeFinanceReceivableAge} from "@/lib/business/financePeriods";
import {formatP6Currency,formatP6Date,formatP6Month,formatP6Number,formatP6Percent,p6MeasuredNumber} from "@/lib/p6-ui/formatters";
import {p6Typography} from "@/lib/p6-ui/typography";
import {financialMarginRate} from "@/lib/business/financialMargin";
import {decimalString} from "@/lib/business/decimal";
import { use, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Bell, CircleDollarSign, Plus, ReceiptText, Trash2, TrendingUp, WalletCards } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer } from "recharts";
import { P6ChartXAxis as XAxis, P6ChartYAxis as YAxis, P6ChartTooltip as Tooltip } from "@/components/p6/P6ChartFormatting";
import { p6ChartGrid, p6ChartMetrics, p6ChartMotion } from "@/lib/p6-ui/chartStyle";

import {
  HrActionMenu, HrChartCard, HrMetricCard, HrSectionCard,
  hrInputClassName, hrSelectClassName,
} from "@/components/hr/HrReferenceUi";
import type {GoldenColumn} from '@/components/golden/GoldenTable';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6ColumnFilter} from '@/components/p6/P6ColumnFilter';
import type {ExportColumn} from '@/components/ui/DataExportMenu';
import {P6Button,P6CoverageNotice,P6Drawer,P6EmptyState,P6FilterBar,P6PageHeader,P6PageShell,P6PropertyGrid} from "@/components/p6/P6Primitives";
import {P6WorkflowSelector} from "@/components/p6/P6LocalSectionSelect";
import {useWorkspaceQuery} from "@/components/p6/useWorkspaceQuery";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import PageHelp, {type PageHelpContent} from "@/components/ui/PageHelp";
import {useP6Tenant} from "@/components/p6/P6TenantContext";
import {GoldenFilterPanel,goldenPanelClassName,goldenSecondaryButtonClassName} from "@/components/golden/GoldenPage";
import {getP6SurfaceCopy} from "@/lib/p6-ui/surfaceCopy";
import { createClient } from "@/lib/supabase/client";
import {useAuth} from "@/lib/AuthContext";
import type { Tables } from "@/lib/supabase/database.types";
import {P6MonthInput} from '@/components/p6/P6MonthInput';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {ResourceFormShell} from '@/components/hr/ResourceFormShell';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {useP6CanonicalDirtyGuard} from '@/components/p6/useP6DirtyGuard';
import {getFinanceBillingCopy} from '@/components/finance/financeBillingCopy';
import {financeAgingEvidenceCopy,financeCashCopy,getFinanceCollectionsCopy} from '@/components/finance/financeCollectionsCopy';
import {pilotageReportFinanceReturnHref} from '@/lib/pilotage/reportFinanceSources';
import {pilotageProjectRegisterHref} from '@/lib/pilotage/projectScope';
import {financeBillingCollectionsRecordHref,financeCollectionsBillingRecordHref,financeProjectCollectionsBillingReturnHref,financeProjectCollectionsFromBillingHref,financeProjectScopeTransition,financeReceivableAlertHref} from '@/lib/finance/billingCollectionsNavigation';
import {financeValuationProjectHref} from '@/lib/finance/valuationProjectNavigation';
import {financeValuationCopy} from '@/components/finance/financeValuationCopy';
import {financeValuationAlertStatus,financeValuationAlerts,readFinanceValuationAlert} from '@/lib/finance/valuationAlerts';
import {financeRegisterBadgeTone} from '@/lib/finance/registerStatus';
import {P6SemanticBadge} from '@/components/p6/P6SemanticBadge';
import {financeMeasuredDraftPatch,financeMeasuredDraftValue} from '@/lib/finance/financePeriodMeasuredPatch';
import {requestFinanceArtifactAuthority,requestFinanceCollectionPaymentAuthority,type FinanceAuthorityScope} from '@/lib/finance/authorization';
import {financeCollectionFollowUpCoverage,financeCollectionFollowUpReason,financeCollectionFollowUpSummary} from '@/lib/finance/collectionFollowUp';
import {financeCollectionPromiseReason,financeCollectionPromiseSummary} from '@/lib/finance/collectionPromise';
import {FinanceCollectionReminderPreview} from '@/components/finance/FinanceCollectionReminderPreview';
import {FinanceCollectionDso,FinanceCollectionEvidence} from '@/components/finance/FinanceCollectionEvidence';
import {financeReceivableNeedsReconciliation,financeReceivableReconciliation,financeReceivableReconciliationSummary,financeReceivableRegisterAlertMatches,readFinanceReceivableAlert,type FinanceReceivableAlert} from '@/lib/finance/receivableReconciliation';
import {getFinanceExpenseCopy} from '@/components/finance/financeExpenseCopy';
import {FinanceExpenseWorkflowDetail,FinanceExpenseWorkflowRegister} from '@/components/finance/FinanceExpenseWorkflow';
import {FinanceTreasuryReimbursements} from '@/components/finance/FinanceTreasuryReimbursements';
import {treasuryReimbursementPeriod} from '@/lib/finance/treasuryReimbursements';
import {
 expenseDraftAmountCents,expenseDraftContractUnavailable,expenseDraftReadArgs,expenseDraftReadbackConfirmed,
 expenseDraftRpcName,expenseDraftSaveArgs,readExpenseDraftSnapshot,type ExpenseDraftLine,type ExpenseDraftReport,
 type ExpenseDraftLineInput,type ExpenseDraftScope,type ExpenseDraftSnapshot,
} from '@/lib/finance/expenseDraftCommand';
import {financeDecisionCopy} from "@/components/finance/financeDecisionCopy";
import {FinanceProfitability} from "@/components/finance/FinanceProfitability";
import {readFinanceWorkspace,type FinanceSection,type FinancePresentation} from "@/lib/finance/financeWorkspaceNavigation";
import { FinanceCutOffChart } from "@/components/finance/FinanceCutOffChart";
import { FinanceClosureReview, type FinanceClosureSourceRow } from "@/components/finance/FinanceClosureReview";
import { FinanceBillingDraftForm } from "@/components/finance/FinanceBillingDraftForm";
import { FinanceBillingDeliveryReview } from "@/components/finance/FinanceBillingDeliveryReview";
import { FinanceBillingDocumentRegister } from "@/components/finance/FinanceBillingDocumentRegister";
import { FinanceIssuedInvoiceRegister, financeIssuedInvoiceWindow } from "@/components/finance/FinanceIssuedInvoiceRegister";
import { FinancePerformanceCoverage } from "@/components/finance/FinancePerformanceCoverage";
import {FinanceBudgetHistory} from "@/components/finance/FinanceBudgetHistory";
import { financeProductionReferenceMonth, financeProductionWindows } from "@/lib/finance/financeProductionWindows";
import {financeOverviewCopy} from '@/components/finance/financeOverviewCopy';
import {financeCashReceiptBillingHref,financeCashReceiptCheck,financeCashReceiptReturnHref,readFinanceCashReceiptOrigin} from '@/lib/finance/cashReceiptNavigation';
import {financeInvoiceCollectionState} from '@/lib/finance/invoiceCollectionWorkflow';
import {financeCollectionClosureError,financeCollectionClosureReason} from '@/lib/finance/collectionClosure';
import {financeInvoicePaymentIntegrityError} from '@/lib/finance/invoicePaymentIntegrity';
import {financePeriodCommandOutcomeUncertain,financePeriodCommandReadback,requestFinancePeriodCommand,type FinancePeriodCommand,type FinancePeriodCommandResponse} from '@/lib/finance/periodCommand';
import {financePeriodProjectSource} from '@/lib/finance/invoiceProjectNavigation';
import {financeCollectionCurrencyCode,financeCollectionCurrencyCoverage,type FinanceCollectionCurrencyCoverage} from '@/lib/finance/collectionCurrencyCoverage';
import {financeCollectionPaymentCapacity,financeCollectionPaymentProposal,financePreparedCollectionPaymentError,financePreparedCollectionPaymentReadback} from '@/lib/finance/collectionPaymentEntry';

type FinanceProject = Tables<"project_projects"> & { title?: string | null };
type FinancialPeriod = Tables<"project_financial_periods"> & { client_name?: string | null };
type ExpenseReport = Tables<"finance_expense_reports"> | ExpenseDraftReport;
type ExpenseItem = Tables<"finance_expense_items"> | ExpenseDraftLine;
type ExpenseDraftWrite = ReturnType<typeof expenseDraftSaveArgs>;
type ExpenseDraftSource = {kind: 'legacy'} | {kind: 'atomic'; snapshot: ExpenseDraftSnapshot};
type PendingExpenseDraft = {args: ExpenseDraftWrite; receipt?: ExpenseDraftSnapshot};
type ProjectedPeriod = FinancialPeriod & {
  totalCost: number | null;
  cashOutflow: number | null;
  marginAmount: number | null;
  marginRate: number | null;
  outstanding: number | null;
  receivableAge: ReturnType<typeof financeReceivableAgeDetail>;
  receivableDueDate: string | null;
  receivableDueState: ReturnType<typeof financeReceivableStatus>['dueState'];
  netCash: number | null;
  etc: number | null;
  eac: number | null;
};
type ProjectedExpense = ExpenseReport & { projectCode: string; itemCount: number; reconciliation: ReturnType<typeof financeExpenseReconciliation> };
type RegisterRow = {
  id: string;
  project_id: string | null;
  currency: string | null;
  displayCode: string;
  displayName: string;
  displayDate: string;
  displayStatus: string;
  displayStatusKey: string;
} & (
  { kind: "period"; period: ProjectedPeriod; expense?: never } |
  { kind: "expense"; expense: ProjectedExpense; period?: never }
);
const toClosureSourceRow = (row: RegisterRow): FinanceClosureSourceRow[] =>
  row.kind === "period" && row.project_id ? [{
    id: row.id, projectId: row.project_id, projectCode: row.displayCode, projectLabel: row.displayName,
    currency: row.currency, period: row.period, invoiceDate: row.period.invoice_date,
  }] : [];

type PeriodDraft = { id?: string } & Record<
  "project_id" | "period" | "baseline_budget" | "production_amount" | "actual_cost" | "purchase_amount" | "expense_amount" |
  "forecast_production_amount" | "forecast_cost_amount" | "forecast_to_complete" | "invoiced_amount" | "collected_amount" | "forecast_invoice_amount" |
  "payment_terms_days" | "invoice_reference" | "invoice_date" | "invoice_due_date" | "collection_status" | "next_reminder_date" | "forecast_collection_date" |
  "collection_owner_name" | "comment", string
>;
type ExpenseDraft = { id?: string; billable_to_client: boolean } & Record<
  "employee_id" | "employee_name" | "employee_number" | "expense_month" | "company_name" | "agency_name" | "project_id" |
  "client_name" | "status" | "manager_comment" | "finance_comment", string
>;
const emptyProjects: FinanceProject[] = [];
const financeWorkspaceDefaults={finance_section:"",finance_view:"",finance_layout:"table",finance_project:"",finance_invoice:"",finance_period:"",finance_year:"",finance_month:"",finance_client:"",finance_aging:"",finance_search:"",finance_alert:"",finance_status:"",finance_record:"",finance_cash_check:"",finance_origin:"",finance_report_origin:"",finance_report_project:"",finance_report_filters:"",finance_billing_period:"",finance_billing_filters:"",finance_profit_axis:"",finance_currency:"",time_cost_status:"",finance_delivery:""};
const collectionAlerts = ['outstanding','overdue','undated','followup','promise','reconcile','closure'] as const;
export type FinanceOperationsMode = FinanceAuthorityScope;
type ExpenseLine = { editorKey: string; id?: string; currency: string | null; expense_date: string; nature: string; justification: string; supplier_name: string; project_id: string; amount_excluding_tax: string; vat_amount: string; amount_including_tax: string; receipt_status: string };
type PendingFinanceConfirmation=
 |{kind:'receipt';command:FinancePeriodCommand;receipt:Extract<FinancePeriodCommandResponse,{ok:true}>}
 |{kind:'ambiguous';command:FinancePeriodCommand};
type PreparedCollectionPayment={received:number;nextCollected:number;remaining:number;nextStatus:'collected'|null;currency:string|null};

const supabase = createClient();

function InvoiceDocumentLinks({organizationId,periodId,locale}:{organizationId:string;periodId:string;locale:'en'|'fr'}){
  const {rawUser}=useAuth();
  const english=locale==='en';
  const [selection,setSelection]=useState<string|null>(null);
  const [saving,setSaving]=useState(false);
  const [decision,setDecision]=useState<{auditId:number}|{error:number}|null>(null);
  const query=useQuery({
    queryKey:['finance-invoice-documents',rawUser?.id,organizationId,periodId],
    enabled:Boolean(rawUser?.id),retry:false,staleTime:0,gcTime:0,
    queryFn:async({signal})=>{
      const search=new URLSearchParams({invoiceDocumentPeriod:periodId});
      const response=await fetch('/api/organizations/'+encodeURIComponent(organizationId)+'/finance/periods?'+search,
        {cache:'no-store',signal});
      if(response.status===401||response.status===403||response.status===404)return null;
      if(!response.ok)throw new Error('FINANCE_DOCUMENT_LINK_UNAVAILABLE');
      return response.json() as Promise<{documents:{id:string;code:string;title:string;version:string;status:string}[];canApprove:boolean}>;
    },
  });
  const document=query.data?.documents.find(row=>row.id===selection);
  const versions=useQuery({
    queryKey:['finance-invoice-versions',rawUser?.id,organizationId,document?.id],
    enabled:Boolean(rawUser?.id&&document&&query.data?.canApprove),
    queryFn:async({signal})=>{
      const response=await fetch(documentVersionRequestPath(organizationId,document!.id,'catalogue'),{cache:'no-store',signal});
      if(!response.ok)throw Error('INVOICE_VERSIONS_UNAVAILABLE');
      return (await response.json() as {versions:DocumentVersionRead[]}).versions;
    },
  });
  const latest=versions.data?.reduce<DocumentVersionRead|undefined>((selected,current)=>
    current.status==='ACTIVE'&&(!selected||current.number>selected.number)?current:selected,undefined);
  const approvalVersion=latest?.privateFileReferenced?latest:null;

  async function approve(){
    if(saving||!document||!approvalVersion)return;
    setSaving(true);
    setDecision(null);
    try{
      const response=await fetch('/api/organizations/'+encodeURIComponent(organizationId)+'/finance/periods',{
        method:'PATCH',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({periodId,documentId:document.id,versionId:approvalVersion.id}),
      });
      if(!response.ok){setDecision({error:response.status});return;}
      const receipt=await response.json() as {documentId?:unknown;versionId?:unknown;status?:unknown;auditId?:unknown};
      if(receipt.documentId!==document.id||receipt.versionId!==approvalVersion.id||receipt.status!=='approved'
        ||typeof receipt.auditId!=='number'||!Number.isSafeInteger(receipt.auditId)){setDecision({error:503});return;}
      setDecision({auditId:receipt.auditId});
      setSelection(null);
      await query.refetch();
    }catch{setDecision({error:503});}
    finally{setSaving(false);}
  }
  const title=english?'Invoice documents':'Pièces de la facture';
  if(query.isError)return <P6CoverageNotice title={title} tone="warning">{english?'Linked documents are unavailable.':'Les pièces liées sont indisponibles.'}</P6CoverageNotice>;
  if(!query.data||!query.data.documents.length)return null;
  return <P6CoverageNotice title={title}><ul className="space-y-2">{query.data.documents.map(document=><li key={document.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
    <Link href={documentCataloguePath(organizationId,document.id)} prefetch={false} className="font-medium underline underline-offset-2">
      {document.code} · {document.title}
    </Link>
    <span>{document.version} · {documentStatusLabel(document.status,locale)}</span>
    {query.data?.canApprove&&['draft','review','pending'].includes(document.status)&&
      <P6Button variant="secondary" disabled={saving} onClick={()=>{setDecision(null);setSelection(document.id);}}>
        {english?'Review for approval':'Examiner pour approbation'}
      </P6Button>}
  </li>)}</ul>
    {document&&query.data.canApprove&&<div className="space-y-2">
      {versions.isFetching?<p role="status">{english?'Reading the version…':'Lecture de la version…'}</p>:
        approvalVersion?<div className="flex flex-wrap items-center gap-2">
          <span>{document.code} · {english?'Private PDF':'PDF privé'} · V{approvalVersion.number}</span>
          <P6Button disabled={saving} onClick={()=>void approve()}>{english?'Approve this version':'Approuver cette version'}</P6Button>
        </div>:<p>{english?'No eligible private version could be confirmed.':'Aucune version privée admissible confirmée.'}</p>}
    </div>}
    {decision&&('auditId' in decision?
      <p role="status">{english?'Approved. Audit decision':'Approbation enregistrée. Décision auditée'} · {decision.auditId}</p>:
      <p role="alert">{decision.error===409?(english?'Decision already recorded or the document changed. Reload the record.':'Décision déjà enregistrée ou document modifié. Rechargez la fiche.'):
        decision.error===403?(english?'Approval denied. Independent reviewer and AAL2 required.':'Approbation refusée. Réviseur indépendant et AAL2 requis.'):
        (english?'Approval could not be confirmed. Reload the record.':'Approbation non confirmée. Rechargez la fiche.')}</p>)}
  </P6CoverageNotice>;
}
function SyntheticStatementMatch({organizationId,projectId,periodId,locale}:{organizationId:string;projectId:string;periodId:string;locale:'en'|'fr'}){
  const {rawUser}=useAuth();
  const english=locale==='en';
  const match=useQuery({
    queryKey:['finance-synthetic-match',rawUser?.id,organizationId,projectId,periodId],
    enabled:Boolean(rawUser?.id),retry:false,staleTime:0,gcTime:0,
    queryFn:async({signal})=>{
      const result=await supabase.from('finance_synthetic_statement_matches' as never)
        .select('statement_reference,invoice_reference,booked_on,amount,currency')
        .eq('organization_id',organizationId).eq('project_id',projectId).eq('financial_period_id',periodId)
        .abortSignal(signal).maybeSingle();
      if(result.error)return {state:result.error.code==='PGRST205'||result.error.code==='42P01'?'not_configured':'unavailable'} as const;
      if(!result.data)return {state:'not_visible'} as const;
      const data=result.data as unknown as {statement_reference:string;invoice_reference:string;booked_on:string;amount:number;currency:string};
      return {state:'recorded',data} as const;
    },
  });
  const observed=match.isSuccess&&!match.isFetching?match.data:null;
  if(!observed||observed.state==='not_configured')return null;
  const title=english?'Synthetic reconciliation':'Rapprochement synthétique';
  if(observed.state==='unavailable')return <P6CoverageNotice title={title} tone="warning">{english?'The reconciliation source is unavailable.':'La source de rapprochement est indisponible.'}</P6CoverageNotice>;
  if(observed.state==='not_visible')return <P6CoverageNotice title={title}>{english?'No reconciliation is visible for this period.':'Aucun rapprochement visible pour cette période.'}</P6CoverageNotice>;
  if(observed.state!=='recorded')return null;
  const {data}=observed;
  return <P6CoverageNotice title={title}>
    <p>{data.invoice_reference} · {data.statement_reference} · {formatP6Date(data.booked_on,{locale})} · {formatP6Currency(data.amount,{locale,currency:data.currency,precision:2})}</p>
    <p>{english?'Recorded against a simulated statement.':'Enregistré à partir d’un relevé simulé.'}</p>
  </P6CoverageNotice>;
}
const txt = (value: unknown) => String(value ?? "").trim();
const keyedLabel=(labels:object,key:string)=>Object.hasOwn(labels,key)?String((labels as Record<string,string>)[key]):null;
const num = (value: unknown) => Number(value || 0);
const delta = (left:unknown,right:unknown) => {
 const a=p6MeasuredNumber(left), b=p6MeasuredNumber(right);
 return a===null||b===null?null:a-b;
};
const monthKey = (value: unknown) => txt(value).slice(0, 7);
function expenseLineAmounts(line: ExpenseLine) {
  const netCents=expenseDraftAmountCents(line.amount_excluding_tax);
  const vatCents=expenseDraftAmountCents(line.vat_amount||'0');
  if (netCents===null||vatCents===null||!Number.isSafeInteger(netCents+vatCents)) return null;
  return {netCents,vatCents,totalCents:netCents+vatCents};
}
function expenseLineInput(line:ExpenseLine,month:string): ExpenseDraftLineInput | null {
  const amounts=expenseLineAmounts(line);
  if (!amounts||amounts.totalCents<=0||line.currency!=='EUR'||!line.expense_date.startsWith(month+'-')||!line.nature.trim()) return null;
  return {id:line.id??line.editorKey,expenseDate:line.expense_date,nature:line.nature,justification:line.justification||null,
    supplierName:line.supplier_name||null,projectId:line.project_id||null,netCents:amounts.netCents,vatCents:amounts.vatCents};
}
const newLine = (expenseDate = new Date().toISOString().slice(0, 10)): ExpenseLine => ({ editorKey: crypto.randomUUID(), currency: 'EUR', expense_date: expenseDate, nature: "Repas", justification: "", supplier_name: "", project_id: "", amount_excluding_tax: "", vat_amount: "", amount_including_tax: "", receipt_status: "missing" });
const config: Record<FinanceOperationsMode, { title: string; subtitle: string; singular: string }> = {
  overview: { title: "Vue financière", subtitle: "Synthèse consolidée, sans formulaire ni double saisie, de la production à l’encaissement.", singular: "période" },
  margins: { title: "Valorisation & marges", subtitle: "Production et coûts par période ; marge, PCA et production non facturée calculés.", singular: "valorisation" },
  billing: { title: "Facturation & encaissements", subtitle: "Planification, émission, échéance, encaissement et écarts contractuels.", singular: "facturation" },
  cash: { title: "Trésorerie", subtitle: "Entrées, sorties et flux net issus des projets, achats et frais.", singular: "flux" },
  collections: { title: "Recouvrement", subtitle: "Créances échues, litiges, promesses et prochaines relances.", singular: "créance" },
  expenses: { title: "Notes de frais", subtitle: "Une note mensuelle et plusieurs dépenses datées par ressource.", singular: "note de frais" },
};
const collectionLabels: Record<string, string> = { not_due: "Non échue", due: "Échue", reminded: "Relancée", promise_received: "Promesse reçue", disputed: "Litige", collected: "Encaissée", written_off: "Irrécouvrable" };
async function resolveOrganization(orgId: string) {
  const request = supabase.from("organizations").select("id,name,slug");
  const result = /^[0-9a-f-]{36}$/i.test(orgId) ? await request.eq("id", orgId).maybeSingle() : await request.eq("slug", orgId).maybeSingle();
  if (result.error) throw new Error(result.error.message);
  if (!result.data?.id) throw new Error("Organisation introuvable.");
  return result.data;
}

async function loadFinanceClients(organizationId:string,projects:readonly FinanceProject[],periodProjectIds:readonly (string|null)[]) {
 const financialProjects=new Set(periodProjectIds);
 const linkedProjects=projects.filter(project=>financialProjects.has(project.id));
 const refs=linkedProjects.map(project=>financeProjectClientReference(project,organizationId));
 const ids=(kind:'commerce'|'historical')=>[...new Set(refs.flatMap(ref=>ref?.kind===kind?[ref.id]:[]))];
 async function catalogue<T>(ids:readonly string[],read:(ids:string[])=>PromiseLike<{data:T[]|null;error:unknown}>) {
  const rows:T[]=[];
  for(let offset=0;offset<ids.length;offset+=80){
   const page=await read(ids.slice(offset,offset+80));
   if(page.error||!page.data)return [];
   rows.push(...page.data);
  }
  return rows;
 }
 const [canonical,historical]=await Promise.all([
  catalogue(ids('commerce'),ids=>supabase.from('external_organizations').select('id,organization_id,legal_name,status,roles')
   .eq('organization_id',organizationId).contains('roles',['client']).neq('status','ARCHIVED').in('id',ids)),
  catalogue(ids('historical'),ids=>supabase.from('project_clients').select('id,organization_id,name')
   .eq('organization_id',organizationId).in('id',ids)),
 ]);
 return financeClientsForProjects(organizationId,linkedProjects,canonical,historical);
}

async function loadFinance(orgId: string, expensesOnly: boolean) {
 const organization = await resolveOrganization(orgId);
 const paged = <Entry extends {id: string}>(read: (from: number, to: number) => PromiseLike<ResourcePage<Entry>>) =>
  resourcePagedCollection(read, row => row.id);
 const projectsRead = paged((from,to) => supabase.from("project_projects").select("*",{count:"exact"})
  .eq("organization_id",organization.id).is("archived_at",null).order("code").order("id").range(from,to));
 if (!expensesOnly) {
  const [periods,projects] = await Promise.all([
   paged((from,to) => supabase.from("project_financial_periods").select("*",{count:"exact"})
    .eq("organization_id",organization.id).is("archived_at",null).order("period_start").order("id").range(from,to)),
   projectsRead,
  ]);
  const clients=await loadFinanceClients(organization.id,projects,periods.map(row=>row.project_id));
  return {organization,periods,projects,clients,employees:[],reports:[],items:[]};
 }
 const [projects,reports,items,employeeResult] = await Promise.all([
  projectsRead,
  paged((from,to) => supabase.from("finance_expense_reports").select("*",{count:"exact"})
   .eq("organization_id",organization.id).is("archived_at",null).order("expense_month").order("id").range(from,to)),
  paged((from,to) => supabase.from("finance_expense_items").select("*",{count:"exact"})
   .eq("organization_id",organization.id).is("archived_at",null).order("expense_date").order("id").range(from,to)),
  supabase.from("hr_employees").select("id,first_name,last_name,employee_number")
   .eq("organization_id",organization.id).order("last_name"),
 ]);
 const clients=await loadFinanceClients(organization.id,projects,reports.map(row=>row.project_id));
 return {organization,periods:[],projects,clients,employees:employeeResult.data??[],reports:reports.reverse(),items};
}


// This canonical RPC is installed separately from the generated table types.
type FinanceAuthorization = (name: "p6one_authorize", args: {
 p_organization_id: string; p_module_key: "finance"; p_permission_key: "WRITE";
}) => PromiseLike<{data: unknown; error: unknown}>;
const financeAuthorization = supabase.rpc.bind(supabase) as unknown as FinanceAuthorization;

async function readFinanceWrite(organizationId:string) {
 const decision = await financeAuthorization("p6one_authorize",{
  p_organization_id:organizationId,p_module_key:"finance",p_permission_key:"WRITE",
 });
 if(decision.error)throw new Error("FINANCE_AUTHORITY_UNAVAILABLE");
 return decision.data === true;
}

class ExpenseDraftRpcError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

async function getExpenseDraft(scope: ExpenseDraftScope, signal?: AbortSignal): Promise<ExpenseDraftSource> {
  const request = supabase.rpc(expenseDraftRpcName as never, expenseDraftReadArgs(scope) as never);
  const {data, error} = await (signal ? request.abortSignal(signal) : request);
  if (expenseDraftContractUnavailable(error)) return {kind: 'legacy'};
  if (error) throw new ExpenseDraftRpcError(error.code,error.message);
  return {kind: 'atomic',snapshot: readExpenseDraftSnapshot(data,scope)};
}

async function writeExpenseDraft(args: ExpenseDraftWrite) {
  const {data, error} = await supabase.rpc(expenseDraftRpcName as never,args as never);
  if (error) throw new ExpenseDraftRpcError(error.code,error.message);
  return readExpenseDraftSnapshot(data,{organizationId:args.p_tenant,month:args.p_month});
}

export default function FinanceOperationsPage({ params, mode }: { params: Promise<{ orgId: string }>; mode: FinanceOperationsMode }) {
  const { orgId } = use(params);
  const language=useP6SelectorLanguage();
  const collectionsCopy=getFinanceCollectionsCopy(language==='EN'?'EN':'FR');
  const collectionsLocale=language==='EN'?'en':'fr';
  const collectionMode=mode==='collections';
  const isBilling=mode==='billing';
  const billingCopy=getFinanceBillingCopy(collectionsLocale);
  const isCash=mode==='cash';
  const isValuation=mode==='margins';
  const expensesOnly=mode==='expenses';
  const cashCopy=financeCashCopy[language==='EN'?'EN':'FR'];
  const expenseCopy=getFinanceExpenseCopy(language==='EN'?'EN':'FR');
  const {rawUser: expenseActor}=useAuth();
  const expenseActorId=expenseActor?.id;
  const queryClient=useQueryClient();
  const valuationCopy=financeValuationCopy[language==='EN'?'EN':'FR'];
  const overviewCopy=financeOverviewCopy[language==='EN'?'EN':'FR'];
  const cutOff=overviewCopy.cutOff;
  const localizedRegister=collectionMode||isCash||isBilling;
  const projectCurrencyMeasures=localizedRegister||isValuation||mode==="overview";
  const asOf=new Date().toISOString().slice(0,10);
  const workflowCopy=financeDecisionCopy[language==="EN"?"EN":"FR"];
  const basePage=config[mode];
  const page=isCash?cashCopy.page:collectionMode?collectionsCopy.page:isBilling?billingCopy.page:isValuation?valuationCopy.page:expensesOnly?expenseCopy.page:overviewCopy.page;
  const collectionMoney=(value:unknown,currency:string|null)=>currency===null?collectionsCopy.values.unavailable:
    formatP6Currency(p6MeasuredNumber(value),{locale:collectionsLocale,precision:2,currency,fallback:collectionsCopy.values.unavailable});
  const valuationPercent=(value:unknown)=>formatP6Percent(p6MeasuredNumber(value),{locale:collectionsLocale,precision:1,fallback:valuationCopy.values.notComputable});
  const expenseMoney=(value:unknown)=>formatP6Currency(p6MeasuredNumber(value),{locale:collectionsLocale,precision:2,currency:'EUR',fallback:collectionsCopy.values.unavailable});
  const currencyCoverageText=(coverage:FinanceCollectionCurrencyCoverage)=>coverage.state==='single'
    ?collectionsCopy.currencyCoverage.single(coverage.known,coverage.total,coverage.currency as string)
    :coverage.state==='mixed'?collectionsCopy.currencyCoverage.mixed(coverage.currencies)
      :coverage.state==='partial'?collectionsCopy.currencyCoverage.partial(coverage.known,coverage.total,coverage.currencies)
        :collectionsCopy.currencyCoverage.empty;
  const collectionMonth=(value:unknown)=>formatP6Month(txt(value),{locale:collectionsLocale,fallback:'—'});
  const agingEvidence=financeAgingEvidenceCopy[language==='EN'?'EN':'FR'];
  const collectionDate=(value:unknown)=>formatP6Date(txt(value),{locale:collectionsLocale,fallback:'—'});
  const query = useQuery({ queryKey: ["finance-operations", orgId, expensesOnly, expenseActorId], queryFn: () => loadFinance(orgId, expensesOnly) });
  const [workspace,setWorkspace]=useWorkspaceQuery(financeWorkspaceDefaults);
  const {section,presentation:tab}=readFinanceWorkspace(mode,workspace);
  const inOperations=section==="operations";
  const inForecast=section==="forecast";
  const inAging=section==="aging";
  const inProfitability=section==="profitability";
  const inProduction=section==="production";
  const inCutOff=section==="cutoff";
  const inTimeCosts=section==="time-costs";
  const inDelivery=section==="delivery"||section==="billing-requests";
  const inInvoices=section==="billing-invoices";
  const inPerformanceSummary=isValuation&&inOperations&&tab!=="analyses"&&tab!=="alerts";
  const profitabilityDimension=workspace.finance_profit_axis==="client"?"client":"project";
  const showDecisionCharts=(inForecast||inAging)&&tab==="analyses";
  const collectionAlert=(collectionMode||isBilling)&&inOperations&&tab==='pilotage'?readFinanceReceivableAlert(workspace.finance_alert):null;
  const view:"cards"|"table"=workspace.finance_layout==="cards"?"cards":"table";
  const search=workspace.finance_search;
  const setSearch=(value:string)=>setWorkspace({finance_search:value});
  const searchParams = useSearchParams();
  const requestedProject = readFinanceProjectScope(searchParams);
  const requestedInvoice = collectionMode||mode==='cash'||mode==='billing'||mode==='margins' ? readFinanceInvoiceScope(searchParams) : null;
  const projectFilter = requestedProject?.id ?? "";
  const setProjectFilter = (finance_project:string) => setWorkspace({...financeProjectScopeTransition(finance_project),finance_delivery:""});
  const {active, allowedModules} = useP6Tenant();
  const yearFilter = /^\d{4}$/.test(workspace.finance_year) ? workspace.finance_year : "";
  const monthFilter=/^\d{4}-(?:0[1-9]|1[0-2])$/.test(workspace.finance_month)?workspace.finance_month:"";
  const clientFilter=workspace.finance_client;
  const currencyFilter=isValuation&&workspace.finance_currency==="unknown"?"unknown"
    :isValuation?financeCollectionCurrencyCode(workspace.finance_currency):null;
  const ageBand=financeReceivableAgeBands.find(band=>band===workspace.finance_aging);
  const requestedStatusFilter=workspace.finance_status;
  const setStatusFilter=(value:string)=>setWorkspace({finance_status:value});
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({});
  const [financeForm, setFinanceForm] = useState<PeriodDraft | null>(null);
  const [collectionPayment,setCollectionPayment]=useState<{recordId:string;amount:string;error:string}|null>(null);
  const [preparedCollectionPayment,setPreparedCollectionPayment]=useState<PreparedCollectionPayment|null>(null);
  const [preparingCollectionPayment,setPreparingCollectionPayment]=useState(false);
  const paymentPreparationScope=useRef(0);
  const [expenseForm, setExpenseForm] = useState<ExpenseDraft | null>(null);
  const [lines, setLines] = useState<ExpenseLine[]>([]);
  const [expenseReadback, setExpenseReadback] = useState<{
    expected: FinanceExpenseObservation;
    state: 'pending' | 'unavailable' | 'different' | 'observed';
  } | null>(null);
  const [atomicExpense, setAtomicExpense] = useState<{snapshot:ExpenseDraftSnapshot; scopeKey:string} | null>(null);
  const [pendingExpenseDraft,setPendingExpenseDraft]=useState<PendingExpenseDraft|null>(null);
  const [expenseOpening,setExpenseOpening]=useState(false);
  const [expenseEntryError,setExpenseEntryError]=useState<{scopeKey:string; message:string}|null>(null);
  const openingExpenseRequest=useRef<AbortController|null>(null);
  const [expenseEditorScope,setExpenseEditorScope]=useState("");
  const currentExpenseScope=useRef("");
  const editingExpense = useRef<{ id: string; organizationId: string; updatedAt: string; items: ReadonlyMap<string, string> } | null>(null);
  const [formBaseline, setFormBaseline] = useState("");
  const editingPeriod = useRef<{id:string;organizationId:string;projectId:string;periodStart:string;updatedAt:string;amounts:Partial<PeriodDraft>;forecastToComplete:string} | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [pendingFinanceConfirmation,setPendingFinanceConfirmation]=useState<PendingFinanceConfirmation|null>(null);
  const pendingFinanceDiscard=useP6CanonicalDirtyGuard(Boolean(financeForm&&pendingFinanceConfirmation),saving);
  const data = query.data;
  const organizationId = String(data?.organization.id??"");
  const writePermission = useQuery({
   queryKey:["finance-write",organizationId],
   queryFn:()=>readFinanceWrite(organizationId),
   enabled:mode!=="overview"&&Boolean(organizationId),
   retry:false,staleTime:0,
  });
  const activeFinanceScope=Boolean(organizationId && active?.id===organizationId && allowedModules.includes("finance"));
  const expenseScopeKey=activeFinanceScope&&expenseActorId?organizationId+":"+expenseActorId:"";
  const expenseSaveNeedsReview=Boolean(expenseScopeKey&&expenseEditorScope===expenseScopeKey&&(expenseReadback||pendingExpenseDraft));
  const expenseOpenMessage=expenseEntryError?.scopeKey===expenseScopeKey?expenseEntryError.message:"";
  const expenseToday=new Date().toISOString().slice(0,10);
  const displayedExpenseMonth=monthFilter||monthKey(expenseToday);
  const monthlyDraftKey=["finance-personal-expense-draft",expenseScopeKey,displayedExpenseMonth] as const;
  const expenseWorkflowScope=expenseScopeKey&&expenseActorId?{organizationId,actorId:expenseActorId,
    month:displayedExpenseMonth,language:language==="EN"?"EN" as const:"FR" as const}:null;
  const monthlyExpenseDraft=useQuery({
    queryKey:monthlyDraftKey,
    queryFn:({signal})=>getExpenseDraft({organizationId,month:displayedExpenseMonth+"-01"},signal),
    enabled:expensesOnly&&Boolean(expenseScopeKey),retry:false,staleTime:0,
  });
  const monthlyDraftSource=!monthlyExpenseDraft.isError&&expenseScopeKey?monthlyExpenseDraft.data:undefined;
  const monthlyAtomicDraft=monthlyDraftSource?.kind==='atomic'?monthlyDraftSource.snapshot:null;
  useEffect(()=>{
    currentExpenseScope.current=expenseScopeKey;
    return ()=>{openingExpenseRequest.current?.abort();};
  },[expenseScopeKey]);
  const exportAuthority=useQuery({
    queryKey:["finance-artifact-authority",organizationId,mode],
    queryFn:()=>requestFinanceArtifactAuthority(orgId,mode),
    enabled:activeFinanceScope,retry:false,staleTime:0,
  });
  const collectionPaymentAuthority=useQuery({
    queryKey:["finance-collection-payment-authority",organizationId],
    queryFn:()=>requestFinanceCollectionPaymentAuthority(orgId),
    enabled:activeFinanceScope&&(isBilling||collectionMode),retry:false,staleTime:0,
  });
  async function authorizeArtifact(action:"read"|"export") {
   try{
    const decision=activeFinanceScope?await requestFinanceArtifactAuthority(orgId,mode,action):null;
    if (!decision || !decision.canRead || (action==="export"&&!decision.canExport)) {
      throw new Error(language==="EN"?"This action is not allowed in the current Finance scope.":"Cette action est interdite sur ce périmètre Finance.");
    }
   }catch{
    throw new Error(language==="EN"?"Finance permissions could not authorize this action in the current scope.":"Les droits Finance n’ont pas permis d’autoriser cette action dans le périmètre courant.");
   }
  }
  const canWrite=expensesOnly
    ? Boolean(activeFinanceScope&&!expenseSaveNeedsReview&&!monthlyExpenseDraft.isFetching&&(
      monthlyDraftSource?.kind==='legacy'?writePermission.data===true:monthlyAtomicDraft?.canWrite===true))
    : mode!=="overview"&&writePermission.data===true;
  const canPrepareCollectionPayment=canWrite&&collectionPaymentAuthority.data===true&&!collectionPaymentAuthority.error;
  const projects: FinanceProject[] = data?.projects ?? emptyProjects;
  const projectMap = useMemo(() => new Map(projects.map(row => [row.id, row])), [projects]);
  const focusedProject = projectMap.get(projectFilter);
  const itemMap = useMemo(() => {
    const map = new Map<string, ExpenseItem[]>();
    for (const item of data?.items ?? []) {
      const current=map.get(item.report_id);
      if (current) current.push(item);
      else map.set(item.report_id, [item]);
    }
    if (monthlyAtomicDraft?.report) map.set(monthlyAtomicDraft.report.id,monthlyAtomicDraft.lines);
    return map;
  }, [data?.items,monthlyAtomicDraft]);

  const periods = useMemo<RegisterRow[]>(() => (data?.periods ?? []).map(row => {
    const project = projectMap.get(row.project_id);
    const economics=financePeriodEconomics(row);
    const forecast=financePeriodForecast(row);
    const cashOutflow=financePeriodCashOutflow(row);
    const netCash=financePeriodNetCash(row);
    const receivable=financeReceivable(row);
    const {outstanding,dueDate:receivableDueDate}=receivable;
    const {status:receivableStatus,dueState:receivableDueState}=financeReceivableStatus(receivable,row.collection_status,asOf);
    const receivableLabels=getFinanceCollectionsCopy(language==='EN'?'EN':'FR');
    const statusKey = mode === "billing" || mode === "collections"
      ? receivableStatus===receivableDueState?receivableDueState:receivableStatus
      : mode === "cash" ? netCash===null?"unavailable":netCash<0?"deficit":netCash>0?"surplus":"balanced"
        : economics.marginRate===null?"margin_unavailable":economics.marginRate<10?"critical":economics.marginRate<20?"watch":"controlled";
    const status = mode === "billing" || mode === "collections"
     ? receivableStatus===receivableDueState?receivableLabels.dueState[receivableDueState]:receivableLabels.statuses[receivableStatus]
     : mode === "cash" ? cashCopy.status[netCash===null?"unavailable":netCash<0?"deficit":netCash>0?"surplus":"balanced"]
       : economics.marginRate===null ? valuationCopy.status.unavailable : economics.marginRate < 10 ? valuationCopy.status.critical : economics.marginRate < 20 ? valuationCopy.status.watch : valuationCopy.status.controlled;
    return {
      kind: "period", id: row.id, project_id: row.project_id,
      currency:financeCollectionCurrencyCode(project?.currency),
      displayCode: project?.code || valuationCopy.columns.project, displayName: project?.name || project?.title || valuationCopy.columns.project,
      displayDate: row.period_start, displayStatus: status, displayStatusKey:statusKey,
      period: { ...row, totalCost:economics.costs, cashOutflow, marginAmount:economics.margin, marginRate:economics.marginRate, outstanding, receivableAge:financeReceivableAgeDetail(row,asOf), receivableDueDate, receivableDueState, netCash, etc:forecast.etc, eac:forecast.eac },
    };
  }), [asOf,cashCopy,data?.periods,language,mode,projectMap,valuationCopy.columns.project,valuationCopy.status]);
  const storedExpenseReports=data?.reports;
  const personalExpenseReport=monthlyAtomicDraft?.report;
  const expenseReports=useMemo<ExpenseReport[]>(()=>{
    if (!personalExpenseReport) return storedExpenseReports??[];
    return [personalExpenseReport,...(storedExpenseReports??[]).filter(row=>row.id!==personalExpenseReport.id)];
  },[storedExpenseReports,personalExpenseReport]);
  const expenses = useMemo<RegisterRow[]>(() => expenseReports.map(row => ({
    kind: "expense", id: row.id, project_id: row.project_id,
    currency:financeCollectionCurrencyCode(projectMap.get(row.project_id ?? "")?.currency),
    displayCode: row.report_number, displayName: row.employee_name, displayDate: row.expense_month,
    displayStatus: keyedLabel(expenseCopy.editor.statuses,row.status)??row.status, displayStatusKey:row.status,
    expense: { ...row, projectCode: projectMap.get(row.project_id ?? "")?.code||expenseCopy.register.outsideProject, itemCount: itemMap.get(row.id)?.length || 0,
      reconciliation:financeExpenseReconciliation(row,itemMap.get(row.id) ?? []) },
  })), [expenseReports, expenseCopy, itemMap, projectMap]);
  const sourceRows = mode === "expenses" ? expenses : periods;
  const matchesRequestedInvoice=(row:RegisterRow)=>!requestedInvoice||row.kind==='period'&&financeInvoiceScopeMatches(requestedInvoice,{
    id:row.id,projectId:row.project_id,periodStart:row.period.period_start,reference:row.period.invoice_reference,
  });
  const scopedSourceRows=sourceRows.filter(row=>matchesRequestedInvoice(row)&&(!requestedProject||row.project_id===requestedProject.id)
    &&(!yearFilter||txt(row.displayDate).startsWith(yearFilter)));
  const clientIdOf=(row:RegisterRow)=>data?.clients.get(row.project_id??"")?.key??"";
  const clientOf=(row:RegisterRow)=>data?.clients.get(row.project_id??"")?.label??txt(row.expense?.client_name||row.period?.client_name||projectMap.get(row.project_id??"")?.client_name);
  const clients=[...new Map(sourceRows.flatMap(row=>{
    const client=data?.clients.get(row.project_id??"");
    return client?[[client.key,client.label] as const]:[];
  })).entries()].sort(([,left],[,right])=>left.localeCompare(right,collectionsLocale));
  const effectiveClientFilter=financeClientFilterValue(clientFilter,clients.map(([key])=>key));
  const valuationCurrencies=isValuation?[...new Set(sourceRows.map(row=>row.currency??"unknown"))].sort():[];
  const months=[...new Set(sourceRows.map(row=>monthKey(row.displayDate)).filter(month=>/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)))].sort().reverse();
  const collectionAlertRow=(row:RegisterRow)=>row.kind==='period'?{
    outstanding:row.period.outstanding,dueDate:row.period.receivableDueDate,
    owner:row.period.collection_owner_name,nextReminder:row.period.next_reminder_date,
    forecastCollectionDate:row.period.forecast_collection_date,
    status:row.period.collection_status,
    outstandingAmount:row.period.outstanding_amount,invoiced:row.period.invoiced_amount,collected:row.period.collected_amount,
    invoiceReference:row.period.invoice_reference,comment:row.period.comment,disputeReason:row.period.dispute_reason,
  }:null;
  const recordRequest=readFinanceRecordRequest(searchParams);
  const requestedSelected=scopedSourceRows.find(row=>row.id===recordRequest?.id)??null;
  const cashReceiptRequestActive=isCash&&inOperations&&tab==='pilotage'&&workspace.finance_cash_check===financeCashReceiptCheck;
  const requestedSelectedReceivable=requestedSelected?collectionAlertRow(requestedSelected):null;
  const requestedSelectedReconciliation=requestedSelectedReceivable?financeReceivableReconciliation(requestedSelectedReceivable):null;
  const cashReceiptExitState=cashReceiptRequestActive&&requestedSelectedReconciliation
    ?requestedSelectedReconciliation.state==='complete'?'aligned':requestedSelectedReconciliation.state==='partial'?'unverifiable':null:null;
  const recordOutsideCashReceiptSlice=Boolean(cashReceiptExitState);
  const selected=recordOutsideCashReceiptSlice?null:requestedSelected;
  const recordUnavailable=Boolean(recordRequest&&!selected&&!recordOutsideCashReceiptSlice);
  const setSelected=(row:RegisterRow|null)=>setWorkspace({finance_record:row?.id??""});
  const years: string[] = [...new Set<string>(sourceRows.map(row => txt(row.displayDate).slice(0, 4)).filter(Boolean))].sort().reverse();
  const statuses=[...new Map(sourceRows.flatMap(row=>row.displayStatusKey&&row.displayStatus?[[row.displayStatusKey,row.displayStatus] as const]:[])).entries()]
    .map(([key,label])=>({key,label})).sort((a,b)=>a.label.localeCompare(b.label,collectionsLocale));
  const requestedStatusKnown=isCash?Object.hasOwn(cashCopy.status,requestedStatusFilter)
    :(collectionMode||isBilling)?Object.hasOwn(collectionsCopy.statuses,requestedStatusFilter)
      ||requestedStatusFilter!=='column'&&Object.hasOwn(collectionsCopy.dueState,requestedStatusFilter)
      :statuses.some(status=>status.key===requestedStatusFilter);
  const statusFilter=requestedStatusKnown?requestedStatusFilter:"";
  const missingStatusLabel=statusFilter&&!statuses.some(status=>status.key===statusFilter)
    ?isCash?keyedLabel(cashCopy.status,statusFilter)
      :keyedLabel(collectionsCopy.statuses,statusFilter)??keyedLabel(collectionsCopy.dueState,statusFilter)
    :null;
  const statusOptions=missingStatusLabel?[...statuses,{key:statusFilter,label:missingStatusLabel}]
    .sort((a,b)=>a.label.localeCompare(b.label,collectionsLocale)):statuses;
  const unfilteredPerformance = !(effectiveClientFilter || requestedInvoice || search || statusFilter || currencyFilter ||
    Object.values(columnFilters).some(values => values.length));
  const matchesNonDateFilters = (row: RegisterRow) => {
    const searchText = [
      row.displayCode,row.displayName,row.displayStatus,row.expense?.client_name,row.period?.client_name,
      row.period?.invoice_reference,row.period?.collection_owner_name,row.period?.next_reminder_date,
      row.period?.dispute_reason,row.period?.comment,clientOf(row),
    ].map(txt).join(" ").toLocaleLowerCase("fr");
    return (!search || searchText.includes(search.toLocaleLowerCase("fr")))&&(!statusFilter||row.displayStatusKey===statusFilter)
      &&(!effectiveClientFilter||clientIdOf(row)===effectiveClientFilter)
      &&(!currencyFilter||(row.currency??"unknown")===currencyFilter);
  };
  const filtered = scopedSourceRows.filter(row => matchesNonDateFilters(row) && (!monthFilter||monthKey(row.displayDate)===monthFilter));

  const invoiceRegister = language === "EN" ? {
    number: "Invoice number", status: "Invoice status", bdf: "Billing request number", bl: "Delivery note number",
    project: "Project number", projectTitle: "Project title", client: "Customer", net: "Amount excluding tax",
    gross: "Amount including tax", issued: "Issue date", sent: "Sent date", due: "Due date", paid: "Payment date",
    collected: "Collected amount", outstanding: "Outstanding amount", comment: "Comment",
    recorded: "Recorded invoiced amount", collection: "Collection status", missing: "—",
    title: "Invoice register", periodDetail: "Recorded Finance period data",
    legend: "The source records project-period entries. A dash means the field is unavailable from that source. The recorded invoiced amount has no confirmed tax basis. Collection status and the expected collection date are separate from invoice status and actual payment.",
  } : {
    number: "N° facture", status: "Statut de la facture", bdf: "N° BdF", bl: "N° BL",
    project: "N° projet", projectTitle: "Titre du projet", client: "Client", net: "Montant HT",
    gross: "Montant TTC", issued: "Date d’émission", sent: "Date d’envoi", due: "Date d’échéance", paid: "Date de paiement",
    collected: "Montant encaissé", outstanding: "Reste dû", comment: "Commentaire",
    recorded: "Montant facturé enregistré", collection: "Statut du recouvrement", missing: "—",
    title: "Registre des factures", periodDetail: "Données de la période Finance",
    legend: "La source contient des lignes par projet et par période. Un tiret indique un champ indisponible dans cette source. La base HT ou TTC du montant facturé enregistré reste à confirmer. Le statut du recouvrement et la date d’encaissement prévue sont distincts du statut de la facture et du paiement réel.",
  };
  const columns: Array<{ key: string; label: string; value: (row: RegisterRow) => string | number; unavailable?: boolean }> = inInvoices ? [
    {key:"invoice",label:invoiceRegister.number,value:row=>row.period?.invoice_reference?.trim()||invoiceRegister.missing},
    {key:"invoiceStatus",label:invoiceRegister.status,value:()=>invoiceRegister.missing,unavailable:true},
    {key:"billingRequest",label:invoiceRegister.bdf,value:()=>invoiceRegister.missing,unavailable:true},
    {key:"deliveryNote",label:invoiceRegister.bl,value:()=>invoiceRegister.missing,unavailable:true},
    {key:"project",label:invoiceRegister.project,value:row=>txt(projectMap.get(row.project_id??"")?.code)||invoiceRegister.missing},
    {key:"projectTitle",label:invoiceRegister.projectTitle,value:row=>txt(projectMap.get(row.project_id??"")?.name||projectMap.get(row.project_id??"")?.title)||invoiceRegister.missing},
    {key:"client",label:invoiceRegister.client,value:row=>clientOf(row)||invoiceRegister.missing},
    {key:"invoiceNet",label:invoiceRegister.net,value:()=>invoiceRegister.missing,unavailable:true},
    {key:"invoiceGross",label:invoiceRegister.gross,value:()=>invoiceRegister.missing,unavailable:true},
    {key:"invoiceDate",label:invoiceRegister.issued,value:row=>collectionDate(row.period?.invoice_date)},
    {key:"invoiceSent",label:invoiceRegister.sent,value:()=>invoiceRegister.missing,unavailable:true},
    {key:"due",label:invoiceRegister.due,value:row=>collectionDate(row.period?.invoice_due_date)},
    {key:"paymentDate",label:invoiceRegister.paid,value:()=>invoiceRegister.missing,unavailable:true},
    {key:"collected",label:invoiceRegister.collected,value:row=>collectionMoney(row.period?.collected_amount,row.currency)},
    {key:"outstanding",label:invoiceRegister.outstanding,value:row=>collectionMoney(row.period?.outstanding,row.currency)},
    {key:"comment",label:invoiceRegister.comment,value:row=>txt(row.period?.comment)||invoiceRegister.missing},
  ] : inCutOff ? [
    {key:"project",label:valuationCopy.columns.project,value:row=>row.displayCode},
    {key:"period",label:valuationCopy.columns.period,value:row=>collectionMonth(row.period?.period_start)},
    {key:"recognised",label:cutOff.recognised,value:row=>collectionMoney(row.period?.production_amount,row.currency)},
    {key:"invoiced",label:cutOff.invoiced,value:row=>collectionMoney(row.period?.invoiced_amount,row.currency)},
    {key:"fae",label:cutOff.fae,value:row=>collectionMoney(row.period?.unbilled_revenue_amount,row.currency)},
    {key:"pca",label:cutOff.pca,value:row=>collectionMoney(row.period?.pca_amount,row.currency)},
    {key:"invoice",label:collectionsCopy.columns.invoice,value:row=>row.period?.invoice_reference||collectionsCopy.values.invoicePending},
  ] : inForecast ? [
    {key:"project",label:valuationCopy.columns.project,value:row=>row.displayCode},
    {key:"period",label:valuationCopy.columns.period,value:row=>collectionMonth(row.period?.period_start)},
    {key:"baseline",label:workflowCopy.baseline,value:row=>collectionMoney(row.period?.baseline_budget,row.currency)},
    {key:"costs",label:valuationCopy.columns.costs,value:row=>collectionMoney(row.period?.totalCost,row.currency)},
    {key:"predictedCosts",label:workflowCopy.predictedCosts,value:row=>collectionMoney(row.period?.forecast_cost_amount,row.currency)},
    {key:"costVariance",label:workflowCopy.periodVariance,value:row=>collectionMoney(delta(row.period?.totalCost,row.period?.forecast_cost_amount),row.currency)},
    {key:"etc",label:valuationCopy.columns.etc,value:row=>collectionMoney(row.period?.etc,row.currency)},
    {key:"eac",label:valuationCopy.columns.eac,value:row=>collectionMoney(row.period?.eac,row.currency)},
  ] : mode === "expenses" ? [
    {key:'code',label:expenseCopy.register.code,value:row=>row.expense?.report_number||'—'},
    {key:'employee',label:expenseCopy.register.employee,value:row=>row.expense?.employee_name||'—'},
    {key:'period',label:expenseCopy.register.period,value:row=>collectionMonth(row.expense?.expense_month)},
    {key:'project',label:expenseCopy.register.project,value:row=>row.expense?.projectCode??'—'},
    {key:'lines',label:expenseCopy.register.lines,value:row=>formatP6Number(row.expense?.itemCount??null,{locale:collectionsLocale,fallback:'—'})},
    {key:'amount',label:expenseCopy.register.amount,value:row=>expenseMoney(row.expense?financeExpenseDeclaredAmounts(row.expense.reconciliation).total:null)},
    {key:'control',label:expenseCopy.control,value:row=>row.expense?expenseCopy.states[row.expense.reconciliation.state]:'—'},
    {key:'status',label:expenseCopy.register.status,value:row=>row.displayStatus},
  ] : mode === "collections" ? [
    ...(inAging?[
      {key:"overdueDays",label:agingEvidence.days,value:(row:RegisterRow)=>formatP6Number(row.period?.receivableAge.overdueDays,{locale:collectionsLocale,fallback:"—"})},
      {key:"balanceSource",label:agingEvidence.source,value:(row:RegisterRow)=>row.period?agingEvidence.sources[row.period.receivableAge.balanceSource]:"—"},
    ]:[]),
    { key: "project", label: collectionsCopy.columns.project, value: row => row.displayCode },
    { key: "invoice", label: collectionsCopy.columns.invoice, value: row => row.period?.invoice_reference || collectionsCopy.values.invoicePending },
    { key: "outstanding", label: collectionsCopy.columns.outstanding, value: row => collectionMoney(row.period?.outstanding,row.currency) },
    { key: "due", label: collectionsCopy.columns.due, value: row => collectionDate(row.period?.receivableDueDate) },
    { key: "expectedCollection", label: collectionsCopy.columns.expectedCollection, value: row => collectionDate(row.period?.forecast_collection_date) },
    { key: "dueState", label: collectionsCopy.dueState.column, value: row => row.period?collectionsCopy.dueState[row.period.receivableDueState]:"—" },
    { key: "status", label: collectionsCopy.columns.status, value: row => row.displayStatus },
    { key: "owner", label: collectionsCopy.columns.owner, value: row => row.period?.collection_owner_name || "—" },
    { key: "reminder", label: collectionsCopy.columns.reminder, value: row => collectionDate(row.period?.next_reminder_date) },
  ] : mode === "billing" ? [
    { key: "project", label: collectionsCopy.columns.project, value: row => row.displayCode },
    { key: "period", label: collectionsCopy.register.period, value: row => collectionMonth(row.period?.period_start) },
    { key: "forecast", label: billingCopy.forecast, value: row => collectionMoney(row.period?.forecast_invoice_amount,row.currency) },
    { key: "invoice", label: collectionsCopy.columns.invoice, value: row => row.period?.invoice_reference || collectionsCopy.values.invoicePending },
    { key: "invoiced", label: collectionsCopy.analysis.invoiced, value: row => collectionMoney(row.period?.invoiced_amount,row.currency) },
    { key: "variance", label: billingCopy.variance, value: row => collectionMoney(delta(row.period?.invoiced_amount,row.period?.forecast_invoice_amount),row.currency) },
    { key: "collected", label: collectionsCopy.kpis.collected, value: row => collectionMoney(row.period?.collected_amount,row.currency) },
    { key: "outstanding", label: collectionsCopy.columns.outstanding, value: row => collectionMoney(row.period?.outstanding,row.currency) },
    { key: "due", label: collectionsCopy.columns.due, value: row => collectionDate(row.period?.receivableDueDate) },
    { key: "expectedCollection", label: collectionsCopy.columns.expectedCollection, value: row => collectionDate(row.period?.forecast_collection_date) },
    { key: "dueState", label: collectionsCopy.dueState.column, value: row => row.period?collectionsCopy.dueState[row.period.receivableDueState]:"—" },
    { key: "status", label: collectionsCopy.columns.status, value: row => row.displayStatus },
  ] : mode === "cash" ? [
    {key:"project",label:collectionsCopy.columns.project,value:row=>row.displayCode},
    {key:"period",label:collectionsCopy.register.period,value:row=>collectionMonth(row.period?.period_start)},
    {key:"collected",label:cashCopy.collected,value:row=>collectionMoney(row.period?.collected_amount,row.currency)},
    {key:"outflow",label:cashCopy.outflow,value:row=>collectionMoney(row.period?.cashOutflow,row.currency)},
    {key:"net",label:cashCopy.net,value:row=>collectionMoney(row.period?.netCash,row.currency)},
    {key:"status",label:collectionsCopy.columns.status,value:row=>row.displayStatus},
  ] : [
    {key: "project", label: valuationCopy.columns.project, value: row => row.displayCode},
    {key: "period", label: valuationCopy.columns.period, value: row => collectionMonth(row.period?.period_start)},
    {key: "production", label: valuationCopy.columns.production, value: row => collectionMoney(row.period?.production_amount,row.currency)},
    ...(mode === "overview" ? [
      {key: "invoiced", label: collectionsCopy.analysis.invoiced, value: (row: RegisterRow) => collectionMoney(row.period?.invoiced_amount,row.currency)},
      {key: "collected", label: collectionsCopy.kpis.collected, value: (row: RegisterRow) => collectionMoney(row.period?.collected_amount,row.currency)},
    ] : []),
    {key: "fae", label: cutOff.fae, value: row => collectionMoney(row.period?.unbilled_revenue_amount,row.currency)},
    {key: "pca", label: cutOff.pca, value: row => collectionMoney(row.period?.pca_amount,row.currency)},
    {key: "costs", label: valuationCopy.columns.costs, value: row => collectionMoney(row.period?.totalCost,row.currency)},
    {key: "margin", label: valuationCopy.columns.margin, value: row => collectionMoney(row.period?.marginAmount,row.currency)},
    {key: "rate", label: valuationCopy.columns.marginRate, value: row => valuationPercent(row.period?.marginRate)},
    {key: "etc", label: valuationCopy.columns.etc, value: row => collectionMoney(row.period?.etc,row.currency)},
    {key: "eac", label: valuationCopy.columns.eac, value: row => collectionMoney(row.period?.eac,row.currency)},
    {key: "status", label: valuationCopy.columns.status, value: row => row.displayStatus},
  ];
  const invoicePeriodDetails: typeof columns = [
    {key:"invoiced",label:invoiceRegister.recorded,value:row=>collectionMoney(row.period?.invoiced_amount,row.currency)},
    {key:"period",label:collectionsCopy.register.period,value:row=>collectionMonth(row.period?.period_start)},
    {key:"forecast",label:billingCopy.forecast,value:row=>collectionMoney(row.period?.forecast_invoice_amount,row.currency)},
    {key:"variance",label:billingCopy.variance,value:row=>collectionMoney(delta(row.period?.invoiced_amount,row.period?.forecast_invoice_amount),row.currency)},
    {key:"expectedCollection",label:collectionsCopy.columns.expectedCollection,value:row=>collectionDate(row.period?.forecast_collection_date)},
    {key:"dueState",label:collectionsCopy.dueState.column,value:row=>row.period?collectionsCopy.dueState[row.period.receivableDueState]:invoiceRegister.missing},
    {key:"status",label:invoiceRegister.collection,value:row=>row.displayStatus},
  ];
  const registerDatesAndCounts: Partial<Record<string,GoldenColumn<RegisterRow>['value']>> = {
    period:row=>row.displayDate, due:row=>inInvoices?row.period?.invoice_due_date:row.period?.receivableDueDate,
    invoiceDate:row=>row.period?.invoice_date, reminder:row=>row.period?.next_reminder_date,
    expectedCollection:row=>row.period?.forecast_collection_date, lines:row=>row.expense?.itemCount,
    rate:row=>row.period?.marginRate, overdueDays:row=>row.period?.receivableAge.overdueDays,
  };
  const registerAmounts: Partial<Record<string,GoldenColumn<RegisterRow>['value']>> = {
    amount:row=>row.expense?financeExpenseDeclaredAmounts(row.expense.reconciliation).total:null,
    outstanding:row=>row.period?.outstanding, forecast:row=>p6MeasuredNumber(row.period?.forecast_invoice_amount),
    invoiced:row=>p6MeasuredNumber(row.period?.invoiced_amount), collected:row=>p6MeasuredNumber(row.period?.collected_amount),
    variance:row=>delta(row.period?.invoiced_amount,row.period?.forecast_invoice_amount),
    outflow:row=>row.period?.cashOutflow, net:row=>row.period?.netCash, production:row=>p6MeasuredNumber(row.period?.production_amount),
    costs:row=>row.period?.totalCost, margin:row=>row.period?.marginAmount, etc:row=>row.period?.etc, eac:row=>row.period?.eac,
    recognised:row=>p6MeasuredNumber(row.period?.production_amount),
    fae:row=>p6MeasuredNumber(row.period?.unbilled_revenue_amount), pca:row=>p6MeasuredNumber(row.period?.pca_amount),
    baseline:row=>p6MeasuredNumber(row.period?.baseline_budget), predictedCosts:row=>p6MeasuredNumber(row.period?.forecast_cost_amount),
    costVariance:row=>delta(row.period?.totalCost,row.period?.forecast_cost_amount),
  };
  function registerFilterValue(column:typeof columns[number],row:RegisterRow) {
    if (column.key === 'status') return row.displayStatusKey;
    if (column.key === 'dueState') return row.period?.receivableDueState??'';
    if (column.key === 'balanceSource') return row.period?.receivableAge.balanceSource??'';
    if (column.key === 'control') return row.expense?.reconciliation.state??'';
    const measuredAmount=registerAmounts[column.key];
    if (measuredAmount) {
      const currency=row.kind==='expense'?'EUR':row.currency;
      return JSON.stringify([currency,measuredAmount(row)??null]);
    }
    const canonicalValue=registerDatesAndCounts[column.key]??column.value;
    return txt(canonicalValue(row));
  }
  const registerRows = filtered.filter(row => columns.every(column => !columnFilters[column.key]?.length
    || columnFilters[column.key].includes(registerFilterValue(column,row))));
  const valuationAlert=isValuation&&inOperations&&tab==='pilotage'?readFinanceValuationAlert(workspace.finance_alert):null;
  const valuationPeriods=isValuation?registerRows.flatMap(row=>row.kind==='period'?[row]:[]):[];
  const scopedRows=valuationAlert?valuationPeriods.filter(row=>financeValuationAlertStatus(row.period,valuationAlert)===true):registerRows;
  const matchesCollectionAlert = (row:RegisterRow,alert:FinanceReceivableAlert) => {
    const source=collectionAlertRow(row);
    return Boolean(source&&financeReceivableRegisterAlertMatches(source,alert,asOf));
  };
  const followUpSummary=financeCollectionFollowUpSummary(scopedRows.flatMap(row=>{
    const source=collectionAlertRow(row);return source?[source]:[];
  }),asOf);
  const followUpCoverage=financeCollectionFollowUpCoverage(scopedRows.flatMap(row=>{
    const source=collectionAlertRow(row);return source?[source]:[];
  }),asOf);
  const followUpCoverageObserved=followUpCoverage.state==='empty'?collectionsCopy.followupCoverage.empty
    :followUpCoverage.state==='partial'?collectionsCopy.followupCoverage.partial(followUpCoverage.ready,followUpCoverage.candidate,followUpCoverage.unavailable)
      :collectionsCopy.followupCoverage.observed(followUpCoverage.ready,followUpCoverage.candidate,
        formatP6Percent(followUpCoverage.coverage,{locale:collectionsLocale,precision:1,fallback:collectionsCopy.values.unavailable}));
  const promiseSummary=financeCollectionPromiseSummary(scopedRows.flatMap(row=>{
    const source=collectionAlertRow(row);return source?[source]:[];
  }),asOf);
  const reconciliationSummary=financeReceivableReconciliationSummary(scopedRows.flatMap(row=>{
    const source=collectionAlertRow(row);return source?[source]:[];
  }));
  const cashCheckActive=isCash&&inOperations&&tab==="pilotage"&&workspace.finance_cash_check===financeCashReconciliation;
  const cashReceiptCheckActive=cashReceiptRequestActive;
  const cashReconciliationRows=isCash?scopedRows.filter(row=>row.kind==="period"&&financeCashOutflowNeedsReconciliation(row.period)):[];
  const cashReceiptReconciliationRows=isCash?scopedRows.filter(row=>{
    const source=collectionAlertRow(row);return Boolean(source&&financeReceivableNeedsReconciliation(source));
  }):[];
  const agingPeriods=inAging?scopedRows.flatMap(row=>row.kind==="period"?[row.period]:[]):[];
  const aging=inAging?summarizeFinanceReceivableAge(agingPeriods,asOf):null;
  const businessRows = scopedRows.filter(row=>{
    const period=row.period;
    if(section==="billing-invoices") return Boolean(period?.invoice_reference || period?.invoice_date);
    if(section==="cash-projection") return Boolean(period?.forecast_collection_date || (p6MeasuredNumber(period?.forecast_invoice_amount)??0)>0);
    if(section==="cash-schedule") return Boolean(period?.receivableDueDate || period?.forecast_collection_date);
    if(section==="follow-ups") return Boolean(period && (period.outstanding??0)>0);
    return true;
  });
  const visible = cashCheckActive?cashReconciliationRows:cashReceiptCheckActive?cashReceiptReconciliationRows:collectionAlert?scopedRows.filter(row=>matchesCollectionAlert(row,collectionAlert))
    :aging?scopedRows.filter(row=>{
      const band=row.kind==="period"?row.period.receivableAge.band:null;
      return band!==null&&(!ageBand||band===ageBand);
    }):businessRows;
  const currencyCoverage=financeCollectionCurrencyCoverage(visible.flatMap(row=>row.kind==='period'?[row.currency]:[]));
  const consolidatedCurrency=currencyCoverage.state==='single'?currencyCoverage.currency:null;
  const consolidatedMoney=(value:unknown)=>collectionMoney(value,consolidatedCurrency);
  const currencyCoverageLabel=currencyCoverageText(currencyCoverage);
  const expenseSummary = mode === "expenses" ? summarizeFinanceExpenses(visible.flatMap(row => row.kind === "expense" ? [{
    month: monthKey(row.expense.expense_month), status: txt(row.expense.status), paidAt: 'paid_at' in row.expense ? row.expense.paid_at : null,
    ...financeExpenseDeclaredAmounts(row.expense.reconciliation),
  }] : [])) : null;
  const expenseReviewRows=mode==='expenses'?visible.filter(row=>row.kind==='expense'&&row.expense.reconciliation.state!=='reconciled'):[];
  const expenseReconciliationSummary=mode==='expenses'?summarizeFinanceExpenseReconciliations(visible.flatMap(row=>row.kind==='expense'?[row.expense.reconciliation]:[])):null;
  const exportColumns: ExportColumn<RegisterRow>[] = columns.map((column) => ({ key: column.key, label: column.label, value: column.value }));
  const financeSummary = summarizeFinancePeriods(visible.flatMap(row => row.kind === "period" ? [row.period] : []),asOf);
  const totals = financeSummary.totals;
  const marginRate = financialMarginRate(totals.production, totals.costs);
  const monthly = financeSummary.months.map(row => ({...row, month: collectionMonth(row.key+"-01")}));
  const legacyCutOff = !workspace.finance_section && inOperations && tab === "analyses" && (mode === "overview" || isValuation);
  const showClosureReview = inCutOff && (tab === "summary" || tab === "alerts") || legacyCutOff;
  const showCashCoverage = inOperations && (tab === "pilotage" || tab === "summary") && (isCash || mode === "overview");
  const cashReceiptsView = isCash && section === 'cash-projection' ? 'forecast'
    : isCash && section === 'cash-schedule' ? 'schedule' : undefined;
  const reimbursementPeriod = cashReceiptsView==="schedule"&&activeFinanceScope&&
    !projectFilter&&!clientFilter&&(!currencyFilter||currencyFilter==="EUR")&&!statusFilter
    ? treasuryReimbursementPeriod(asOf,yearFilter,monthFilter):null;
  const showClosure = showClosureReview || showCashCoverage || Boolean(cashReceiptsView);
  const productionReference = (inProduction && tab === "summary" || inPerformanceSummary)
    ? financeProductionReferenceMonth(asOf, monthFilter || (yearFilter && yearFilter !== asOf.slice(0, 4) ? yearFilter + "-12" : ""))
    : null;
  const productionScope = productionReference ? periods.filter(row => matchesRequestedInvoice(row) &&
    (!requestedProject || row.project_id === requestedProject.id) && matchesNonDateFilters(row) &&
    columns.every(column => column.key === "period" || !columnFilters[column.key]?.length ||
      columnFilters[column.key].includes(registerFilterValue(column,row)))) : [];
  const productionProjects = [...new Set(productionScope.flatMap(row=>row.project_id?[row.project_id]:[]))]
    .map(id=>({id,startDate:projectMap.get(id)?.start_date??null}));
  const productionWindows = productionReference ? financeProductionWindows(
    productionScope.flatMap(row=>row.kind==="period"&&row.project_id?[{projectId:row.project_id,period:row.period,currency:row.currency}]:[]),
    productionProjects, productionReference, requestedProject?.id??null,
  ) : [];
  const closureRows = showClosure ? (cashReceiptsView ? scopedRows : visible).flatMap(toClosureSourceRow) : [];
  // Only the date window is widened. Projects and currencies come from the active result set.
  const closureProjectCurrencies = new Set(closureRows.map(row => JSON.stringify([row.projectId, row.currency])));
  const closureContextRows = showCashCoverage || cashReceiptsView ? periods.flatMap(toClosureSourceRow) : showClosureReview ? periods.filter(row =>
    closureProjectCurrencies.has(JSON.stringify([row.project_id, row.currency]))
    && matchesRequestedInvoice(row) && matchesNonDateFilters(row)
    && columns.every(column => column.key === "period" || !columnFilters[column.key]?.length
      || columnFilters[column.key].includes(registerFilterValue(column,row)))
  ).flatMap(toClosureSourceRow) : [];
  const filtersActive = Boolean(search || requestedInvoice || projectFilter || yearFilter || monthFilter || clientFilter || currencyFilter || (aging&&ageBand) || statusFilter || columns.some(column=>columnFilters[column.key]?.length));

  function resetFilters() { setWorkspace({finance_search:"",finance_status:"",finance_project:"",finance_invoice:"",finance_period:"",finance_year:"",finance_month:"",finance_client:"",finance_currency:"",finance_aging:"",finance_alert:"",finance_cash_check:"",finance_record:"",finance_origin:"",finance_report_origin:"",finance_report_project:"",finance_report_filters:"",finance_billing_period:"",finance_billing_filters:"",time_cost_status:"",finance_delivery:""}); setColumnFilters({}); }
  function editFinance(row?: FinancialPeriod,preparedPayment?:PreparedCollectionPayment) {
    if(!canWrite||pendingFinanceConfirmation)return false;
    const project = row ? projectMap.get(row.project_id) : focusedProject ?? projects[0];
    const amountDraft=(value:unknown)=>financeMeasuredDraftValue(row?value:value??0);
    const baselineDraft = { id: row?.id, project_id: row?.project_id || project?.id || "", period: monthKey(row?.period_start) || new Date().toISOString().slice(0, 7), baseline_budget: amountDraft(row?row.baseline_budget:project?.baseline_budget ?? project?.ordered_budget ?? project?.budget_amount), production_amount: amountDraft(row?.production_amount), actual_cost: amountDraft(row?.actual_cost), purchase_amount: amountDraft(row?.purchase_amount), expense_amount: amountDraft(row?.expense_amount), forecast_production_amount: amountDraft(row?.forecast_production_amount), forecast_cost_amount: amountDraft(row?.forecast_cost_amount), forecast_to_complete: row?String(row.forecast_to_complete ?? ""):"", invoiced_amount: amountDraft(row?.invoiced_amount), collected_amount: amountDraft(row?.collected_amount), forecast_invoice_amount: amountDraft(row?.forecast_invoice_amount), payment_terms_days: String(row?.payment_terms_days ?? 30), invoice_reference: row?.invoice_reference || "", invoice_date: row?.invoice_date || "", invoice_due_date: row?.invoice_due_date || "", collection_status: row?.collection_status || "not_due", next_reminder_date: row?.next_reminder_date || "", forecast_collection_date: row?.forecast_collection_date || "", collection_owner_name: row?.collection_owner_name || "", comment: row?.comment || row?.dispute_reason || "" };
    const draft={...baselineDraft,...(preparedPayment?{collected_amount:String(preparedPayment.nextCollected),...(preparedPayment.nextStatus?{collection_status:preparedPayment.nextStatus}:{})}:{})};
    editingPeriod.current = row ? {id:row.id, organizationId:row.organization_id, projectId:row.project_id, periodStart:row.period_start, updatedAt:row.updated_at, amounts:baselineDraft, forecastToComplete:baselineDraft.forecast_to_complete} : null;
    setFormBaseline(JSON.stringify(baselineDraft));
    setPreparedCollectionPayment(preparedPayment??null);
    setFinanceForm(draft);
    setSaveError("");
    return true;
  }
  function hydrateExpenseEditor(row:ExpenseReport|undefined,current:readonly ExpenseItem[],month:string,snapshot?:ExpenseDraftSnapshot) {
    const draft:ExpenseDraft={
      id:row?.id,employee_id:snapshot?.employeeId??row?.employee_id??"",
      employee_name:snapshot?.employeeName??row?.employee_name??"",employee_number:row?.employee_number??"",
      expense_month:month,company_name:(row&&'company_name' in row?row.company_name:null)??data?.organization.name??"",
      agency_name:(row&&'agency_name' in row?row.agency_name:null)??"",
      project_id:row?row.project_id??"":focusedProject?.id??"",client_name:row?.client_name??"",
      billable_to_client:Boolean(row?.billable_to_client),status:row?.status??"draft",
      manager_comment:(row&&'manager_comment' in row?row.manager_comment:null)??"",
      finance_comment:(row&&'finance_comment' in row?row.finance_comment:null)??"",
    };
    const expenseDate=snapshot&&monthKey(expenseToday)!==month?month+"-01":expenseToday;
    const draftLines:ExpenseLine[]=current.length?current.map(line=>({
      editorKey:line.id,id:line.id,currency:line.currency,expense_date:line.expense_date,nature:line.nature,
      justification:line.justification??"",supplier_name:line.supplier_name??"",project_id:line.project_id??"",
      amount_excluding_tax:String(line.amount_excluding_tax??""),vat_amount:String(line.vat_amount??""),
      amount_including_tax:String(line.amount_including_tax??""),receipt_status:line.receipt_status||"missing",
    })):[newLine(expenseDate)];
    editingExpense.current = row ? {
      id: row.id,
      organizationId: row.organization_id,
      updatedAt: row.updated_at,
      items: new Map(current.map(line => [line.id, line.updated_at])),
    } : null;
    setExpenseEditorScope(expenseScopeKey);
    setPendingExpenseDraft(null);
    setExpenseReadback(null);
    setAtomicExpense(snapshot?{snapshot,scopeKey:expenseScopeKey}:null);
    setFormBaseline(JSON.stringify({draft,lines:draftLines}));
    setExpenseForm(draft);
    setLines(draftLines);
    setSaveError("");
  }

  async function editExpense(row?:ExpenseReport,month=monthKey(row?.expense_month)||displayedExpenseMonth,onlyAtomic=false) {
    if (!expenseScopeKey||openingExpenseRequest.current||expenseSaveNeedsReview||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return;
    if (!onlyAtomic&&!canWrite) return;
    const request=new AbortController();
    openingExpenseRequest.current=request;
    setExpenseOpening(true);
    setExpenseEntryError(null);
    setSaveError("");
    const blocked=(message:string)=>expenseForm?setSaveError(message):setExpenseEntryError({scopeKey:expenseScopeKey,message});
    try {
      const source=await getExpenseDraft({organizationId,month:month+"-01"},request.signal);
      if (request.signal.aborted||currentExpenseScope.current!==expenseScopeKey) return;
      if (source.kind==='legacy') {
        if (onlyAtomic||writePermission.data!==true) return blocked(expenseCopy.personal.unavailable);
        hydrateExpenseEditor(row,row?itemMap.get(row.id)??[]:[],month);
        return;
      }
      const {snapshot}=source;
      if (!snapshot.canWrite||(row&&row.id!==snapshot.report?.id)) return blocked(expenseCopy.personal.unavailableDraft);
      hydrateExpenseEditor(snapshot.report??undefined,snapshot.lines,month,snapshot);
    } catch (reason) {
      if (!request.signal.aborted) blocked(reason instanceof ExpenseDraftRpcError&&reason.code==='42501'
        ?expenseCopy.personal.denied:expenseCopy.personal.unavailable);
    } finally {
      if (openingExpenseRequest.current===request) {
        openingExpenseRequest.current=null;
        setExpenseOpening(false);
      }
    }
  }

  function editRegisterRow(row: RegisterRow) {
    if (row.kind === "expense") void editExpense(row.expense);
    else editFinance(row.period);
  }

  async function closeExpense() {
    openingExpenseRequest.current?.abort();
    openingExpenseRequest.current=null;
    setExpenseOpening(false);
    setExpenseForm(null);
    setAtomicExpense(null);
    setExpenseEditorScope("");
    if (pendingExpenseDraft) {
      setPendingExpenseDraft(null);
      void monthlyExpenseDraft.refetch();
    }
    if (expenseReadback && (await query.refetch()).isSuccess) setExpenseReadback(null);
  }
  async function saveFinance() {
    if (saving || pendingFinanceConfirmation || !financeForm || !data) return;
    const organizationId = data.organization.id;
    const {project_id: projectId, period} = financeForm;
    const original = editingPeriod.current;
    if (!projectId || (!original && !projectMap.has(projectId)) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return setSaveError(localizedRegister?collectionsCopy.errors.required:isValuation?valuationCopy.errors.required:"Le projet et le mois sont obligatoires.");
    const forecastToComplete=p6MeasuredNumber(financeForm.forecast_to_complete);
    if((!original||original.forecastToComplete!==financeForm.forecast_to_complete)&&(forecastToComplete===null||forecastToComplete<0))return setSaveError(localizedRegister?collectionsCopy.errors.etc:isValuation?valuationCopy.errors.etc:"Le reste à dépenser (ETC) est obligatoire et ne peut pas être négatif, y compris lorsqu’il vaut zéro.");
    if (original && (original.organizationId !== organizationId || original.projectId !== projectId || monthKey(original.periodStart) !== period || !original.updatedAt)) {
      return setSaveError(localizedRegister?collectionsCopy.errors.immutable:isValuation?valuationCopy.errors.immutable:"Le projet et la période d’une ligne existante sont fixes. Rouvrez la ligne pour continuer.");
    }
    if (!original && financialMonthAlreadyRegistered(data.periods,projectId,period)) {
      return setSaveError(localizedRegister?collectionsCopy.errors.duplicate:isValuation?valuationCopy.errors.duplicate:"Une période existe déjà pour ce projet et ce mois. Ouvrez-la depuis le registre.");
    }
    const {patch:measuredAmounts,invalid}=financeMeasuredDraftPatch(financeForm,original?.amounts);
    if(invalid)return setSaveError(isValuation?valuationCopy.errors.invalidMeasure:language==='EN'
      ?'Enter a valid amount for each changed financial measure. Use zero only when it is measured.'
      :'Renseignez un montant valide pour chaque mesure financière modifiée. Saisissez zéro uniquement si cette valeur est mesurée.');
    const changedDraft=(field:keyof PeriodDraft)=>!original||original.amounts[field]!==financeForm[field];
    const values = { ...measuredAmounts,
      ...(!original||original.forecastToComplete!==financeForm.forecast_to_complete?{forecast_to_complete:forecastToComplete}:{}),
      ...(changedDraft('payment_terms_days')?{payment_terms_days:num(financeForm.payment_terms_days)}:{}),
      ...(changedDraft('invoice_reference')?{invoice_reference:financeForm.invoice_reference||null}:{}),
      ...(changedDraft('invoice_date')?{invoice_date:financeForm.invoice_date||null}:{}),
      ...(changedDraft('invoice_due_date')?{invoice_due_date:financeForm.invoice_due_date||null}:{}),
      ...(changedDraft('collection_status')?{collection_status:financeForm.collection_status}:{}),
      ...(changedDraft('next_reminder_date')?{next_reminder_date:financeForm.next_reminder_date||null}:{}),
      ...(changedDraft('forecast_collection_date')?{forecast_collection_date:financeForm.forecast_collection_date||null}:{}),
      ...(changedDraft('collection_owner_name')?{collection_owner_name:financeForm.collection_owner_name||null}:{}),
      ...(changedDraft('comment')?{dispute_reason:financeForm.comment||null,comment:financeForm.comment||null}:{}),
    };
    const preparedPaymentError=preparedCollectionPayment?financePreparedCollectionPaymentError(preparedCollectionPayment,{
      collected:financeForm.collected_amount,collectionStatus:financeForm.collection_status,
    },Object.keys(values)):null;
    if(preparedPaymentError)return setSaveError(collectionsCopy.paymentEntry.preparedErrors[preparedPaymentError]);
    const closureRelevant=['collection_status','invoice_reference','invoiced_amount','collected_amount','comment','dispute_reason'].some(field=>Object.hasOwn(values,field));
    const closureError=closureRelevant?financeCollectionClosureError({
      status:financeForm.collection_status,invoiceReference:financeForm.invoice_reference,
      invoiced:financeForm.invoiced_amount,collected:financeForm.collected_amount,reason:financeForm.comment,
    }):null;
    if(closureError)return setSaveError(collectionsCopy.errors.closure[closureError]);
    const paymentRelevant=['invoice_reference','invoice_date','invoice_due_date','invoiced_amount','collected_amount'].some(field=>Object.hasOwn(values,field));
    const paymentIntegrityError=paymentRelevant?financeInvoicePaymentIntegrityError({
      invoiceReference:financeForm.invoice_reference,invoiceDate:financeForm.invoice_date,
      invoiceDueDate:financeForm.invoice_due_date,invoiced:financeForm.invoiced_amount,collected:financeForm.collected_amount,
    }):null;
    if(paymentIntegrityError)return setSaveError(collectionsCopy.errors.paymentIntegrity[paymentIntegrityError]);
    setSaving(true); setSaveError("");
    try {
      const command:FinancePeriodCommand={operation:original?'update':'create',recordId:original?.id??null,projectId,period,
        periodStart:original?.periodStart??null,expectedUpdatedAt:original?.updatedAt??null,values};
      const result=await requestFinancePeriodCommand(orgId,command);
      if (!result.ok) {
        if(financePeriodCommandOutcomeUncertain(result)){
          setPendingFinanceConfirmation({kind:'ambiguous',command});
          setSaveError(language==='EN'?'The command outcome is uncertain. Do not submit it again; re-read the register or close this draft to review it.':'Le résultat de la commande est incertain. Ne la renvoyez pas ; relisez le registre ou fermez ce brouillon pour le contrôler.');
          return;
        }
        if(result.error==='FINANCE_PERIOD_CLOSURE_LOCKED'){
          setSaveError(language==='EN'?'The period is locked by the financial close. Reopen the close before editing it.':'La période est verrouillée par la clôture. Rouvrez la clôture avant de la modifier.');
          return;
        }
        const localizedFailure=result.status===401||result.status===403?localizedRegister?collectionsCopy.errors.revoked:isValuation?valuationCopy.errors.revoked:"Vous n’avez plus le droit d’enregistrer cette période.":
          result.error==='FINANCE_PERIOD_DUPLICATE'?localizedRegister?collectionsCopy.errors.duplicate:isValuation?valuationCopy.errors.duplicate:"Une période existe déjà pour ce projet et ce mois.":
          result.status===409||result.error==='FINANCE_PERIOD_NOT_FOUND'?localizedRegister?collectionsCopy.errors.conflict:isValuation?valuationCopy.errors.conflict:"La période a changé ou n’est plus accessible. Rouvrez-la depuis le registre.":
          result.status===400?localizedRegister?collectionsCopy.errors.failed:isValuation?valuationCopy.errors.failed:"Les données de la période sont invalides.":
          localizedRegister?collectionsCopy.errors.unconfirmed:isValuation?valuationCopy.errors.unconfirmed:"L’enregistrement n’a pas pu être confirmé. Rechargez le registre avant de réessayer.";
        setSaveError(localizedFailure);return;
      }
      const pending={kind:'receipt' as const,command,receipt:result};
      setPendingFinanceConfirmation(pending);
      const refreshed=await query.refetch();
      const confirmed=refreshed.isSuccess
        ?financePeriodCommandReadback(pending.command,pending.receipt,organizationId,refreshed.data?.periods??[])
        :null;
      if(!confirmed||preparedCollectionPayment&&!financePreparedCollectionPaymentReadback(preparedCollectionPayment,confirmed)){
        setSaveError(preparedCollectionPayment&&confirmed?collectionsCopy.paymentEntry.preparedErrors.readback:localizedRegister?collectionsCopy.errors.unconfirmed:isValuation?valuationCopy.errors.unconfirmed:"L’enregistrement n’a pas pu être confirmé. Rechargez le registre avant de réessayer.");
        return;
      }
      setPendingFinanceConfirmation(null);
      setPreparedCollectionPayment(null);
      setFinanceForm(null);
    } catch {
      setSaveError(localizedRegister?collectionsCopy.errors.unconfirmed:isValuation?valuationCopy.errors.unconfirmed:"L’enregistrement n’a pas pu être confirmé. Rechargez le registre avant de réessayer.");
    } finally {
      setSaving(false);
    }
  }
  async function verifyFinanceConfirmation(){
    if(saving||!pendingFinanceConfirmation)return;
    setSaving(true);setSaveError("");
    try{
      const refreshed=await query.refetch();
      if(pendingFinanceConfirmation.kind==='ambiguous'){
        setSaveError(refreshed.isSuccess
          ?language==='EN'?'The register was re-read, but this command cannot be attributed without an exact receipt. Close the draft and review the register.':'Le registre a été relu, mais cette commande ne peut pas être attribuée sans reçu exact. Fermez le brouillon et contrôlez le registre.'
          :language==='EN'?'The register could not be re-read. The uncertain draft remains locked.':'Le registre n’a pas pu être relu. Le brouillon incertain reste verrouillé.');
        return;
      }
      const confirmed=refreshed.isSuccess
        ?financePeriodCommandReadback(pendingFinanceConfirmation.command,pendingFinanceConfirmation.receipt,organizationId,refreshed.data?.periods??[])
        :null;
      if(!confirmed||preparedCollectionPayment&&!financePreparedCollectionPaymentReadback(preparedCollectionPayment,confirmed)){
        setSaveError(preparedCollectionPayment&&confirmed?collectionsCopy.paymentEntry.preparedErrors.readback:language==='EN'?'The saved revision is still unavailable. The draft and receipt have been kept.':'La révision enregistrée reste indisponible. Le brouillon et le reçu sont conservés.');
        return;
      }
      setPendingFinanceConfirmation(null);setPreparedCollectionPayment(null);setFinanceForm(null);
    }catch{
      setSaveError(pendingFinanceConfirmation.kind==='receipt'
        ?language==='EN'?'The saved revision could not be checked. The draft and receipt have been kept.':'La révision enregistrée n’a pas pu être vérifiée. Le brouillon et le reçu sont conservés.'
        :language==='EN'?'The register could not be re-read. The uncertain draft remains locked.':'Le registre n’a pas pu être relu. Le brouillon incertain reste verrouillé.');
    }finally{setSaving(false);}
  }
  async function closePendingFinanceDraft(){
    if(!pendingFinanceConfirmation||!await pendingFinanceDiscard.canDiscard())return;
    setPendingFinanceConfirmation(null);setPreparedCollectionPayment(null);setSaveError("");setFinanceForm(null);
    void query.refetch();
  }
  function updateExpenseLine(editorKey:string,patch:Partial<ExpenseLine>) {
    setLines(current=>current.map(line=>{
      if (line.editorKey!==editorKey) return line;
      const next={...line,...patch};
      if (!atomicExpense||(!Object.hasOwn(patch,'amount_excluding_tax')&&!Object.hasOwn(patch,'vat_amount'))) return next;
      const amounts=expenseLineAmounts(next);
      return {...next,amount_including_tax:amounts?decimalString(BigInt(amounts.totalCents),2):""};
    }));
  }
  const expenseFormCopy=expenseCopy.editor;
  const expenseDirty=Boolean(expenseForm&&JSON.stringify({draft:expenseForm,lines})!==formBaseline);
  const expenseDraftTotal=financeExpenseEditorTotal(lines);
  const atomicExpenseInputs=atomicExpense&&expenseForm?lines.map(line=>expenseLineInput(line,expenseForm.expense_month)):null;
  const expenseValidation=expenseSaveNeedsReview
    ? expenseFormCopy.verify
    : atomicExpense&&expenseForm
      ? atomicExpense.scopeKey!==expenseScopeKey||!atomicExpense.snapshot.canWrite
        ? expenseCopy.personal.denied
        : expenseForm.billable_to_client&&!expenseForm.project_id
          ? expenseCopy.personal.projectRequired
          : !atomicExpenseInputs?.length||atomicExpenseInputs.some(line=>line===null)?expenseCopy.personal.amountInvalid:""
    : expenseForm
    ? (!expenseForm.employee_id&&!txt(expenseForm.employee_name))||!expenseForm.expense_month||!lines.length
      ? expenseFormCopy.required
      : lines.some(line=>!line.expense_date||!txt(line.nature)||(!line.id&&line.currency!=='EUR')||
        (line.currency==='EUR'&&(p6MeasuredNumber(line.amount_including_tax)??0)<=0))
        ? expenseFormCopy.invalidLine
        : ""
    : "";

  async function verifyExpenseObservation() {
    const expected = expenseReadback?.expected;
    if (saving || !expected || expected.organizationId !== organizationId) return;
    setSaving(true);
    let state: NonNullable<typeof expenseReadback>['state'] = 'unavailable';
    try {
      const hasRead = await authorizeArtifact('read').then(() => true, () => false);
      if (!hasRead) return;
      const fresh = await query.refetch();
      if (!fresh.isSuccess || fresh.data.organization.id !== expected.organizationId) return;
      state = financeExpenseObservationMatches(expected, fresh.data.reports, fresh.data.items) ? 'observed' : 'different';
    } finally {
      setExpenseReadback(current => current?.expected === expected ? { expected, state } : current);
      setSaving(false);
    }
  }

  function openObservedExpense() {
    if (expenseReadback?.state !== 'observed' || expenseReadback.expected.organizationId !== organizationId) return;
    const record = scopedSourceRows.find(row => row.kind === 'expense' && row.id === expenseReadback.expected.reportId);
    if (!record) return;
    setExpenseReadback(null);
    setExpenseForm(null);
    setSelected(record);
    setSaveError("");
  }

  async function runAtomicExpense(pending:PendingExpenseDraft) {
    if(saving||!atomicExpense||atomicExpense.scopeKey!==expenseScopeKey) return;
    const {args}=pending;
    const scope={organizationId:args.p_tenant,month:args.p_month};
    if(scope.organizationId!==atomicExpense.snapshot.organizationId||scope.month!==atomicExpense.snapshot.month) return;
    let receipt=pending.receipt;
    setSaving(true);
    setSaveError("");
    try {
      if (!receipt) receipt=await writeExpenseDraft(args);
      if (currentExpenseScope.current!==expenseScopeKey) return;
      const fresh=await getExpenseDraft(scope);
      if (currentExpenseScope.current!==expenseScopeKey) return;
      if(fresh.kind!=='atomic'||!expenseDraftReadbackConfirmed(receipt,fresh.snapshot)||!fresh.snapshot.report) {
        setPendingExpenseDraft({args,receipt});
        return;
      }
      const month=scope.month.slice(0,7);
      queryClient.setQueryData(["finance-personal-expense-draft",expenseScopeKey,month],fresh);
      setWorkspace({finance_month:month,finance_year:scope.month.slice(0,4),finance_record:fresh.snapshot.report.id});
      setPendingExpenseDraft(null);
      setAtomicExpense(null);
      setExpenseForm(null);
      void query.refetch();
    } catch (reason) {
      if (currentExpenseScope.current!==expenseScopeKey) return;
      if (receipt) {
        setPendingExpenseDraft({args,receipt});
        return;
      }
      if (reason instanceof ExpenseDraftRpcError) {
        if (reason.code==='42501'||reason.code==='PGRST301') return setSaveError(expenseCopy.personal.denied);
        if (reason.code==='PT409'||reason.code==='40001') return setSaveError(expenseCopy.personal.stale);
        if (reason.code==='22023'||reason.code==='23505') return setSaveError(expenseFormCopy.invalidLine);
        if (reason.code==='PGRST202'||reason.code==='42883') return setSaveError(expenseCopy.personal.unavailable);
      }
      setPendingExpenseDraft({args});
    } finally {
      setSaving(false);
    }
  }

  async function saveExpense() {
    if(saving||!expenseForm||!organizationId||expenseEditorScope!==expenseScopeKey)return;
    if(!activeFinanceScope)return setSaveError(expenseFormCopy.denied);
    if(expenseValidation)return setSaveError(expenseValidation);
    if(atomicExpense) {
      if (!atomicExpenseInputs?.length||atomicExpenseInputs.some(line=>line===null)) return;
      const args=expenseDraftSaveArgs(atomicExpense.snapshot,{
        commandId:crypto.randomUUID(),expectedRevision:atomicExpense.snapshot.report?.updated_at??null,
        projectId:expenseForm.project_id||null,billable:expenseForm.billable_to_client,
        items:atomicExpenseInputs.filter((line):line is ExpenseDraftLineInput=>line!==null),
      });
      return runAtomicExpense({args});
    }
    setSaving(true); setSaveError("");
    const legacy=await getExpenseDraft({organizationId,month:expenseForm.expense_month+"-01"}).catch(()=>null);
    if(legacy?.kind!=='legacy'||currentExpenseScope.current!==expenseScopeKey) {
      setSaving(false);
      return setSaveError(legacy?.kind==='atomic'?expenseCopy.personal.reopen:expenseCopy.personal.unavailable);
    }
    const authorized=await readFinanceWrite(organizationId).catch(()=>null);
    if(authorized!==true||currentExpenseScope.current!==expenseScopeKey){
      setSaveError(authorized===false||currentExpenseScope.current!==expenseScopeKey?expenseFormCopy.denied:expenseFormCopy.authorityUnavailable);
      setSaving(false);
      return;
    }
    const employee = data?.employees.find(row => row.id === expenseForm.employee_id);
    const header = { organization_id: organizationId, employee_id: expenseForm.employee_id || null, employee_name: `${employee?.first_name || ""} ${employee?.last_name || ""}`.trim() || String(expenseForm.employee_name || "").trim(), employee_number: employee?.employee_number || expenseForm.employee_number || null, expense_month: `${expenseForm.expense_month}-01`, company_name: expenseForm.company_name || null, agency_name: expenseForm.agency_name || null, project_id: expenseForm.project_id || null, client_name: expenseForm.client_name || null, billable_to_client: Boolean(expenseForm.billable_to_client), status: expenseForm.status, manager_comment: expenseForm.manager_comment || null, finance_comment: expenseForm.finance_comment || null };
    const headerWrite = { ...header, updated_at: new Date().toISOString() };
    const original = editingExpense.current;
    const reportId = original?.id ?? crypto.randomUUID();
    const lineIds = lines.map(line => line.id ?? line.editorKey);
    let attempted: FinanceExpenseObservation | null = null;
    try {
      if ((expenseForm.id ?? null) !== (original?.id ?? null) || (original && (original.organizationId !== organizationId || !original.updatedAt))) {
        throw new Error("EXPENSE_REPORT_CONTEXT_CHANGED");
      }
      if (new Set(lineIds).size !== lineIds.length || lines.some(line => line.id && !original?.items.get(line.id))) {
        throw new Error("EXPENSE_LINE_CONTEXT_CHANGED");
      }

      const lineContext = { projectId: expenseForm.project_id || null, clientName: expenseForm.client_name || null, billable: Boolean(expenseForm.billable_to_client) };
      const updates = lines.flatMap(line => line.id ? [{
        id: line.id, previousRevision: original!.items.get(line.id)!,
        patch: financeExpenseLineValues(line, lineContext), currency: line.currency,
      }] : []);
      const additions = lines.filter(line => !line.id).map(line => ({
        ...financeExpenseLineValues(line, lineContext), currency: 'EUR', id: line.editorKey, organization_id: organizationId, report_id: reportId,
      }));
      attempted = {
        reportId, organizationId, header, previousReportRevision: original?.updatedAt ?? null,
        lines: [
          ...updates.map(line => ({ id: line.id, previousRevision: line.previousRevision, fields: { ...line.patch, currency: line.currency } })),
          ...additions.map(line => ({ id: line.id, previousRevision: null, fields: line })),
        ],
      };
      const report = supabase.from("finance_expense_reports");
      const reportResult = original
        ? await report.update(headerWrite).eq("organization_id", organizationId).eq("id", reportId)
            .eq("updated_at", original.updatedAt).is("archived_at", null).select("id")
        : await report.insert({ ...headerWrite, id: reportId, report_number: "" }).select("id");
      confirmFinanceExpenseWrite([reportId], reportResult);

      const lineTable = () => supabase.from("finance_expense_items");
      for (const line of updates) {
        if (currentExpenseScope.current!==expenseScopeKey) throw new Error("EXPENSE_LINE_CONTEXT_CHANGED");
        const result = await lineTable().update(line.patch)
          .eq("organization_id", organizationId).eq("report_id", reportId).eq("id", line.id)
          .eq("updated_at", line.previousRevision).is("archived_at", null).select("id");
        confirmFinanceExpenseWrite([line.id], result);
      }
      if (additions.length) {
        if (currentExpenseScope.current!==expenseScopeKey) throw new Error("EXPENSE_LINE_CONTEXT_CHANGED");
        const result = await lineTable().insert(additions).select("id");
        confirmFinanceExpenseWrite(additions.map(line => line.id), result);
      }

      const keptIds = new Set(lineIds);
      for (const [id, updatedAt] of original?.items ?? []) {
        if (keptIds.has(id)) continue;
        if (currentExpenseScope.current!==expenseScopeKey) throw new Error("EXPENSE_LINE_CONTEXT_CHANGED");
        const result = await lineTable().update({ archived_at: new Date().toISOString() })
          .eq("organization_id", organizationId).eq("report_id", reportId).eq("id", id)
          .eq("updated_at", updatedAt).is("archived_at", null).select("id");
        confirmFinanceExpenseWrite([id], result);
      }
      setExpenseForm(null);
      await query.refetch();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "NUMBERING_LIMIT_REACHED") {
        setSaveError(language === "EN" ? "All 999 expense report references for this year have been used." : "Les 999 références de note de frais de cette année ont été consommées.");
        return;
      }
      const duplicateNote = message.includes("employee_id_expense_month");
      if (attempted && !duplicateNote) setExpenseReadback({ expected: attempted, state: 'pending' });
      setSaveError(duplicateNote?expenseFormCopy.duplicate:attempted?"":expenseFormCopy.changed);
    } finally {
      setSaving(false);
    }
  }

  const timeCostOrganizationId = active?.id;
  const canShowTimeCosts = isValuation && Boolean(timeCostOrganizationId)
    && allowedModules.includes('finance') && allowedModules.includes('projects');
  const overviewTimeCostsHref = mode==='overview' && activeFinanceScope && allowedModules.includes('projects')
    ? financeTimeCostsHref(orgId,{projectId:requestedProject?.id,year:yearFilter,month:monthFilter})
    : null;
  const timeCostsInContent = inTimeCosts && canShowTimeCosts && timeCostOrganizationId &&
    <ProjectTimeCostsPanel organizationId={timeCostOrganizationId} orgId={orgId} projectId={requestedProject?.id ?? null}
      projectLabel={focusedProject?.code} year={yearFilter || null}
      financeMonth={monthFilter} onFinanceMonthChange={finance_month=>setWorkspace({finance_month})}
      consumer="finance" canOpenTime={allowedModules.includes('resources')}/>;
  const alertLabel=language==='EN'?'Alerts':'Alertes';
  const english=language==='EN';
  const workflowBusinessSections: Record<FinanceOperationsMode,{key:FinanceSection;label:string}[]> = {
    overview: [],
    margins: [
      {key:'forecast',label:workflowCopy.forecast},
      {key:'profitability',label:workflowCopy.profitability.title},
      ...(canShowTimeCosts||inTimeCosts?[{key:'time-costs' as const,label:workflowCopy.timeCosts}]:[]),
      {key:'cutoff',label:workflowCopy.cutOffAndClose},
    ],
    billing: [{key:'delivery',label:english?'Delivery notes':'Bons de livraison'},{key:'billing-requests',label:english?'Billing requests':'Bons de facturation'},{key:'billing-invoices',label:english?'Invoices':'Factures'}],
    cash: [{key:'cash-projection',label:english?'Forecasts':'Prévisions'},{key:'cash-schedule',label:english?'Payment schedule':'Échéancier'}],
    collections: [{key:'aging',label:workflowCopy.aging},{key:'follow-ups',label:english?'Follow-ups':'Relances'}],
    expenses: [{key:'expense-tracking',label:english?'Expense tracking':'Suivi des frais'}],
  };
  const sections: {key:string;label:string}[] = [
    {key:'operations',label:workflowCopy.summary}, ...workflowBusinessSections[mode],
    {key:'operations:analyses',label:workflowCopy.charts}, {key:mode==='overview'?'operations:alerts':'controls',label:alertLabel},
  ];
  const analyticalSection=section==='production'?'operations':section;
  const workflowValue=tab==='analyses'?analyticalSection+':analyses':
    tab==='alerts'&&section==='operations'?'operations:alerts':
    tab==='pilotage'&&section==='cutoff'?'cutoff:pilotage':section;
  const workflowSelector = <P6WorkflowSelector label={workflowCopy.section} value={sections.some(item=>item.key===workflowValue)?workflowValue:workflowBusinessSections[mode].some(item=>item.key===section)?section:"operations"} items={sections}
    onChange={choice=>{
      const [finance_section,sectionView]=choice.split(':') as [FinanceSection,FinancePresentation|undefined];
      const finance_view=sectionView??(finance_section==='profitability'||finance_section==='operations'&&mode!=='overview'?'pilotage':'summary');
      setWorkspace({finance_section,finance_view,finance_alert:'',finance_cash_check:'',finance_record:'',finance_delivery:''});
    }}/>;
  const cashHelp:PageHelpContent={
    ...collectionsCopy.help,objective:cashCopy.page.subtitle,
    whenToUse:[cashCopy.impact],howToRead:[...collectionsCopy.help.howToRead.slice(0,2),cashCopy.method],
    howToFill:[collectionsCopy.form.editDescription],recommendedActions:[cashCopy.review,cashCopy.impact],
    practicalExample:cashCopy.impact,
  };
  const helpAction = <PageHelp title={page.title} content={isCash?cashHelp:collectionMode?collectionsCopy.help:isBilling?billingCopy.help:isValuation?valuationCopy.help:expensesOnly?expenseCopy.help:overviewCopy.help}/>;
  const overviewStatusShell = {
    header: <P6PageHeader title={page.title} description={page.subtitle} helpAction={helpAction}/>,
    selector: workflowSelector,
  };
  if(query.isLoading) {
    const state = <>
      <div role="status" className="rounded-2xl border border-slate-200 p-8 text-sm text-slate-500 dark:border-slate-700">{expensesOnly?expenseCopy.loading:isCash?cashCopy.loading:collectionMode?collectionsCopy.states.loading:isBilling?billingCopy.loading:language==='EN'?'Loading Finance…':'Chargement de la Finance…'}</div>
      {timeCostsInContent}
    </>;
    return mode === 'overview' ? <P6PageShell composition={overviewStatusShell}>{state}</P6PageShell> : state;
  }
  if(query.error&&expensesOnly)return <P6CoverageNotice title={expenseCopy.loadError} tone="warning" action={<P6Button onClick={()=>void query.refetch()}>{expenseCopy.retry}</P6Button>}>{expenseCopy.loadErrorDetail}</P6CoverageNotice>;
  if (query.error && isBilling) return <P6CoverageNotice title={billingCopy.loadError} tone="warning" action={<P6Button onClick={()=>void query.refetch()}>{billingCopy.retry}</P6Button>}>{billingCopy.loadErrorDetail}</P6CoverageNotice>;
  if (query.error && mode === 'overview') return <P6PageShell composition={overviewStatusShell}>
    <P6CoverageNotice title={overviewCopy.loadError} tone="warning"
      action={<P6Button onClick={()=>void query.refetch()}>{overviewCopy.retry}</P6Button>}>{(query.error as Error).message}</P6CoverageNotice>
    {timeCostsInContent}
  </P6PageShell>;
  if (query.error) return <>
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-semibold text-rose-700">{isCash?cashCopy.loadError:collectionMode?collectionsCopy.states.loadError:'Impossible de charger la Finance'} : {(query.error as Error).message}</div>
    {timeCostsInContent}
  </>;
  if (requestedProject && !focusedProject) return <P6PageShell composition={{
    header:<P6PageHeader title={page.title} description={page.subtitle} helpAction={helpAction}/>,
  }}>
    {expensesOnly&&expenseScopeKey&&(expenseOpenMessage||monthlyExpenseDraft.isError)&&<P6CoverageNotice
      title={expenseCopy.personal.title} tone="warning"
      action={monthlyExpenseDraft.isError?<P6Button disabled={monthlyExpenseDraft.isFetching}
        onClick={()=>void monthlyExpenseDraft.refetch()}>{expenseCopy.retry}</P6Button>:undefined}>
      {expenseOpenMessage||(monthlyExpenseDraft.error instanceof ExpenseDraftRpcError&&monthlyExpenseDraft.error.code==='42501'
        ?expenseCopy.personal.denied:expenseCopy.personal.unavailable)}
    </P6CoverageNotice>}
    <P6EmptyState title={localizedRegister?collectionsCopy.states.projectUnavailable:valuationCopy.states.projectUnavailable} description={localizedRegister?collectionsCopy.states.projectUnavailableDescription:valuationCopy.states.projectUnavailableDescription}
      action={<P6Button variant="secondary" onClick={resetFilters}>{localizedRegister?collectionsCopy.states.showRegister:valuationCopy.states.showRegister}</P6Button>}/>
  </P6PageShell>;
  const returnToProject = focusedProject && active?.id===organizationId && allowedModules.includes("projects")
    ? <Link className={goldenSecondaryButtonClassName} href={`/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(focusedProject.id)}?view=finance`}>{localizedRegister?collectionsCopy.actions.returnProject:valuationCopy.actions.returnProject}</Link>
    : null;
  const billingReturnHref=collectionMode&&focusedProject&&activeFinanceScope
    ? financeProjectCollectionsBillingReturnHref(orgId,searchParams,data?.periods??[])
    : null;
  const selectedPilotageHref = collectionMode && selected?.kind === "period" && selected.project_id
    && active?.id === organizationId && allowedModules.includes("projects") && allowedModules.includes("pilotage")
    ? pilotageProjectRegisterHref(orgId, "reports", selected.project_id)
    : null;
  const selectedProjectSource=(isBilling||collectionMode)&&selected?.kind==='period'&&allowedModules.includes('projects')
    &&active?.id===organizationId
    ?financePeriodProjectSource(orgId,organizationId,selected.period,projects)
    :null;
  const selectedProjectCollectionsHref = mode === "billing" && selected?.kind === "period" && selected.project_id
    && !txt(selected.period.invoice_reference) && selected.period.outstanding !== null && selected.period.outstanding > 0
    && active?.id === organizationId && allowedModules.includes("finance")
    ? financeProjectCollectionsFromBillingHref(orgId,selected.project_id,selected.id,selected.period.period_start,searchParams)
    : null;
  const selectedInvoiceCollectionState=selected?.kind==='period'?financeInvoiceCollectionState(selected.period):null;
  const selectedPaymentCapacity=selected?.kind==='period'&&(isBilling||collectionMode)
    ?financeCollectionPaymentCapacity(selected.period):null;
  const selectedPaymentDraft=selected&&collectionPayment?.recordId===selected.id?collectionPayment:null;
  const prepareSelectedCollectionPayment=async()=>{
    if(preparingCollectionPayment||!selected||selected.kind!=='period'||!selectedPaymentDraft)return;
    const proposal=financeCollectionPaymentProposal(selected.period,selectedPaymentDraft.amount);
    if(proposal.state!=='ready'){
      setCollectionPayment({...selectedPaymentDraft,error:collectionsCopy.paymentEntry.errors[proposal.state]});
      return;
    }
    const scope=++paymentPreparationScope.current,recordId=selected.id;
    setPreparingCollectionPayment(true);
    try{
      const authorized=await requestFinanceCollectionPaymentAuthority(orgId).catch(()=>false);
      if(scope!==paymentPreparationScope.current)return;
      if(!authorized){
        setCollectionPayment({...selectedPaymentDraft,error:collectionsCopy.paymentEntry.errors.denied});
        return;
      }
      const prepared={received:proposal.received,nextCollected:proposal.nextCollected,remaining:proposal.remaining,nextStatus:proposal.nextStatus,currency:selected.currency};
      if(selected.id===recordId&&editFinance(selected.period,prepared)){
        setCollectionPayment(null);setSelected(null);
      }
    }finally{
      if(scope===paymentPreparationScope.current)setPreparingCollectionPayment(false);
    }
  };
  const closeSelectedFinanceRecord=()=>{
    paymentPreparationScope.current+=1;setPreparingCollectionPayment(false);setCollectionPayment(null);setSelected(null);
  };
  const selectedClosureError=selected?.kind==='period'?financeCollectionClosureError({
    status:selected.period.collection_status,invoiceReference:selected.period.invoice_reference,
    invoiced:selected.period.invoiced_amount,collected:selected.period.collected_amount,
    reason:financeCollectionClosureReason(selected.period.comment,selected.period.dispute_reason),
  }):null;
  const selectedInvoiceNeedsFollowUp=selected?.kind==='period'
    && !['collected', 'written_off'].includes(txt(selected.period.collection_status));
  const selectedInvoiceCollectionsLabel=selectedInvoiceCollectionState
    ?selectedInvoiceCollectionState==='open'&&selectedInvoiceNeedsFollowUp
      ?collectionsCopy.invoiceScope.open:billingCopy.collectionActions[selectedInvoiceCollectionState]
    :null;
  const selectedInvoiceCollectionsHref = mode === 'billing' && selected?.kind === 'period' && selected.project_id
    && selectedInvoiceCollectionState
    && active?.id === organizationId && allowedModules.includes('finance')
    ? financeReceivableAlertHref(financeBillingCollectionsRecordHref(orgId, selected.project_id, selected.id, selected.period.period_start,searchParams),collectionAlert)
    : null;
  const selectedBillingHref = collectionMode && selected?.kind === 'period' && selected.project_id
    && selectedInvoiceCollectionState
    && active?.id === organizationId && allowedModules.includes('finance')
    ? financeCollectionsBillingRecordHref(orgId,selected.project_id,selected.id,selected.period.period_start,searchParams)
    : null;
  const selectedBillingPeriodHref = collectionMode && selected?.kind === 'period' && selected.project_id
    && !selectedInvoiceCollectionState
    && active?.id === organizationId && allowedModules.includes('finance')
    ? financeCollectionsBillingRecordHref(orgId,selected.project_id,selected.id,selected.period.period_start,searchParams)
    : null;
  const selectedReceivable=selected&&(collectionMode||isBilling||isCash)?collectionAlertRow(selected):null;
  const selectedFollowUpReason=selectedReceivable&&collectionAlert==='followup'?financeCollectionFollowUpReason(selectedReceivable,asOf):null;
  const selectedPromiseReason=selectedReceivable&&collectionAlert==='promise'?financeCollectionPromiseReason(selectedReceivable,asOf):null;
  const selectedReconciliation=selectedReceivable?financeReceivableReconciliation(selectedReceivable):null;
  const selectedReceiptNeedsReconciliation=Boolean(selectedReceivable&&financeReceivableNeedsReconciliation(selectedReceivable));
  const returnToCashReceipts=mode==='billing'&&selected?.kind==='period'
    && requestedInvoice?.id===selected.id&&readFinanceCashReceiptOrigin(searchParams);
  const returnToCashReconciliation=returnToCashReceipts||mode==='billing'&&selected?.kind==='period'
    && requestedInvoice?.id===selected.id&&readFinancePeriodOrigin(searchParams)
    && financeCashOutflowNeedsReconciliation(selected.period);
  const selectedPeriodSourceHref=(mode==='cash'||mode==='billing')&&selected?.kind==='period'&&selected.project_id
    &&active?.id===organizationId&&allowedModules.includes('finance')
    ?cashReceiptCheckActive?financeCashReceiptBillingHref(orgId,selected.project_id,selected.id,selected.period.period_start)
      :returnToCashReceipts?financeCashReceiptReturnHref(orgId,selected.project_id,selected.id,selected.period.period_start,selectedReceiptNeedsReconciliation)
      :financePeriodSourceHref(orgId,mode==='cash'?'facturation':'tresorerie',selected.project_id,selected.id,selected.period.period_start,cashCheckActive||returnToCashReconciliation)
    :null;
  const reportReturnHref=mode==='margins'&&selected?.kind==='period'&&selected.project_id
    &&activeFinanceScope&&allowedModules.includes('projects')&&allowedModules.includes('pilotage')
    ?pilotageReportFinanceReturnHref(orgId,searchParams,selected.period)
    :null;
  const selectedValuationProjectHref=mode==='margins'&&selected?.kind==='period'&&selected.project_id
    &&active?.id===organizationId&&allowedModules.includes('projects')
    ?financeValuationProjectHref(orgId,selected.project_id,selected.period.period_start,selected.period.period_end)
    :null;
  const createButton = !canWrite ? null : <P6Button variant="primary" disabled={expensesOnly&&expenseOpening}
    onClick={()=>expensesOnly?void editExpense():editFinance()}><Plus className="h-4 w-4" aria-hidden/>{isBilling?billingCopy.create:localizedRegister?collectionsCopy.actions.newPeriod:expensesOnly?expenseCopy.editor.create : isValuation ? valuationCopy.create : "Nouvelle période"}</P6Button>;
  const isCollection = mode === "collections";

  const isReceivables = isBilling || isCollection;
  const isPerformanceChart = mode === "overview" || isValuation;
  const chartData = isPerformanceChart
    ? monthly.map(row => ({...row, marginRate:financialMarginRate(row.production,row.costs)}))
    : monthly;
  const chartSeries = isCash ? [{ key:"collected",label:cashCopy.collected,color:"#34d399" },{ key:"outflow",label:cashCopy.outflow,color:"#fb7185" }]
    : isReceivables ? [{ key:"invoiced",label:collectionsCopy.analysis.invoiced,color:"#818cf8" },{ key:"collected",label:collectionsCopy.analysis.collected,color:"#34d399" },{ key:"outstanding",label:collectionsCopy.analysis.outstanding,color:"#fb7185" }]
      : [{ key:"production",label:valuationCopy.columns.production,color:p6ChartMetrics.revenue },{ key:"costs",label:valuationCopy.columns.costs,color:p6ChartMetrics.cost }];
  const marginRateSeries = {key:"marginRate",label:valuationCopy.columns.marginRate,color:p6ChartMetrics.margin,unit:"%"};
  const chartTitle = isCash ? cashCopy.chart : isReceivables ? collectionsCopy.analysis.chartTitle : isValuation?valuationCopy.charts.amounts:overviewCopy.chartTitle;
  const trend = isCash ? {title:cashCopy.trend,series:[{key:"net",label:cashCopy.net,color:"#4f46e5"}]}
    : isBilling ? {title:billingCopy.trend,series:[{key:"forecastInvoice",label:billingCopy.forecast,color:"#a78bfa"},{key:"invoiced",label:collectionsCopy.analysis.invoiced,color:"#4f46e5"}]}
      : isCollection ? {title:collectionsCopy.analysis.trendTitle,series:[{key:"outstanding",label:collectionsCopy.analysis.outstandingTrend,color:"#a78bfa"},{key:"overdue",label:collectionsCopy.analysis.overdue,color:"#e11d48"}]}
        : {title:isValuation?valuationCopy.charts.trend:overviewCopy.trendTitle,series:[{key:"forecastProduction",label:valuationCopy.charts.forecastProduction,color:"#a78bfa"},{key:"production",label:valuationCopy.charts.actualProduction,color:"#4f46e5"}]};
  const chartExportSeries=chartSeries.map(series=>({...series,label:projectCurrencyMeasures&&consolidatedCurrency?`${series.label} (${consolidatedCurrency})`:series.label}));
  const trendExportSeries=trend.series.map(series=>({...series,label:projectCurrencyMeasures&&consolidatedCurrency?`${series.label} (${consolidatedCurrency})`:series.label}));
  const performanceExportSeries = [
    ...chartExportSeries,
    {key:"margin",label:`${valuationCopy.columns.margin} (${consolidatedCurrency ?? "—"})`,color:p6ChartMetrics.margin},
    marginRateSeries,
  ];
  const financeChartCoverage = financeSeriesCoverage(chartData, isPerformanceChart
    ? [...chartSeries.map(series => series.key), marginRateSeries.key]
    : chartSeries.map(series => series.key));
  const financeTrendCoverage = financeSeriesCoverage(monthly, trend.series.map(series => series.key));
  const currencyBlocksAggregation=projectCurrencyMeasures&&visible.length>0&&currencyCoverage.state!=='single';
  const aggregateMoney=consolidatedMoney;
  const moneyAxis = new Intl.NumberFormat(collectionsLocale, {style:"currency",currency:consolidatedCurrency ?? "EUR",notation:"compact",maximumFractionDigits:1});
  const aggregateMarginRate=currencyBlocksAggregation?null:marginRate;
  const filteredForecastPeriods=inForecast?visible.flatMap(row=>row.kind==="period"?[row.period]:[]):[];
  const forecastPeriods=inForecast?financeLatestProjectPeriods(filteredForecastPeriods):null;
  const forecastRows=(forecastPeriods?.periods??[]).map(period=>({
    project:projectMap.get(period.project_id)?.code??valuationCopy.values.notComputable,
    baseline:p6MeasuredNumber(period.baseline_budget), eac:period.eac,
    forecast:p6MeasuredNumber(period.forecast_cost_amount), actual:period.totalCost,
    period:collectionMonth(period.period_start),
  }));
  const forecastSeries=[
    {key:"baseline",label:workflowCopy.baseline,color:"#818cf8"},
    {key:"eac",label:valuationCopy.columns.eac,color:p6ChartMetrics.cost},
  ];
  const forecastCostRows=forecastRows.map(row=>({...row, label:`${row.project} · ${row.period}`}));
  const periodCostSeries=[
    {key:"forecast",label:workflowCopy.predictedCosts,color:p6ChartMetrics.revenue},
    {key:"actual",label:workflowCopy.actualPeriodCosts,color:p6ChartMetrics.cost},
  ];
  const costTrajectory=(forecastRows.length===1&&forecastPeriods?.excludedPeriodCount===0?filteredForecastPeriods:[])
    .filter(period=>/^\d{4}-(?:0[1-9]|1[0-2])-\d{2}$/.test(period.period_start))
    .map(period=>({month:collectionMonth(period.period_start),etc:period.etc,eac:period.eac}));
  const trajectorySeries=[
    {key:"etc",label:valuationCopy.columns.etc,color:"#818cf8"},
    {key:"eac",label:valuationCopy.columns.eac,color:p6ChartMetrics.cost},
  ];
  const agingRows=(aging?.bands??[]).filter(band=>!ageBand||band.band===ageBand).map(band=>({
    band:workflowCopy.bands[band.band], amount:band.amount, invoices:band.count,
  }));
  const agingSeries=[{key:"amount",label:collectionsCopy.columns.outstanding,color:"#c56d41"}];
  const financeChartMessage = currencyBlocksAggregation?collectionsCopy.currencyCoverage.chartUnavailable
    :visible.length === 0 ? collectionsCopy.analysis.empty
    : monthly.length === 0 ? collectionsCopy.analysis.noDate
    : collectionsCopy.analysis.noAmount;
  const portfolioForecast=inForecast?financeLatestPortfolioForecast(filteredForecastPeriods):null;
  const amountMetrics = inCutOff ? [
    {icon:TrendingUp,label:cutOff.recognised,value:aggregateMoney(totals.production),description:valuationCopy.metrics.productionDescription},
    {icon:ReceiptText,label:cutOff.invoiced,value:aggregateMoney(totals.invoiced),description:billingCopy.metrics.invoiced},
    {icon:AlertTriangle,label:cutOff.fae,value:aggregateMoney(totals.unbilled),description:cutOff.faeDescription},
    {icon:WalletCards,label:cutOff.pca,value:aggregateMoney(totals.pca),description:cutOff.pcaDescription},
  ] : inProduction || inProfitability ? [
    {icon:ReceiptText,label:workflowCopy.projectCount,value:formatP6Number(new Set(visible.flatMap(row=>row.project_id?[row.project_id]:[])).size,{locale:collectionsLocale}),description:workflowCopy.profitability.description},
    {icon:TrendingUp,label:valuationCopy.metrics.production,value:aggregateMoney(totals.production),description:valuationCopy.metrics.productionDescription},
    {icon:WalletCards,label:valuationCopy.columns.costs,value:aggregateMoney(totals.costs),description:workflowCopy.actualCostSource},
    {icon:CircleDollarSign,label:valuationCopy.metrics.margin,value:valuationPercent(aggregateMarginRate),description:valuationCopy.metrics.marginDescription},
  ] : portfolioForecast ? [
    {icon:ReceiptText,label:workflowCopy.projectCount,value:formatP6Number(portfolioForecast.projectCount,{locale:collectionsLocale}),description:workflowCopy.forecastChartDetails},
    {icon:CircleDollarSign,label:valuationCopy.columns.etc,value:consolidatedMoney(portfolioForecast.etc),description:workflowCopy.forecastRegisterDetails},
    {icon:TrendingUp,label:valuationCopy.columns.eac,value:consolidatedMoney(portfolioForecast.eac),description:workflowCopy.forecastRegisterDetails},
    {icon:AlertTriangle,label:workflowCopy.forecastGaps,value:formatP6Number(portfolioForecast.incompleteProjectCount,{locale:collectionsLocale}),description:workflowCopy.forecastGapsDescription},
  ] : aging ? [
    {icon:CircleDollarSign,label:collectionsCopy.kpis.outstanding,value:consolidatedMoney(totals.outstanding),description:collectionsCopy.kpis.outstandingDescription},
    {icon:AlertTriangle,label:collectionsCopy.kpis.overdue,value:consolidatedMoney(totals.overdue),description:collectionsCopy.kpis.overdueDescription},
    {icon:ReceiptText,label:collectionsCopy.kpis.undated,value:consolidatedMoney(totals.undated),description:collectionsCopy.kpis.undatedDescription},
    {icon:WalletCards,label:workflowCopy.invoiceCount,value:formatP6Number(visible.length,{locale:collectionsLocale}),description:workflowCopy.agingRegisterDetails},
  ] : isCash ? [
    {icon:WalletCards,label:cashCopy.collected,value:consolidatedMoney(totals.collected),description:`${cashCopy.collectedDescription} ${currencyCoverageLabel}`},
    {icon:ReceiptText,label:cashCopy.outflow,value:consolidatedMoney(totals.outflow),description:`${cashCopy.outflowDescription} ${currencyCoverageLabel}`},
    {icon:CircleDollarSign,label:cashCopy.net,value:consolidatedMoney(financeSummary.net),description:`${cashCopy.netDescription} ${currencyCoverageLabel}`},
    {icon:AlertTriangle,label:collectionsCopy.kpis.outstanding,value:consolidatedMoney(totals.outstanding),description:`${cashCopy.outstandingDescription} ${currencyCoverageLabel}`},
  ] : isBilling ? [
    {icon:TrendingUp,label:billingCopy.forecast,value:consolidatedMoney(totals.forecastInvoice),description:`${billingCopy.metrics.forecast} ${currencyCoverageLabel}`},
    {icon:ReceiptText,label:collectionsCopy.analysis.invoiced,value:consolidatedMoney(totals.invoiced),description:`${billingCopy.metrics.invoiced} ${currencyCoverageLabel}`},
    {icon:WalletCards,label:collectionsCopy.kpis.collected,value:consolidatedMoney(totals.collected),description:`${collectionsCopy.kpis.collectedDescription} ${currencyCoverageLabel}`},
    {icon:AlertTriangle,label:collectionsCopy.kpis.outstanding,value:consolidatedMoney(totals.outstanding),description:`${collectionsCopy.kpis.outstandingDescription} ${currencyCoverageLabel}`},
  ] : isCollection ? [
    {icon:CircleDollarSign,label:collectionsCopy.kpis.outstanding,value:consolidatedMoney(totals.outstanding),description:collectionsCopy.kpis.outstandingDescription},
    {icon:AlertTriangle,label:collectionsCopy.kpis.overdue,value:consolidatedMoney(totals.overdue),description:collectionsCopy.kpis.overdueDescription,meaning:totals.overdue!==null&&totals.overdue>0?"overdue" as const:"volume" as const},
    {icon:ReceiptText,label:collectionsCopy.kpis.undated,value:consolidatedMoney(totals.undated),description:collectionsCopy.kpis.undatedDescription,meaning:totals.undated!==null&&totals.undated>0?"missing" as const:"volume" as const},
    {icon:WalletCards,label:collectionsCopy.kpis.collected,value:consolidatedMoney(totals.collected),description:collectionsCopy.kpis.collectedDescription,meaning:totals.collected!==null&&totals.collected>0?"completed" as const:"volume" as const},
  ] : isValuation ? [
    {icon:TrendingUp,label:valuationCopy.metrics.production,value:aggregateMoney(totals.production),description:valuationCopy.metrics.productionDescription},
    {icon:ReceiptText,label:valuationCopy.columns.costs,value:aggregateMoney(totals.costs),description:workflowCopy.actualCostSource},
    {icon:CircleDollarSign,label:valuationCopy.metrics.margin,value:valuationPercent(aggregateMarginRate),description:valuationCopy.metrics.marginDescription},
    {icon:AlertTriangle,label:valuationCopy.columns.etc,value:consolidatedMoney(visible.length===1?visible[0].period?.etc:null),description:workflowCopy.singlePeriodEtc},
  ] : [
    {icon:TrendingUp,label:valuationCopy.metrics.production,value:aggregateMoney(totals.production),description:`${valuationCopy.metrics.productionDescription} ${isValuation?currencyCoverageLabel:''}`},
    {icon:CircleDollarSign,label:valuationCopy.metrics.margin,value:valuationPercent(aggregateMarginRate),description:`${valuationCopy.metrics.marginDescription} ${isValuation?currencyCoverageLabel:''}`},
    {icon:ReceiptText,label:cutOff.fae,value:aggregateMoney(totals.unbilled),description:`${valuationCopy.metrics.unbilledDescription} ${isValuation?currencyCoverageLabel:''}`},
    {icon:AlertTriangle,label:valuationCopy.metrics.outstanding,value:aggregateMoney(totals.outstanding),description:`${valuationCopy.metrics.outstandingDescription} ${isValuation?currencyCoverageLabel:''}`},
  ];
  const registerActionLabels=isCash?cashCopy.actions:collectionMode?collectionsCopy.actions:isBilling?billingCopy.actions:isValuation?valuationCopy.actions:expensesOnly?expenseCopy.actions:overviewCopy;

  const registerTitle = inInvoices?invoiceRegister.title:inCutOff?workflowCopy.cutOffRegister:inForecast?workflowCopy.forecastRegister:inAging?workflowCopy.agingRegister:isCash ? cashCopy.detail : collectionMode ? collectionsCopy.register.title
    : isValuation ? valuationCopy.register.title : expensesOnly ? expenseCopy.register.title
    : language === 'EN' ? page.title + ' — register' : page.title + ' — détail opérationnel';
  const registerDescription = inInvoices?invoiceRegister.legend:inCutOff?cutOff.scope:inForecast?workflowCopy.forecastRegisterDetails:inAging?workflowCopy.agingRegisterDetails:localizedRegister ? collectionsCopy.register.description : isValuation ? valuationCopy.register.description
    : expensesOnly ? expenseCopy.register.description : language === 'EN'
      ? 'The table, cards and export use the same selected scope.' : 'Les cartes, le tableau et l’export utilisent le même périmètre.';
  const registerEmpty = localizedRegister ? collectionsCopy.register.empty : isValuation ? valuationCopy.register.empty : expensesOnly
    ? expenseCopy.register.empty : language === 'EN' ? 'No data in this scope.' : 'Aucune donnée dans ce périmètre.';
  const filterCopy = localizedRegister || expensesOnly ? collectionsCopy.filters : valuationCopy.filters;
  const registerActions = (row:RegisterRow) => <HrActionMenu labels={registerActionLabels}
    onView={()=>setSelected(row)} onEdit={canWrite&&(!expensesOnly||monthlyDraftSource?.kind==='legacy'||
      Boolean(row.expense?.status==='draft'&&row.expense.employee_id===monthlyAtomicDraft?.employeeId))
      ?()=>editRegisterRow(row):undefined}/>;
  const registerStatus = (row:RegisterRow) => <P6SemanticBadge tone={financeRegisterBadgeTone(row.displayStatusKey)}
    semanticValue={row.displayStatusKey} label={row.displayStatus}/>;
  function registerColumns():GoldenColumn<RegisterRow>[] {
    return columns.map(column=>{
      if (column.unavailable) return {...column, sortable:false};
      const distinct=new Map(scopedSourceRows.map(row=>[registerFilterValue(column,row),txt(column.value(row))]));
      const options=[...distinct].map(([value,label])=>({value,label})).sort((a,b)=>a.label.localeCompare(b.label,collectionsLocale));
      return {
        ...column, value:registerDatesAndCounts[column.key]??registerAmounts[column.key]??column.value, displayValue:column.value,
        sortable:!registerAmounts[column.key]||expensesOnly||Boolean(consolidatedCurrency),
        badge:false,
        render:column.key==='status'?registerStatus:undefined,
        headerAddon:<P6ColumnFilter label={column.label} filter={{kind:'status',options}}
          value={{values:columnFilters[column.key]??[]}}
          onChange={({values})=>setColumnFilters(current=>({...current,[column.key]:values??[]}))}/>,
      };
    });
  }
  function renderRegisterCard(row:RegisterRow) {
    const amountKey=inForecast?'eac':collectionMode?'outstanding':expensesOnly?'amount':isCash?'net':isBilling?'invoiced':'production';
    const amountColumn=(inInvoices?invoicePeriodDetails:columns).find(column=>column.key===amountKey);
    const cardReference=inInvoices?row.period?.invoice_reference?.trim()||invoiceRegister.missing:row.displayCode;
    return <article className={goldenPanelClassName+' p-4'}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><div className="text-[10px] font-semibold uppercase text-indigo-700 dark:text-indigo-300">{cardReference}</div>
          <button type="button" onClick={()=>setSelected(row)} className="mt-1 break-words text-left text-sm font-semibold hover:text-indigo-700 focus-visible:outline-indigo-600 dark:hover:text-indigo-300">{row.displayName}</button></div>
        {registerActions(row)}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300">
        <div><dt>{language==='EN'?'Period':'Période'}</dt><dd className="mt-1 font-semibold">{collectionMonth(row.displayDate)}</dd></div>
        {inForecast||inAging
          ? columns.filter(column=>inAging?["outstanding","due","overdueDays","balanceSource"].includes(column.key):column.key!=="project"&&column.key!=="period").map(column=><div key={column.key}>
            <dt>{column.label}</dt><dd className="mt-1 font-semibold">{column.value(row)}</dd>
          </div>)
          : <div><dt>{amountColumn?.label}</dt><dd className="mt-1 font-semibold">{amountColumn?.value(row)}</dd></div>}
      </dl>
      {!inForecast&&<div className="mt-4">{registerStatus(row)}</div>}
    </article>;
  }

  return <P6ExportPolicyProvider value={{
    allowed:activeFinanceScope&&exportAuthority.data?.canRead===true&&exportAuthority.data?.canExport===true,
    authorize:()=>authorizeArtifact("export"),
    copy:{allowed:activeFinanceScope&&exportAuthority.data?.canRead===true,authorize:()=>authorizeArtifact("read")},
  }}><P6PageShell composition={{
    header: <P6PageHeader title={page.title} description={page.subtitle} context={focusedProject ? focusedProject.code : undefined}
      actions={<>{returnToProject}
        {overviewTimeCostsHref&&<Link className={goldenSecondaryButtonClassName} href={overviewTimeCostsHref} prefetch={false}>{overviewCopy.openAnalysis}</Link>}
        {billingReturnHref&&<Link className={goldenSecondaryButtonClassName} href={billingReturnHref} prefetch={false}>{collectionsCopy.periodSource.returnBilling}</Link>}</>}
      primaryAction={createButton} helpAction={helpAction}/>,

    form: financeForm ? <ResourceFormShell title={isCash?(financeForm.id?cashCopy.edit:collectionsCopy.actions.newPeriod):collectionMode?(financeForm.id?collectionsCopy.form.editTitle:collectionsCopy.form.createTitle):isBilling?(financeForm.id?billingCopy.actions.edit:billingCopy.create):isValuation?(financeForm.id?valuationCopy.form.editTitle:valuationCopy.form.createTitle):`${financeForm.id ? "Modifier" : "Créer"} ${basePage.singular}`}
      description={preparedCollectionPayment?collectionsCopy.paymentEntry.prepared(collectionMoney(preparedCollectionPayment.received,preparedCollectionPayment.currency),collectionMoney(preparedCollectionPayment.nextCollected,preparedCollectionPayment.currency)):localizedRegister?(financeForm.id?collectionsCopy.form.editDescription:collectionsCopy.form.createDescription):isValuation?(financeForm.id?valuationCopy.form.editDescription:valuationCopy.form.createDescription):financeForm.id?"Projet et mois de la ligne existante. Modifiez ses données financières ci-dessous.":"Choisissez un projet et un mois pour créer la période."} dirty={JSON.stringify(financeForm)!==formBaseline}
      busy={saving} readOnly={Boolean(pendingFinanceConfirmation)} valid={Boolean(financeForm.project_id&&financeForm.period)} disabledReason={localizedRegister?collectionsCopy.form.required:isValuation?valuationCopy.form.required:"Le projet et la période sont obligatoires."}
      submitLabel={localizedRegister?collectionsCopy.form.save:isValuation?valuationCopy.form.save:"Enregistrer"} onClose={()=>{if(pendingFinanceConfirmation)void closePendingFinanceDraft();else {setFinanceForm(null);setPreparedCollectionPayment(null);}}} onSubmit={event=>{event.preventDefault();return saveFinance();}}
      afterForm={pendingFinanceConfirmation&&<div className="p-5"><P6CoverageNotice
        title={pendingFinanceConfirmation.kind==='receipt'?(language==='EN'?'Saved revision awaiting verification':'Révision enregistrée à vérifier'):(language==='EN'?'Command outcome uncertain':'Résultat de commande incertain')} tone="warning"
        action={<div className="flex flex-wrap gap-2"><P6Button disabled={saving} onClick={()=>void verifyFinanceConfirmation()}>{language==='EN'?'Re-read without resubmitting':'Relire sans renvoyer'}</P6Button>
          <P6Button variant="ghost" disabled={saving} onClick={()=>void closePendingFinanceDraft()}>{language==='EN'?'Close draft and review register':'Fermer le brouillon et revoir le registre'}</P6Button></div>}>
        {pendingFinanceConfirmation.kind==='receipt'
          ?language==='EN'?'The server accepted the command, but the exact revision is no longer visible in the permitted register. The draft and receipt remain locked until you re-read or explicitly close it.':'Le serveur a accepté la commande, mais la révision exacte n’est plus visible dans le registre autorisé. Le brouillon et le reçu restent verrouillés jusqu’à une relecture ou une fermeture explicite.'
          :language==='EN'?'The transport response does not prove whether the command was applied. Nothing is reported as saved and the command cannot be submitted again from this draft.':'La réponse de transport ne prouve pas si la commande a été appliquée. Aucun succès n’est annoncé et la commande ne peut pas être renvoyée depuis ce brouillon.'}
      </P6CoverageNotice></div>}>
      <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3"><label className={p6Typography.label}>{localizedRegister?collectionsCopy.form.project:isValuation?valuationCopy.form.project:'Projet'}<select className={`${hrSelectClassName} mt-1 w-full`} value={financeForm.project_id} disabled={Boolean(financeForm.id)} onChange={(event) => setFinanceForm({ ...financeForm, project_id: event.target.value })}><option value="">{localizedRegister?collectionsCopy.form.select:isValuation?valuationCopy.form.select:'Sélectionner'}</option>{projects.map(row => <option key={row.id} value={row.id}>{row.code} · {row.name || row.title}</option>)}</select></label>
<label className={p6Typography.label}>{localizedRegister?collectionsCopy.form.period:isValuation?valuationCopy.form.period:'Période'}<P6MonthInput label={localizedRegister?collectionsCopy.form.period:isValuation?valuationCopy.form.period:'Période'} disabled={Boolean(financeForm.id)} value={financeForm.period} onValueChange={period=>setFinanceForm(current=>current?{...current,period}:current)}/></label>
<label className={p6Typography.label}>{localizedRegister?collectionsCopy.form.paymentTerms:isValuation?valuationCopy.form.paymentTerms:'Conditions de paiement'}<select className={`${hrSelectClassName} mt-1 w-full`} value={financeForm.payment_terms_days} onChange={(event) => setFinanceForm({ ...financeForm, payment_terms_days: event.target.value })}>{[0,30,45,60,90].map((days) => <option key={days} value={days}>{days === 0 ? localizedRegister?collectionsCopy.form.cash:isValuation?valuationCopy.form.cash:"Comptant" : `${days} ${localizedRegister?collectionsCopy.form.days:isValuation?valuationCopy.form.days:'jours'}`}</option>)}</select></label>{([{ key: "baseline_budget", label: "Budget de référence" }, { key: "production_amount", label: "Production de la période" }, { key: "actual_cost", label: "Coût total réel de la période" }, { key: "purchase_amount", label: "Achats" }, { key: "expense_amount", label: "Notes de frais" }, { key: "forecast_production_amount", label: "Production prévue" }, { key: "forecast_cost_amount", label: "Coûts prévus sur la période" }, { key: "forecast_to_complete", label: "ETC · reste à dépenser" }, { key: "invoiced_amount", label: "Facturé" }, { key: "collected_amount", label: "Encaissé" }, { key: "forecast_invoice_amount", label: "Facturation prévue" }] as const).map((field) => <label key={field.key} className={p6Typography.label}>{localizedRegister?collectionsCopy.form.fields[field.key]:isValuation?valuationCopy.form.fields[field.key]:field.label}{field.key === "actual_cost" && <span className={p6Typography.metadata + " mt-1 block"}>{localizedRegister?collectionsCopy.form.actualCostHint:isValuation?valuationCopy.form.actualCostHint:'Incluez les achats et les frais déjà comptabilisés dans ce total.'}</span>}{field.key === "forecast_to_complete" && <span className={p6Typography.metadata + " mt-1 block"}>{localizedRegister?collectionsCopy.form.etcHint:isValuation?valuationCopy.form.etcHint:'L’EAC est calculé : coût total réel + ETC.'}</span>}<input type="number" min={field.key==="forecast_to_complete"?0:undefined} step="any" className={`${hrInputClassName} mt-1 w-full`} value={financeForm[field.key]} onChange={(event) => setFinanceForm({ ...financeForm, [field.key]: event.target.value })} /></label>)}<label className={p6Typography.label}>{localizedRegister?collectionsCopy.form.invoiceNumber:isValuation?valuationCopy.form.invoiceNumber:'N° facture'}<input className={`${hrInputClassName} mt-1 w-full`} value={financeForm.invoice_reference} onChange={(event) => setFinanceForm({ ...financeForm, invoice_reference: event.target.value })} /></label>
<label className={p6Typography.label}>{localizedRegister?collectionsCopy.form.invoiceDate:isValuation?valuationCopy.form.invoiceDate:'Date facture'}<P6DateInput aria-label={localizedRegister?collectionsCopy.form.invoiceDate:isValuation?valuationCopy.form.invoiceDate:'Date facture'} value={financeForm.invoice_date} onValueChange={value=>setFinanceForm(current=>current?{...current,invoice_date:value}:current)}/></label>
<label className={p6Typography.label}>{localizedRegister?collectionsCopy.form.invoiceDueDate:isValuation?valuationCopy.form.invoiceDueDate:'Échéance facture'}<P6DateInput aria-label={localizedRegister?collectionsCopy.form.invoiceDueDate:isValuation?valuationCopy.form.invoiceDueDate:'Échéance facture'} value={financeForm.invoice_due_date} onValueChange={value=>setFinanceForm(current=>current?{...current,invoice_due_date:value}:current)}/></label>
<label className={p6Typography.label}>{localizedRegister?collectionsCopy.form.collectionStatus:isValuation?valuationCopy.form.collectionStatus:'Statut recouvrement'}<select className={`${hrSelectClassName} mt-1 w-full`} value={financeForm.collection_status} onChange={(event) => setFinanceForm({ ...financeForm, collection_status: event.target.value })}>{Object.entries(localizedRegister||isValuation?collectionsCopy.statuses:collectionLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
<label className={p6Typography.label}>{localizedRegister?collectionsCopy.form.nextReminder:isValuation?valuationCopy.form.nextReminder:'Prochaine relance'}<P6DateInput aria-label={localizedRegister?collectionsCopy.form.nextReminder:isValuation?valuationCopy.form.nextReminder:'Prochaine relance'} value={financeForm.next_reminder_date} onValueChange={value=>setFinanceForm(current=>current?{...current,next_reminder_date:value}:current)}/></label>
{collectionMode&&<label className={p6Typography.label}>{collectionsCopy.form.expectedCollection}<P6DateInput aria-label={collectionsCopy.form.expectedCollection} value={financeForm.forecast_collection_date} onValueChange={value=>setFinanceForm(current=>current?{...current,forecast_collection_date:value}:current)}/></label>}
<label className={p6Typography.label}>{localizedRegister?collectionsCopy.form.owner:isValuation?valuationCopy.form.owner:'Responsable recouvrement'}<input className={`${hrInputClassName} mt-1 w-full`} value={financeForm.collection_owner_name} onChange={(event) => setFinanceForm({ ...financeForm, collection_owner_name: event.target.value })} /></label>
<label className={p6Typography.label + " md:col-span-2 xl:col-span-3"}>{localizedRegister?collectionsCopy.form.comment:isValuation?valuationCopy.form.comment:'Commentaire / litige'}<textarea className={`${hrInputClassName} mt-1 h-24 w-full py-3`} value={financeForm.comment} onChange={(event) => setFinanceForm({ ...financeForm, comment: event.target.value })} /></label></div>{saveError && <div role="alert" className="mx-5 mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700">{saveError}</div>}
    </ResourceFormShell> : expenseForm&&expenseEditorScope===expenseScopeKey ? <ResourceFormShell
      title={expenseForm.id?expenseFormCopy.edit:expenseFormCopy.create}
      description={atomicExpense?expenseCopy.personal.description:expenseFormCopy.description} dirty={expenseDirty}
      busy={saving||expenseOpening} readOnly={expenseSaveNeedsReview} valid={!expenseValidation} disabledReason={expenseValidation}
      submitLabel={expenseFormCopy.save} onClose={closeExpense} onSubmit={event=>{event.preventDefault();return saveExpense();}}
      afterForm={pendingExpenseDraft?<div className="p-5"><P6CoverageNotice title={expenseCopy.readback.title} tone="warning"
        action={<P6Button disabled={saving} onClick={()=>void runAtomicExpense(pendingExpenseDraft)}>
          {pendingExpenseDraft.receipt?expenseCopy.readback.verify:expenseCopy.personal.retryExact}
        </P6Button>}>
        {pendingExpenseDraft.receipt?expenseCopy.personal.receiptPending:expenseCopy.personal.savePending}
      </P6CoverageNotice></div>:expenseReadback&&<div className="p-5"><P6CoverageNotice
        title={expenseCopy.readback.title} tone={expenseReadback.state === 'observed' ? 'info' : 'warning'}
        action={expenseReadback.state === 'observed' && scopedSourceRows.some(row=>row.id===expenseReadback.expected.reportId)
          ? <P6Button disabled={saving} onClick={openObservedExpense}>{expenseCopy.readback.open}</P6Button>
          : <P6Button disabled={saving} onClick={()=>void verifyExpenseObservation()}>{expenseCopy.readback.verify}</P6Button>}>
        {expenseCopy.readback[expenseReadback.state]}
      </P6CoverageNotice></div>}>
      <fieldset disabled={expenseSaveNeedsReview} className="min-w-0">
      <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-4">
        <label className="block text-sm">{expenseFormCopy.fields.employee_id}
          <select className={hrSelectClassName} value={expenseForm.employee_id} disabled={Boolean(atomicExpense)}
            onChange={event=>setExpenseForm({...expenseForm,employee_id:event.target.value})}>
            {atomicExpense?<option value={expenseForm.employee_id}>{expenseForm.employee_name}</option>:<>
              <option value="">{expenseFormCopy.select}</option>
              {(data?.employees??[]).map(row=><option key={row.id} value={row.id}>{row.first_name} {row.last_name}</option>)}
            </>}
          </select>
        </label>
        {!atomicExpense&&<label className="block text-sm">{expenseFormCopy.fields.employee_name}
          <input className={hrInputClassName} value={expenseForm.employee_name}
            onChange={event=>setExpenseForm({...expenseForm,employee_name:event.target.value,employee_id:""})}/>
        </label>}
        <label className="block text-sm">{expenseFormCopy.fields.expense_month}
          <P6MonthInput label={expenseFormCopy.fields.expense_month} value={expenseForm.expense_month}
            disabled={Boolean(atomicExpense&&(expenseForm.id||expenseDirty||expenseOpening))}
            onValueChange={value=>{
              if(atomicExpense) {
                if(value!==expenseForm.expense_month) void editExpense(undefined,value,true);
              } else setExpenseForm(current=>current?{...current,expense_month:value}:current);
            }}/>
        </label>
        <label className="block text-sm">{expenseFormCopy.fields.project_id}
          <select className={hrSelectClassName} value={expenseForm.project_id}
            onChange={event=>setExpenseForm({...expenseForm,project_id:event.target.value,
              billable_to_client:atomicExpense&&!event.target.value?false:expenseForm.billable_to_client})}>
            <option value="">{expenseFormCopy.outsideProject}</option>
            {projects.map(row=><option key={row.id} value={row.id}>{row.code} · {row.name||row.title}</option>)}
          </select>
        </label>
        {!atomicExpense&&(['employee_number','company_name','agency_name','client_name'] as const).map(field=>
          <label key={field} className="block text-sm">{expenseFormCopy.fields[field]}
            <input className={hrInputClassName} value={expenseForm[field]}
              onChange={event=>setExpenseForm({...expenseForm,[field]:event.target.value})}/>
          </label>)}
        {!atomicExpense&&(['manager_comment','finance_comment'] as const).map(field=>
          <label key={field} className="block text-sm md:col-span-2">{expenseFormCopy.fields[field]}
            <textarea rows={2} className={hrInputClassName} value={expenseForm[field]}
              onChange={event=>setExpenseForm({...expenseForm,[field]:event.target.value})}/>
          </label>)}
        <label className="block text-sm">{expenseFormCopy.fields.status}
          <select className={hrSelectClassName} value={expenseForm.status} disabled={Boolean(atomicExpense)}
            onChange={event=>setExpenseForm({...expenseForm,status:event.target.value})}>
            {Object.entries(expenseFormCopy.statuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={expenseForm.billable_to_client} disabled={Boolean(atomicExpense&&!expenseForm.project_id)}
            onChange={event=>setExpenseForm({...expenseForm,billable_to_client:event.target.checked})}/>
          {expenseFormCopy.fields.billable_to_client}
        </label>
      </div>
      <div className="space-y-4 px-5 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{expenseFormCopy.lineTitle}</h3>
          <P6Button type="button" onClick={()=>setLines(current=>[...current,newLine(
            atomicExpense&&monthKey(expenseToday)!==expenseForm.expense_month?expenseForm.expense_month+"-01":expenseToday
          )])}>{expenseFormCopy.add}</P6Button>
        </div>
        {lines.map((line,index)=><section key={line.editorKey} className="grid gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700 md:grid-cols-2 xl:grid-cols-4">
          <label className="block text-sm">{expenseFormCopy.date(index+1)}
            <P6DateInput aria-label={expenseFormCopy.date(index+1)} value={line.expense_date}
              onValueChange={value=>updateExpenseLine(line.editorKey,{expense_date:value})}/>
          </label>
          <label className="block text-sm">{expenseFormCopy.nature}
            <select className={hrSelectClassName} value={line.nature}
              onChange={event=>updateExpenseLine(line.editorKey,{nature:event.target.value})}>
              {!Object.hasOwn(expenseFormCopy.natures,line.nature)&&<option value={line.nature}>{line.nature}</option>}
              {Object.entries(expenseFormCopy.natures).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label className="block text-sm">{expenseFormCopy.supplier}
            <input className={hrInputClassName} value={line.supplier_name}
              onChange={event=>updateExpenseLine(line.editorKey,{supplier_name:event.target.value})}/>
          </label>
          <label className="block text-sm">{expenseFormCopy.justification}
            <input className={hrInputClassName} value={line.justification}
              onChange={event=>updateExpenseLine(line.editorKey,{justification:event.target.value})}/>
          </label>
          <label className="block text-sm">{expenseFormCopy.lineProject}
            <select className={hrSelectClassName} value={line.project_id}
              onChange={event=>updateExpenseLine(line.editorKey,{project_id:event.target.value})}>
              <option value="">{expenseFormCopy.sameProject}</option>
              {projects.map(row=><option key={row.id} value={row.id}>{row.code} · {row.name||row.title}</option>)}
            </select>
          </label>
          {(['amount_excluding_tax','vat_amount','amount_including_tax'] as const).map(field=>
            <label className="block text-sm" key={field}>{expenseFormCopy[field]}
              <input type="number" step={atomicExpense?"0.01":"any"} className={hrInputClassName} value={line[field]}
                readOnly={line.currency!=='EUR'||Boolean(atomicExpense&&field==='amount_including_tax')}
                onChange={event=>updateExpenseLine(line.editorKey,{[field]:event.target.value})}/>
            </label>)}
          <label className="block text-sm">{expenseFormCopy.receipt}
            <select className={hrSelectClassName} value={line.receipt_status} disabled={Boolean(atomicExpense)}
              onChange={event=>updateExpenseLine(line.editorKey,{receipt_status:event.target.value})}>
              {Object.entries(expenseFormCopy.receipts).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <p className="self-center text-sm">{expenseFormCopy.currency} · {line.currency||expenseFormCopy.unknownCurrency}</p>
          <div className="flex justify-end md:col-span-2">
            <P6Button type="button" disabled={lines.length===1}
              onClick={()=>setLines(current=>current.filter(item=>item.editorKey!==line.editorKey))}>
              <Trash2 size={16} aria-hidden/>{expenseFormCopy.remove}
            </P6Button>
          </div>
          {line.currency!=='EUR'&&<p className="text-sm text-slate-600 dark:text-slate-300 md:col-span-2 xl:col-span-4">{expenseFormCopy.preserved}</p>}
        </section>)}
        {expenseDraftTotal===null?<p role="status" className="text-sm">{expenseFormCopy.totalUnavailable}</p>
          :<p className="text-right text-sm font-semibold">{expenseFormCopy.total} · {expenseMoney(expenseDraftTotal)}</p>}
      </div>
      {saveError&&<p role="alert" className="mx-5 mb-4 text-sm text-rose-700 dark:text-rose-300">{saveError}</p>}
      </fieldset>
    </ResourceFormShell> : null,
    kpis: expenseSummary ? <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <HrMetricCard icon={ReceiptText} label={expenseCopy.metrics.count} value={formatP6Number(expenseSummary.count,{locale:collectionsLocale})} description={expenseCopy.metrics.countDescription} meaning="context"/>
      <HrMetricCard icon={CircleDollarSign} label={expenseCopy.metrics.total} value={expenseMoney(expenseSummary.total)} description={expenseCopy.metrics.totalDescription} accent="sky"/>
      <HrMetricCard icon={WalletCards} label={expenseCopy.metrics.paid} value={expenseMoney(expenseSummary.paid)} description={expenseCopy.metrics.paidDescription} meaning={(expenseSummary.paid??0)>0?'completed':'volume'}/>
      <HrMetricCard icon={AlertTriangle} label={expenseCopy.metrics.review} value={formatP6Number(expenseSummary.inReview,{locale:collectionsLocale})} description={expenseCopy.metrics.reviewDescription} meaning={expenseSummary.inReview>0?'review':'volume'}/>
    </section> : <div className="min-w-0 space-y-1.5">
      <section data-finance-metrics className={isCollection
        ? "grid min-w-0 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 [&_[data-golden-kpi]]:min-h-[4.25rem] [&_[data-golden-kpi]]:gap-2 [&_[data-golden-kpi]]:p-2.5 [&_[data-golden-kpi]>span]:size-8"
        : "grid gap-4 md:grid-cols-2 xl:grid-cols-4"}>
        {amountMetrics.map(metric => {
          const available=![String(collectionsCopy.values.unavailable),String(valuationCopy.values.notComputable)].includes(metric.value);
          const meaning=('meaning' in metric ? metric.meaning : undefined) ?? (metric.icon===AlertTriangle?'review':metric.icon===TrendingUp||metric.icon===WalletCards?'context':'volume');
          return <HrMetricCard key={metric.label} {...metric} meaning={meaning} available={available}/>;
        })}
      </section>
      {isCollection && <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">{currencyCoverageLabel}</p>}
    </div>,
    scope: inTimeCosts || inDelivery ? <GoldenFilterPanel active={Boolean(projectFilter||monthFilter||inTimeCosts&&(yearFilter||workspace.time_cost_status))} onReset={resetFilters}>
      <div className="grid gap-3 sm:grid-cols-2">
        <select aria-label={filterCopy.project} className={hrSelectClassName} value={projectFilter} onChange={event=>setProjectFilter(event.target.value)}>
          <option value="">{filterCopy.allProjects}</option>
          {projects.map(project=><option key={project.id} value={project.id}>{project.code} · {project.name}</option>)}
        </select>
        {inTimeCosts ? <select aria-label={filterCopy.year} className={hrSelectClassName} value={yearFilter} onChange={event=>setWorkspace({finance_year:event.target.value,finance_month:""})}>
          <option value="">{filterCopy.allYears}</option>
          {Array.from(new Set([...years,...(yearFilter?[yearFilter]:[])])).map(year=><option key={year}>{year}</option>)}
        </select> : <select aria-label={workflowCopy.month} className={hrSelectClassName} value={monthFilter} onChange={event=>setWorkspace({finance_month:event.target.value})}>
          <option value="">{workflowCopy.allMonths}</option>
          {[...new Set([...months,...(monthFilter?[monthFilter]:[])])].map(month=><option key={month} value={month}>{collectionMonth(month+"-01")}</option>)}
        </select>}
      </div>
    </GoldenFilterPanel> : <P6FilterBar search={search} onSearch={setSearch} active={filtersActive} onReset={resetFilters} resultCount={visible.length} totalCount={requestedInvoice?scopedSourceRows.length:sourceRows.length}>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <select aria-label={filterCopy.project} className={hrSelectClassName} value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
          <option value="">{filterCopy.allProjects}</option>
          {projects.map(row => <option key={row.id} value={row.id}>{row.code} · {row.name || row.title}</option>)}
        </select>
        <select aria-label={filterCopy.year} className={hrSelectClassName} value={yearFilter} onChange={(event) => setWorkspace({finance_year:event.target.value})}>
          <option value="">{filterCopy.allYears}</option>
          {years.map((year) => <option key={year}>{year}</option>)}
        </select>
        {expensesOnly&&monthlyDraftSource?.kind==='atomic'
          ? <P6MonthInput label={workflowCopy.month} value={monthFilter} onValueChange={month=>setWorkspace({finance_month:month})}/>
          : <select aria-label={workflowCopy.month} className={hrSelectClassName} value={monthFilter} onChange={event=>setWorkspace({finance_month:event.target.value})}>
            <option value="">{workflowCopy.allMonths}</option>
            {[...new Set([...months,...(monthFilter?[monthFilter]:[])])].map(month=><option key={month} value={month}>{collectionMonth(month+"-01")}</option>)}
          </select>}
        {(clients.length>0||clientFilter)&&<select aria-label={workflowCopy.client} className={hrSelectClassName} value={effectiveClientFilter} onChange={event=>setWorkspace({finance_client:event.target.value})}>
          <option value="">{workflowCopy.allClients}</option>
          {clients.map(([id,label])=><option key={id} value={id}>{label}</option>)}
          {effectiveClientFilter&&!clients.some(([id])=>id===effectiveClientFilter)&&<option value={effectiveClientFilter}>{workflowCopy.unavailableClient}</option>}
        </select>}
        {(valuationCurrencies.length>1||currencyFilter)&&<select aria-label={workflowCopy.currency} className={hrSelectClassName}
          value={currencyFilter??""} onChange={event=>setWorkspace({finance_currency:event.target.value})}>
          <option value="">{workflowCopy.allCurrencies}</option>
          {[...new Set([...valuationCurrencies,...(currencyFilter?[currencyFilter]:[])])].map(currency=>
            <option key={currency} value={currency}>{currency==="unknown"?workflowCopy.unknownCurrency:currency}</option>)}
        </select>}
        <select aria-label={filterCopy.status} className={hrSelectClassName} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="">{filterCopy.allStatuses}</option>
          {statusOptions.map((status) => <option key={status.key} value={status.key}>{status.label}</option>)}
        </select>
      </div>
    </P6FilterBar>,
    selector: workflowSelector,
  }}>
    {timeCostsInContent}
    {inDelivery && canWrite && activeFinanceScope && organizationId && <FinanceBillingDraftForm key={organizationId+section} organizationId={organizationId} kind={section==="billing-requests"?"bdf":"bl"} />}
    {inDelivery && activeFinanceScope && organizationId && <FinanceBillingDocumentRegister
      organizationId={organizationId} kind={section==="billing-requests"?"bdf":"bl"} projects={projects}
      projectId={projectFilter||undefined} month={monthFilter||undefined} year={yearFilter||undefined} />}
    {(inInvoices || collectionMode && (inOperations || inAging) && tab==="pilotage")
      && activeFinanceScope && organizationId && expenseActorId && (!requestedInvoice || requestedInvoice.reference) && <FinanceIssuedInvoiceRegister
      key={JSON.stringify([organizationId,expenseActorId,inInvoices,projectFilter,monthFilter,yearFilter,requestedInvoice?.reference,currencyFilter])}
      organizationId={organizationId} actorId={expenseActorId} mode={inInvoices?"billing":"collections"}
      language={language==="EN"?"EN":"FR"} projectId={projectFilter||undefined} window={financeIssuedInvoiceWindow(monthFilter,yearFilter)}
      referenceFilter={requestedInvoice?.reference} currencyFilter={currencyFilter||undefined}/>}
    {inDelivery && <FinanceBillingDeliveryReview orgId={orgId} project={focusedProject} month={monthFilter || undefined} periods={data?.periods} year={yearFilter || undefined} kind={section==="billing-requests"?"request":"delivery"} />}
    {inTimeCosts && !canShowTimeCosts && <P6EmptyState title={language==='EN'?'Time cost access restricted':'Accès aux coûts de temps restreint'}/>}
    {requestedInvoice && <P6CoverageNotice title={collectionMode?collectionsCopy.invoiceScope.title:collectionsCopy.periodSource.title}
      tone={scopedSourceRows.length?'info':'warning'}
      action={<P6Button onClick={() => setWorkspace({finance_period:"",finance_invoice:"",finance_record:"",finance_origin:"",finance_report_origin:"",finance_report_project:"",finance_report_filters:"",finance_billing_period:"",finance_billing_filters:""})}>{collectionsCopy.invoiceScope.clear}</P6Button>}>
      {!scopedSourceRows.length?collectionsCopy.periodSource.unavailable:collectionMode?collectionsCopy.invoiceScope.description:collectionsCopy.periodSource.description}
    </P6CoverageNotice>}
    {recordUnavailable&&<P6CoverageNotice title={collectionsCopy.recordUnavailable.title} tone="warning"
      action={<P6Button variant="secondary" onClick={()=>setSelected(null)}>{collectionsCopy.recordUnavailable.clear}</P6Button>}>
      {collectionsCopy.recordUnavailable.description}
    </P6CoverageNotice>}
    {cashReceiptExitState&&<P6CoverageNotice title={cashCopy.receiptsExit[cashReceiptExitState].title} tone="info"
      action={<P6Button variant="secondary" onClick={()=>setSelected(null)}>{cashCopy.back}</P6Button>}>
      {cashCopy.receiptsExit[cashReceiptExitState].description}
    </P6CoverageNotice>}
    {isCash&&<P6CoverageNotice title={cashCopy.provenance} tone="info">{cashCopy.method} {cashCopy.impact}</P6CoverageNotice>}
    {cashCheckActive&&<P6CoverageNotice title={cashCopy.reconcile} action={<P6Button variant="secondary" onClick={()=>setWorkspace({finance_section:'operations',finance_view:"alerts",finance_cash_check:""})}>{cashCopy.back}</P6Button>}>{cashCopy.flagged(cashReconciliationRows.length)}</P6CoverageNotice>}
    {cashReceiptCheckActive&&<P6CoverageNotice title={cashCopy.receiptsReconcile} action={<P6Button variant="secondary" onClick={()=>setWorkspace({finance_section:'operations',finance_view:"alerts",finance_cash_check:""})}>{cashCopy.back}</P6Button>}>{cashCopy.receiptsFlagged(cashReceiptReconciliationRows.length,reconciliationSummary.measured,reconciliationSummary.unavailable)}</P6CoverageNotice>}
    {collectionAlert&&<P6CoverageNotice title={collectionsCopy.alerts.items[collectionAlert].title} action={<P6Button variant="secondary" onClick={()=>setWorkspace({finance_section:'operations',finance_view:'alerts',finance_alert:''})}>{collectionsCopy.alerts.back}</P6Button>}>{collectionsCopy.alerts.items[collectionAlert].recommendation}</P6CoverageNotice>}
    {valuationAlert&&<P6CoverageNotice title={valuationCopy.signal.items[valuationAlert].title}
        action={<P6Button variant="secondary" onClick={()=>setWorkspace({finance_section:'operations',finance_view:'alerts',finance_alert:'',finance_record:''})}>{valuationCopy.signal.back}</P6Button>}>
      {valuationCopy.signal.items[valuationAlert].cause}
    </P6CoverageNotice>}
    {isValuation&&inOperations&&tab==='analyses'&&<div className="flex flex-wrap gap-2">
      <P6Button variant="secondary" onClick={()=>setWorkspace({finance_section:'forecast',finance_view:'analyses'})}>{workflowCopy.forecastChart}</P6Button>
      <P6Button variant="secondary" onClick={()=>setWorkspace({finance_section:'profitability',finance_view:'analyses'})}>{workflowCopy.profitability.title}</P6Button>
    </div>}
    {inCutOff&&tab==='summary'&&<div className="flex flex-wrap gap-2">
      <P6Button variant="secondary" onClick={()=>setWorkspace({finance_section:'cutoff',finance_view:'analyses'})}>{cutOff.trend}</P6Button>
      <P6Button variant="secondary" onClick={()=>setWorkspace({finance_section:'cutoff',finance_view:'pilotage'})}>{workflowCopy.cutOffRegister}</P6Button>
    </div>}
    {(inProduction&&tab==="summary" || inPerformanceSummary)&&<FinancePerformanceCoverage
      language={language==="EN"?"EN":"FR"} reference={productionReference} windows={productionWindows}
      organizationScope={unfilteredPerformance&&!projectFilter}
      projectCostId={unfilteredPerformance?projectFilter||null:null}/>}
    {inCutOff&&(tab==="summary"||tab==="alerts")&&
      <P6CoverageNotice title={workflowCopy.expenseCutOffUnavailable} tone="info">{workflowCopy.expenseCutOffSources}</P6CoverageNotice>}
    {legacyCutOff&&
      <HrSectionCard icon={ReceiptText} title={cutOff.title} description={cutOff.scope}>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-sm">{cutOff.recognised}</dt><dd className="font-semibold">{aggregateMoney(totals.production)}</dd></div>
          <div><dt className="text-sm">{cutOff.invoiced}</dt><dd className="font-semibold">{aggregateMoney(totals.invoiced)}</dd></div>
          <div><dt className="text-sm">{cutOff.fae}</dt><dd className="font-semibold">{aggregateMoney(totals.unbilled)}</dd><p className="text-xs">{cutOff.faeDescription}</p></div>
          <div><dt className="text-sm">{cutOff.pca}</dt><dd className="font-semibold">{aggregateMoney(totals.pca)}</dd><p className="text-xs">{cutOff.pcaDescription}</p></div>
        </dl>
      </HrSectionCard>}
    {showClosure && <FinanceClosureReview
      organizationId={organizationId}
      language={language === "EN" ? "EN" : "FR"}
      rows={closureRows}
      contextRows={closureContextRows}
      showCutOff={showClosureReview}
      showCashCoverage={showCashCoverage}
      cashReceiptsView={cashReceiptsView}
      cashReportingDate={asOf}
      workingCapitalScope={showCashCoverage && data?.organization ? {
        organizationId, organizationName: data.organization.name, reportingDate: asOf,
        currencies: financeCollectionCurrencyCoverage(periods.map(row => row.currency)).currencies,
      } : undefined}
      receivables={consolidatedCurrency && totals.outstanding !== null ? consolidatedMoney(totals.outstanding) : null}
      onOpenPeriod={id => {
        const source = (cashReceiptsView ? scopedRows : visible).find(row => row.id === id);
        if (source) setSelected(source);
      }}
      canCopy={activeFinanceScope && exportAuthority.data?.canRead === true}
      canExport={activeFinanceScope && exportAuthority.data?.canRead === true && exportAuthority.data?.canExport === true}
    />}
    {reimbursementPeriod&&expenseActorId&&<FinanceTreasuryReimbursements
      organizationId={organizationId} actorId={expenseActorId} period={reimbursementPeriod} language={english?"EN":"FR"}/>}
    {inForecast&&activeFinanceScope&&expenseActorId&&<FinanceBudgetHistory key={organizationId+":"+expenseActorId+":"+(focusedProject?.id??"")} organizationId={organizationId} projectId={focusedProject?.id} actorId={expenseActorId} language={english?"EN":"FR"}/>}
    {forecastPeriods&&forecastPeriods.excludedPeriodCount>0&&<P6CoverageNotice title={valuationCopy.charts.coverage} tone="warning">
      {workflowCopy.forecastExcluded(forecastPeriods.excludedPeriodCount)}
    </P6CoverageNotice>}
    {forecastPeriods&&showDecisionCharts&&<P6ChartGrid>
      {!currencyBlocksAggregation&&consolidatedCurrency&&financeSeriesCoverage(forecastRows,["baseline","eac"]).hasValues
        ? <HrChartCard title={workflowCopy.forecastChart} description={workflowCopy.forecastChartDetails}
          exportConfig={{type:"bar",data:forecastRows,nameKey:"project",series:forecastSeries,unit:consolidatedCurrency}}>
          <ResponsiveContainer width="100%" height="100%"><BarChart data={forecastRows} accessibilityLayer>
            <CartesianGrid {...p6ChartGrid}/><XAxis dataKey="project"/><YAxis tickFormatter={value=>moneyAxis.format(value)}/>
            <Tooltip formatter={value=>consolidatedMoney(value)}/><Legend/>
            {forecastSeries.map(series=><Bar {...p6ChartMotion} key={series.key} dataKey={series.key} name={series.label} fill={series.color} radius={[5,5,0,0]}/>)}
          </BarChart></ResponsiveContainer>
        </HrChartCard>
        : <HrSectionCard icon={TrendingUp} title={workflowCopy.forecastChart} description={workflowCopy.forecastChartDetails}>
          <P6EmptyState title={valuationCopy.charts.notComputable} description={currencyBlocksAggregation?collectionsCopy.currencyCoverage.chartUnavailable:collectionsCopy.analysis.noAmount}/>
        </HrSectionCard>}
      {consolidatedCurrency&&financeSeriesCoverage(costTrajectory,["etc","eac"]).hasValues&&
        <HrChartCard title={workflowCopy.trajectory} description={workflowCopy.trajectoryDetails}
          exportConfig={{type:"line",data:costTrajectory,nameKey:"month",series:trajectorySeries,unit:consolidatedCurrency}}>
          <ResponsiveContainer width="100%" height="100%"><LineChart data={costTrajectory} accessibilityLayer>
            <CartesianGrid {...p6ChartGrid}/><XAxis dataKey="month"/><YAxis tickFormatter={value=>moneyAxis.format(value)}/>
            <Tooltip formatter={value=>consolidatedMoney(value)}/><Legend/>
            {trajectorySeries.map(series=><Line {...p6ChartMotion} key={series.key} dataKey={series.key} name={series.label} stroke={series.color} strokeWidth={2} connectNulls={false}/>)}
          </LineChart></ResponsiveContainer>
        </HrChartCard>}
      {consolidatedCurrency&&financeSeriesCoverage(forecastCostRows, ["forecast","actual"]).hasValues&&
        <HrChartCard title={workflowCopy.periodCostChart} description={workflowCopy.periodCostChartDetails}
          exportConfig={{type:"bar",data:forecastCostRows,nameKey:"label",series:periodCostSeries,unit:consolidatedCurrency}}>
          <ResponsiveContainer width="100%" height="100%"><BarChart data={forecastCostRows} accessibilityLayer>
            <CartesianGrid {...p6ChartGrid}/><XAxis dataKey="label"/><YAxis tickFormatter={value=>moneyAxis.format(value)}/>
            <Tooltip formatter={value=>consolidatedMoney(value)}/><Legend/>
            {periodCostSeries.map(series=><Bar {...p6ChartMotion} key={series.key} dataKey={series.key} name={series.label} fill={series.color} radius={[5,5,0,0]}/>)}
          </BarChart></ResponsiveContainer>
        </HrChartCard>}
    </P6ChartGrid>}
    {aging&&<div className="space-y-3">
      <P6CoverageNotice title={workflowCopy.aging} tone={aging.unavailableCount?"warning":"info"}>
        {workflowCopy.agingAsOf(collectionDate(asOf))} {agingEvidence.method} {aging.unavailableCount>0&&workflowCopy.agingUnknown(aging.unavailableCount)}
      </P6CoverageNotice>
      <div role="group" className="flex flex-wrap gap-2" aria-label={workflowCopy.aging}>
        <P6Button aria-pressed={!ageBand} variant={!ageBand?"primary":"secondary"} onClick={()=>setWorkspace({finance_aging:"",finance_record:""})}>{workflowCopy.allBands}</P6Button>
        {aging.bands.filter(band=>band.count>0||ageBand===band.band).map(band=><P6Button key={band.band}
          variant={ageBand===band.band?"primary":"secondary"} aria-pressed={ageBand===band.band}
          onClick={()=>setWorkspace({finance_aging:band.band,finance_record:""})}>{workflowCopy.bands[band.band]} ({band.count})</P6Button>)}
      </div>
      {showDecisionCharts&&visible.length===0&&<P6EmptyState title={workflowCopy.agingEmpty}/>}
      {showDecisionCharts&&(visible.length>0&&consolidatedCurrency?<P6ChartGrid>
        <HrChartCard title={workflowCopy.agingChart} description={workflowCopy.agingRegisterDetails}
          exportConfig={{type:"bar",data:agingRows,nameKey:"band",series:agingSeries,unit:consolidatedCurrency,columnLabels:{band:workflowCopy.aging,invoices:workflowCopy.invoiceCount}}}>
          <ResponsiveContainer width="100%" height="100%"><BarChart data={agingRows} layout="vertical" accessibilityLayer>
            <CartesianGrid {...p6ChartGrid}/><XAxis type="number" tickFormatter={value=>moneyAxis.format(value)}/><YAxis dataKey="band" type="category" width={104}/>
            <Tooltip formatter={value=>consolidatedMoney(value)}/>
            <Bar {...p6ChartMotion} dataKey="amount" name={agingSeries[0].label} fill={agingSeries[0].color} radius={[0,5,5,0]}/>
          </BarChart></ResponsiveContainer>
        </HrChartCard>
      </P6ChartGrid>:visible.length>0&&<P6CoverageNotice title={collectionsCopy.currencyCoverage.chartUnavailable} tone="warning">{currencyCoverageLabel}</P6CoverageNotice>)}
    </div>}
    {inProfitability&&<FinanceProfitability
      sources={visible.flatMap(row=>row.kind==="period"?[{
        projectId:row.project_id??"", projectLabel:`${row.displayCode} · ${row.displayName}`,
        clientId:clientIdOf(row), clientLabel:clientOf(row), currency:row.currency, period:row.period,
      }]:[])}
      dimension={profitabilityDimension} onDimensionChange={finance_profit_axis=>setWorkspace({finance_profit_axis})}
      onOpenPeriods={(id,currency)=>setWorkspace({
        ...(profitabilityDimension==="project"?financeProjectScopeTransition(id):{finance_client:id}),
        finance_section:"operations",finance_view:"pilotage",finance_alert:"",finance_record:"",finance_currency:currency??"unknown",
      })}
      locale={collectionsLocale} chartMode={tab==="analyses"}
      searchControl={{value:search,onChange:setSearch,rowsAlreadyFiltered:true}}
      viewControl={{value:view,onChange:finance_layout=>setWorkspace({finance_layout})}}
      canCopy={activeFinanceScope&&exportAuthority.data?.canRead===true}
      canExport={activeFinanceScope&&exportAuthority.data?.canRead===true&&exportAuthority.data?.canExport===true}/>}
    {collectionMode&&inOperations&&tab==='pilotage'&&activeFinanceScope&&expenseActorId&&
      <FinanceCollectionDso scope={{tenant:organizationId,actor:expenseActorId,locale:collectionsLocale}}
        periodIds={visible.filter(row=>row.kind==='period').map(row=>row.id)}/>}
    {!inProfitability&&!inTimeCosts&&!inDelivery&&(tab === "pilotage"||tab==="summary"&&!inProduction&&!inCutOff) && <P6DataTable<RegisterRow>
      label={registerTitle} legend={registerDescription} rows={visible} columns={registerColumns()}
      actions={registerActions} onSelect={setSelected} selectedId={selected?.id} stickyActions
      contextKey={'finance-'+mode+'-'+section} selectablePageSize pageSize={10}
      searchControl={{value:search,onChange:setSearch,rowsAlreadyFiltered:true}}
      viewControl={{value:view,onChange:finance_layout=>setWorkspace({finance_layout})}}
      renderCard={renderRegisterCard} emptyTitle={registerEmpty} copyMode="data"
      canCopy={activeFinanceScope&&exportAuthority.data?.canRead===true}
      canExport={activeFinanceScope&&exportAuthority.data?.canRead===true&&exportAuthority.data?.canExport===true}
      exportConfig={{fileName:'onepilot-finance-'+mode,sheetName:page.title,columns:exportColumns}}
      toolbarActions={Object.values(columnFilters).some(values=>values.length)&&<P6Button variant="secondary" onClick={()=>setColumnFilters({})}>
        {getP6SurfaceCopy(language==='EN'?'EN':'FR').clearColumns}
      </P6Button>}/>}

    {expensesOnly&&tab==="pilotage"&&expenseWorkflowScope&&<FinanceExpenseWorkflowRegister
      key={expenseScopeKey+displayedExpenseMonth} scope={expenseWorkflowScope}/>}
    {tab === "analyses" && expenseSummary && <ExpenseCharts rows={expenseSummary.months} locale={collectionsLocale} copy={expenseCopy} />}
    {(inOperations || inProduction) && tab === "analyses" && !expenseSummary && <div className="space-y-3">
      {(currencyBlocksAggregation||financeSummary.undatedPeriodCount>0||financeChartCoverage.hasGaps||financeTrendCoverage.hasGaps)&&
        <P6CoverageNotice title={isValuation?valuationCopy.charts.coverage:language==='EN'?'Financial chart coverage':'Couverture des graphiques financiers'} tone={currencyBlocksAggregation||financeSummary.undatedPeriodCount>0?'warning':'info'}>
          {currencyBlocksAggregation&&<p>{currencyCoverageLabel}</p>}
          {financeSummary.undatedPeriodCount>0&&<p>{projectCurrencyMeasures?collectionsCopy.analysis.undated(financeSummary.undatedPeriodCount):
            language==='EN'? `${financeSummary.undatedPeriodCount} periods have missing or invalid dates and are excluded from the chart. Recorded amounts still contribute to totals.`:
              `${financeSummary.undatedPeriodCount} périodes sans date valide sont exclues du graphique. Leurs montants renseignés restent inclus dans les totaux.`}</p>}
          {(financeChartCoverage.hasGaps||financeTrendCoverage.hasGaps)&&<p>{projectCurrencyMeasures?collectionsCopy.analysis.gaps:
            language==='EN'?'Unrecorded amounts appear as missing values.':'Les montants non renseignés apparaissent comme des valeurs manquantes.'}</p>}
        </P6CoverageNotice>}
      <P6ChartGrid>
        {financeChartCoverage.hasValues&&!currencyBlocksAggregation ? <HrChartCard title={chartTitle}
          description={isPerformanceChart?overviewCopy.performanceDescription(consolidatedCurrency as string):collectionsCopy.analysis.descriptionForCurrency(consolidatedCurrency as string)}
          exportConfig={isPerformanceChart
            ? {type:"bar", data:chartData, nameKey:"month", series:performanceExportSeries, unit:consolidatedCurrency ?? undefined}
            : {type:"bar", data:monthly, nameKey:"month", series:chartExportSeries}}>
          <ResponsiveContainer width="100%" height="100%">
            {isPerformanceChart ? <ComposedChart data={chartData} accessibilityLayer margin={{top:24,right:8,left:0,bottom:4}}>
              <CartesianGrid {...p6ChartGrid} />
              <XAxis dataKey="month" />
              <YAxis yAxisId="amount" width={76} tickFormatter={value=>moneyAxis.format(value)} />
              <YAxis yAxisId="rate" orientation="right" width={60} domain={([min,max]:readonly [number,number])=>[Math.min(0,min),Math.max(100,max)]} tickFormatter={value=>valuationPercent(value)} />
              <Tooltip formatter={(value,name,item)=>[item.dataKey===marginRateSeries.key?valuationPercent(value):consolidatedMoney(value),name]} />
              <Legend />
              {chartSeries.map(series => <Bar {...p6ChartMotion} key={series.key} yAxisId="amount" dataKey={series.key} name={series.label} fill={series.color} radius={[5,5,0,0]} />)}
              <Line {...p6ChartMotion} yAxisId="rate" dataKey={marginRateSeries.key} name={marginRateSeries.label} stroke={marginRateSeries.color} strokeWidth={2} dot connectNulls={false} />
            </ComposedChart> : <BarChart data={monthly}>
              <CartesianGrid {...p6ChartGrid} />
              <XAxis dataKey="month" /><YAxis />
              <Tooltip formatter={value=>consolidatedMoney(value)} /><Legend />
              {chartSeries.map(series => <Bar key={series.key} dataKey={series.key} name={series.label} fill={series.color} radius={[5,5,0,0]} />)}
            </BarChart>}
          </ResponsiveContainer>
        </HrChartCard> : <HrSectionCard icon={TrendingUp} title={chartTitle} description="">
          <P6EmptyState title={isValuation?valuationCopy.charts.notComputable:collectionsCopy.analysis.notComputable} description={financeChartMessage} />
        </HrSectionCard>}
        {financeTrendCoverage.hasValues&&!currencyBlocksAggregation ? <HrChartCard title={trend.title} description={projectCurrencyMeasures?collectionsCopy.analysis.descriptionForCurrency(consolidatedCurrency as string):overviewCopy.chartDescription}
          exportConfig={{type:"line", data:monthly, nameKey:"month", series:trendExportSeries}}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthly}><CartesianGrid {...p6ChartGrid} />
              <XAxis dataKey="month" /><YAxis />
               <Tooltip formatter={value=>consolidatedMoney(value)} /><Legend />
              {trend.series.map(series => <Line key={series.key} type="monotone" dataKey={series.key} name={series.label} stroke={series.color} strokeWidth={3} />)}
            </LineChart>
          </ResponsiveContainer>
        </HrChartCard> : <HrSectionCard icon={TrendingUp} title={trend.title} description="">
          <P6EmptyState title={isValuation?valuationCopy.charts.notComputable:collectionsCopy.analysis.notComputable} description={financeChartMessage} />
        </HrSectionCard>}
      </P6ChartGrid>
    </div>}
    {(inCutOff || legacyCutOff) && tab === "analyses" && (consolidatedCurrency ? <P6ChartGrid>
          <FinanceCutOffChart title={cutOff.trend} description={cutOff.scope} rows={monthly}
            currency={consolidatedCurrency} axisAmount={value => moneyAxis.format(value)} amount={consolidatedMoney}
            series={[
              {key:"production", label:cutOff.recognised, color:p6ChartMetrics.revenue},
              {key:"invoiced", label:cutOff.invoiced, color:p6ChartMetrics.margin},
            ]}/>
          <FinanceCutOffChart title={cutOff.differences} description={cutOff.scope} rows={monthly}
            currency={consolidatedCurrency} axisAmount={value => moneyAxis.format(value)} amount={consolidatedMoney}
            series={[
              {key:"unbilled", label:cutOff.fae, color:p6ChartMetrics.margin},
              {key:"pca", label:cutOff.pca, color:p6ChartMetrics.cost},
            ]}/>
      </P6ChartGrid> : <P6CoverageNotice title={workflowCopy.cutOffRegister} tone="info">{financeChartMessage}</P6CoverageNotice>)}
    {tab === "alerts" && expenseSummary && expenseReconciliationSummary && <HrSectionCard icon={Bell} title={expenseCopy.alerts.title} description={expenseCopy.alerts.description}><div className="space-y-4"><dl className="grid gap-3 text-sm sm:grid-cols-3"><div><dt>{expenseCopy.metrics.review}</dt><dd>{formatP6Number(expenseSummary.inReview,{locale:collectionsLocale})}</dd></div><div><dt>{expenseCopy.alerts.approved}</dt><dd>{formatP6Number(expenseSummary.approved,{locale:collectionsLocale})}</dd></div><div><dt>{expenseCopy.alerts.rejected}</dt><dd>{formatP6Number(expenseSummary.rejected,{locale:collectionsLocale})}</dd></div></dl><P6BusinessAlert
      tone={expenseReconciliationSummary.total===0?'info':expenseReviewRows.length?'warning':'resolved'} title={expenseCopy.alertTitle}
      observed={expenseReconciliationSummary.total===0?expenseCopy.emptyObserved:expenseCopy.observed(expenseReviewRows.length,expenseReconciliationSummary.total)}
      source={expenseCopy.coverage(expenseReconciliationSummary.measuredLines,expenseReconciliationSummary.lines)} recommendation={`${expenseCopy.alertDescription} ${expenseCopy.fxLimit}`}
      action={expenseReviewRows[0]&&<P6Button onClick={()=>setSelected(expenseReviewRows[0])}>{expenseCopy.open}</P6Button>}/></div></HrSectionCard>}
    {tab === "alerts" && (collectionMode || isBilling) && <HrSectionCard icon={Bell} title={isBilling?billingCopy.alertsTitle:collectionsCopy.alerts.title} description={isBilling?billingCopy.alertsDescription:collectionsCopy.alerts.description}>
      <P6BusinessAlert title={collectionsCopy.followupCoverage.title}
        tone={followUpCoverage.state==='partial'||followUpCoverage.action>0?'warning':'info'}
        observed={followUpCoverageObserved} source={collectionsCopy.followupCoverage.source}
        recommendation={collectionsCopy.followupCoverage.limit}
        action={followUpCoverage.action>0&&<P6Button onClick={()=>setWorkspace({finance_section:'operations',finance_view:'pilotage',finance_alert:'followup_coverage'})}>{collectionsCopy.followupCoverage.action}</P6Button>}/>
      <div className="grid gap-4 xl:grid-cols-3">
        {collectionAlerts.map(alert=>{
          const item=collectionsCopy.alerts.items[alert];
          const measured=alert==='followup'?followUpSummary.amount:alert==='promise'||alert==='closure'?null:alert==='reconcile'?reconciliationSummary.amount:totals[alert];
          const matchingRows=scopedRows.filter(row=>matchesCollectionAlert(row,alert));
          const alertCurrencyCoverage=financeCollectionCurrencyCoverage(matchingRows.map(row=>row.currency));
          const hasRows=matchingRows.length>0;
          const alertAmount=alertCurrencyCoverage.state==='single'?collectionMoney(measured,alertCurrencyCoverage.currency):collectionsCopy.values.unavailable;
          const observed=alert==='closure'?collectionsCopy.alerts.closureObserved(matchingRows.length)
            :alert==='promise'?collectionsCopy.alerts.promiseObserved(promiseSummary.count,promiseSummary.measured,promiseSummary.unavailable,promiseSummary.total)
            :alertCurrencyCoverage.state==='empty'?collectionsCopy.currencyCoverage.empty
              :alertCurrencyCoverage.state!=='single'?collectionsCopy.currencyCoverage.amountUnavailable(matchingRows.length)
                :alert==='followup'?collectionsCopy.alerts.followupObserved(followUpSummary.count,alertAmount)
                  :alert==='reconcile'?(reconciliationSummary.measured?collectionsCopy.alerts.reconcileObserved(reconciliationSummary.count,alertAmount):collectionsCopy.reconciliation.unavailable)
                    :alertAmount;
          const alertCurrencySource=currencyCoverageText(alertCurrencyCoverage);
          return <P6BusinessAlert key={alert} title={item.title} observed={observed}
            tone={alert==='outstanding'||!hasRows?'info':alert==='reconcile'||alert==='closure'?'critical':alert==='overdue'?'risk':'warning'}
            source={alert==='closure'?collectionsCopy.alerts.source+' · '+collectionsCopy.closureNotice.impact:alert==='promise'?collectionsCopy.alerts.promiseSource(promiseSummary.measured,promiseSummary.total):alert==='reconcile'?collectionsCopy.alerts.source+' · '+collectionsCopy.reconciliation.coverage(reconciliationSummary.measured,reconciliationSummary.measured+reconciliationSummary.unavailable)+' · '+alertCurrencySource:collectionsCopy.alerts.source+' · '+alertCurrencySource} recommendation={item.recommendation}
            action={hasRows&&<P6Button aria-label={collectionsCopy.alerts.open+' · '+item.title} onClick={()=>setWorkspace({finance_section:'operations',finance_view:'pilotage',finance_alert:alert})}>{collectionsCopy.alerts.open}</P6Button>}/>;
        })}
      </div>
    </HrSectionCard>}
    {tab==="alerts"&&isCash&&<HrSectionCard icon={Bell} title={cashCopy.alerts} description={cashCopy.impact}>
      <div className="grid gap-4 xl:grid-cols-2"><P6BusinessAlert tone={cashReconciliationRows.length?"warning":"info"} title={cashCopy.reconcile}
        observed={cashCopy.flagged(cashReconciliationRows.length)} source={cashCopy.provenance} cause={cashCopy.method} recommendation={cashCopy.impact}
        action={cashReconciliationRows.length>0&&<P6Button onClick={()=>setWorkspace({finance_section:'operations',finance_view:"pilotage",finance_cash_check:financeCashReconciliation,finance_record:""})}>{cashCopy.review}</P6Button>}/>
      <P6BusinessAlert tone={cashReceiptReconciliationRows.length?"warning":reconciliationSummary.measured>0&&!reconciliationSummary.unavailable?"resolved":"info"} title={cashCopy.receiptsReconcile}
        observed={cashCopy.receiptsFlagged(cashReceiptReconciliationRows.length,reconciliationSummary.measured,reconciliationSummary.unavailable)} source={cashCopy.receiptsSource} cause={cashCopy.receiptsCause} recommendation={cashCopy.receiptsImpact}
        action={cashReceiptReconciliationRows.length>0&&<P6Button onClick={()=>setWorkspace({finance_section:'operations',finance_view:"pilotage",finance_cash_check:financeCashReceiptCheck,finance_record:""})}>{cashCopy.reviewReceipts}</P6Button>}/></div>
    </HrSectionCard>}
    {tab==='alerts'&&isValuation&&<HrSectionCard icon={Bell} title={valuationCopy.alerts.title} description={valuationCopy.alerts.description}>
      {valuationPeriods.length===0?<P6EmptyState title={valuationCopy.signal.empty}/>:<div className="grid gap-4 xl:grid-cols-3">
        {financeValuationAlerts.map(signal=>{
          const item=valuationCopy.signal.items[signal];
          const states=valuationPeriods.map(row=>financeValuationAlertStatus(row.period,signal));
          const affected=states.filter(state=>state===true).length;
          const unavailable=states.filter(state=>state===null).length;
          return <P6BusinessAlert key={signal} title={item.title}
            tone={affected>0?(signal==='valuation-margin'?'critical':'warning'):'info'}
            observed={<>{valuationCopy.signal.measured(affected,states.length)} {unavailable>0&&valuationCopy.signal.partial(unavailable)}</>}
            cause={item.cause} source={valuationCopy.signal.source}
            recommendation={affected>0?item.recommendation:undefined}
            action={affected>0&&<P6Button aria-label={valuationCopy.signal.open+' · '+item.title}
              onClick={()=>setWorkspace({finance_section:'operations',finance_view:'pilotage',finance_alert:signal,finance_record:''})}>{valuationCopy.signal.open}</P6Button>}/>;
        })}
      </div>}
    </HrSectionCard>}
    {tab === "alerts" && mode === "overview" && <HrSectionCard icon={Bell} title={overviewCopy.alerts.title} description={overviewCopy.alerts.description}>
      <div className="grid gap-4 xl:grid-cols-3">
        <P6CoverageNotice title={overviewCopy.alerts.receivables} tone="warning">{overviewCopy.alerts.receivablesDetail(consolidatedMoney(totals.outstanding))}</P6CoverageNotice>
        <P6CoverageNotice title={overviewCopy.alerts.billing} tone="warning">{overviewCopy.alerts.billingDetail(consolidatedMoney(totals.unbilled),consolidatedMoney(totals.pca))}</P6CoverageNotice>
        <P6CoverageNotice title={overviewCopy.alerts.margin} tone="info">{overviewCopy.alerts.marginDetail(valuationPercent(aggregateMarginRate))}</P6CoverageNotice>
      </div>
    </HrSectionCard>}

    {selected && <P6Drawer title={selected.displayName} subtitle={selected.displayCode} onClose={closeSelectedFinanceRecord} size="large" expandable>
    {selected.kind==="expense"&&expenseWorkflowScope&&<div className="px-5 pt-5">
      <FinanceExpenseWorkflowDetail key={expenseScopeKey+selected.id} scope={expenseWorkflowScope} reportId={selected.id}
        onUpdated={()=>{setSelected(null);void monthlyExpenseDraft.refetch();void query.refetch();}}/>
    </div>}
    {selected.kind==='expense'&&<div className="px-5 pt-5"><P6CoverageNotice title={`${expenseCopy.drawerTitle} · ${expenseCopy.states[selected.expense.reconciliation.state]}`} tone={selected.expense.reconciliation.state==='reconciled'?'info':'warning'}>
      <p>{expenseCopy.coverage(selected.expense.reconciliation.measuredLines,selected.expense.reconciliation.lines)}</p>
      <p>{expenseCopy.declared} {expenseMoney(financeExpenseDeclaredAmounts(selected.expense.reconciliation).total)} · {expenseCopy.calculated} {expenseMoney(selected.expense.reconciliation.lineTotal)} · {expenseCopy.variance} {expenseMoney(selected.expense.reconciliation.totalVariance)}</p>
      <p>{expenseCopy.receipts(selected.expense.reconciliation.receipts.available,selected.expense.reconciliation.receipts.missing,selected.expense.reconciliation.receipts.rejected)}</p>
      {(selected.expense.reconciliation.foreignCurrencyLines>0||selected.expense.reconciliation.unknownCurrencyLines>0||selected.expense.reconciliation.unknownComplianceLines>0)&&<p>{expenseCopy.fxLimit}</p>}
    </P6CoverageNotice></div>}
    {isCash&&selected.kind==='period'&&selected.project_id&&active?.id===organizationId&&allowedModules.includes('finance')&&
      <SyntheticStatementMatch organizationId={organizationId} projectId={selected.project_id} periodId={selected.id} locale={collectionsLocale}/>}
    {isCash&&selected.kind==='period'&&selected.period?.invoice_reference&&active?.id===organizationId&&allowedModules.includes('documents')&&
      <InvoiceDocumentLinks organizationId={organizationId} periodId={selected.id} locale={collectionsLocale}/>}
    {selectedClosureError&&<P6CoverageNotice title={collectionsCopy.closureNotice.title} tone="warning">
      {collectionsCopy.errors.closure[selectedClosureError]} {collectionsCopy.closureNotice.impact}
    </P6CoverageNotice>}
    {selectedReceivable&&selectedReconciliation?.state==='complete'&&<P6CoverageNotice title={collectionsCopy.reconciliation.label}>
      <p>{collectionsCopy.reconciliation.balanced} {collectionsCopy.reconciliation.recorded} {collectionMoney(selectedReceivable.outstandingAmount,selected.currency)}.</p>
      <p>{collectionsCopy.reconciliation.statementRequired}</p>
    </P6CoverageNotice>}
    {selectedReceivable&&selectedReconciliation?.state==='invalid_amount'&&<P6CoverageNotice title={collectionsCopy.reconciliation.label} tone="warning">
      {collectionsCopy.reconciliation.invalid_amount}
    </P6CoverageNotice>}
    {selectedReceivable&&selectedReconciliation&&(selectedReconciliation.state==='overcollected'||selectedReconciliation.state==='outstanding_mismatch')&&<P6CoverageNotice title={collectionsCopy.reconciliation.label} tone="warning">
      {collectionsCopy.reconciliation[selectedReconciliation.state]} · {collectionMoney(selectedReconciliation.amount,selected.currency)}. {collectionsCopy.reconciliation.recorded} {collectionMoney(selectedReceivable.outstandingAmount,selected.currency)}. {collectionsCopy.reconciliation.expected} {collectionMoney(selectedReconciliation.expected,selected.currency)}.
    </P6CoverageNotice>}
    {selectedFollowUpReason&&<P6CoverageNotice title={collectionsCopy.alerts.followupDecision} tone="warning">
      {collectionsCopy.alerts.followupReasons[selectedFollowUpReason]}
    </P6CoverageNotice>}
    {selectedPromiseReason&&<P6CoverageNotice title={collectionsCopy.alerts.promiseDecision} tone="warning">
      {collectionsCopy.alerts.promiseReasons[selectedPromiseReason]}
    </P6CoverageNotice>}
    {collectionMode&&selectedReceivable&&active?.id===organizationId&&allowedModules.includes('finance')&&
      <FinanceCollectionReminderPreview key={selected.id} language={language==='EN'?'EN':'FR'} source={{
        invoiceReference:selectedReceivable.invoiceReference,dueDate:selectedReceivable.dueDate,
        outstanding:selectedReceivable.outstanding,currency:selected.currency,collectionStatus:selectedReceivable.status,
        forecastCollectionDate:selectedReceivable.forecastCollectionDate,needsReconciliation:selectedReceiptNeedsReconciliation,
      }}/>}
    {collectionMode&&activeFinanceScope&&expenseActorId&&selected?.kind==='period'&&selected.project_id&&
      selectedReceivable?.invoiceReference&&selected.currency&&selectedPaymentCapacity?.state==='available'&&
      selectedPaymentCapacity.outstanding!==null&&
      <FinanceCollectionEvidence key={organizationId+':'+expenseActorId+':'+selected.id}
        scope={{tenant:organizationId,actor:expenseActorId,locale:collectionsLocale,project:selected.project_id,id:selected.id}}
        reference={selectedReceivable.invoiceReference} maximum={selectedPaymentCapacity.outstanding} canRecord={canPrepareCollectionPayment}
        onRecorded={()=>{void query.refetch();}}/>}
    {canPrepareCollectionPayment&&selected?.kind==='period'&&selected.currency&&selectedPaymentCapacity?.state==='available'&&<section className="mx-5 mt-5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
      <h3 className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">{collectionsCopy.paymentEntry.title}</h3>
      <p className="mt-1 text-xs leading-5 text-emerald-800 dark:text-emerald-200">{collectionsCopy.paymentEntry.description}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="text-xs text-slate-600 dark:text-slate-300">{collectionsCopy.paymentEntry.current}<strong className="mt-1 block text-sm text-slate-950 dark:text-white">{collectionMoney(selectedPaymentCapacity.collected,selected.currency)}</strong></div>
        <div className="text-xs text-slate-600 dark:text-slate-300">{collectionsCopy.paymentEntry.outstanding}<strong className="mt-1 block text-sm text-slate-950 dark:text-white">{collectionMoney(selectedPaymentCapacity.outstanding,selected.currency)}</strong></div>
        <label className="text-xs font-bold text-slate-700 dark:text-slate-200">{collectionsCopy.paymentEntry.amount}<input type="number" min="0.01" step="0.01" max={selectedPaymentCapacity.outstanding??undefined} disabled={preparingCollectionPayment} className={`${hrInputClassName} mt-1 w-full`} value={selectedPaymentDraft?.amount??''} onChange={event=>setCollectionPayment({recordId:selected.id,amount:event.target.value,error:''})}/></label>
      </div>
      {selectedPaymentDraft?.error&&<p role="alert" className="mt-2 text-xs font-semibold text-rose-700 dark:text-rose-300">{selectedPaymentDraft.error}</p>}
      <div className="mt-3 flex justify-end"><P6Button disabled={preparingCollectionPayment} onClick={()=>void prepareSelectedCollectionPayment()}>{collectionsCopy.paymentEntry.prepare}</P6Button></div>
    </section>}
    <div className="p-5">
      <P6PropertyGrid columns={2} items={columns.map(column=>({label:column.label,value:txt(column.value(selected))||null}))}/>
      {inInvoices&&<details className="mt-4">
        <summary className="cursor-pointer text-sm font-semibold">{invoiceRegister.periodDetail}</summary>
        <div className="mt-3"><P6PropertyGrid columns={2} items={invoicePeriodDetails.map(column=>({label:column.label,value:txt(column.value(selected))||null}))}/></div>
      </details>}
    </div>
    {selectedProjectSource?.state==='unavailable'&&<div className="px-5 pb-5"><P6CoverageNotice title={billingCopy.projectSource.unavailableTitle} tone="info">{billingCopy.projectSource.unavailableDescription}</P6CoverageNotice></div>}{selectedPeriodSourceHref&&<div className="flex justify-end px-5 pb-5"><Link className={goldenSecondaryButtonClassName} href={selectedPeriodSourceHref}>{mode==='cash'?collectionsCopy.periodSource.billing:returnToCashReconciliation?cashCopy.returnToReconciliation:collectionsCopy.periodSource.cash}</Link></div>}{reportReturnHref&&<div className="flex justify-end px-5 pb-5"><Link className={goldenSecondaryButtonClassName} href={reportReturnHref} prefetch={false}>{language==='EN'?'Back to the source report':'Revenir au rapport source'}</Link></div>}{selectedValuationProjectHref&&<div className="flex justify-end px-5 pb-5"><Link className={goldenSecondaryButtonClassName} href={selectedValuationProjectHref}>{valuationCopy.openProjectPeriod}</Link></div>}{selectedInvoiceCollectionsHref&&selectedInvoiceCollectionsLabel&&<div className="flex justify-end px-5 pb-5"><Link className={goldenSecondaryButtonClassName} href={selectedInvoiceCollectionsHref} prefetch={false}>{selectedInvoiceCollectionsLabel}</Link></div>}{selectedBillingHref&&<div className="flex justify-end px-5 pb-5"><Link className={goldenSecondaryButtonClassName} href={selectedBillingHref} prefetch={false}>{collectionsCopy.invoiceScope.backToBilling}</Link></div>}{selectedBillingPeriodHref&&<div className="flex justify-end px-5 pb-5"><Link className={goldenSecondaryButtonClassName} href={selectedBillingPeriodHref} prefetch={false}>{collectionsCopy.periodSource.billing}</Link></div>}{selectedProjectCollectionsHref&&<div className="flex justify-end px-5 pb-5"><Link className={goldenSecondaryButtonClassName} href={selectedProjectCollectionsHref}>{collectionsCopy.actions.openProjectCollections}</Link></div>}{selectedProjectSource?.state==='available'&&<div className="flex flex-wrap justify-end gap-2 px-5 pb-5">
      <Link className={goldenSecondaryButtonClassName} href={selectedProjectSource.href}>{billingCopy.projectSource.open}</Link>
      {allowedModules.includes('quality')&&<Link className={goldenSecondaryButtonClassName} href={selectedProjectSource.deliveryHref}>
        {language==='EN'?'Review project deliverables':'Consulter les livrables du projet'}
      </Link>}
    </div>}{selectedPilotageHref&&<div className="flex justify-end px-5 pb-5"><Link className={goldenSecondaryButtonClassName} href={selectedPilotageHref}>{collectionsCopy.actions.openProjectReports}</Link></div>}{selected.kind==="expense"&&<div className="px-5 pb-5">
      <P6DataTable<ExpenseItem> key={selected.id} rows={itemMap.get(selected.id)??[]}
        label={expenseCopy.editor.lineTitle} minWidthClassName="min-w-[680px]"
        canCopy={false} canExport={false} initialDensity="compact" heightMode="content"
        emptyTitle={expenseCopy.register.emptyLines}
        columns={[
          {key:'date',label:expenseCopy.register.lineDate,value:line=>line.expense_date,
           displayValue:line=>collectionDate(line.expense_date),filter:{kind:'date'}},
          {key:'nature',label:expenseCopy.editor.nature,value:line=>keyedLabel(expenseCopy.editor.natures,line.nature)??line.nature},
          {key:'justification',label:expenseCopy.editor.justification,value:line=>line.justification||'—'},
          {key:'amount',label:expenseCopy.editor.amount_including_tax,sortable:false,
           value:line=>collectionMoney(line.amount_including_tax,financeCollectionCurrencyCode(line.currency))},
          {key:'currency',label:expenseCopy.editor.currency,value:line=>financeCollectionCurrencyCode(line.currency)??expenseCopy.editor.unknownCurrency},
          {key:'receipt',label:expenseCopy.editor.receipt,value:line=>keyedLabel(expenseCopy.editor.receipts,line.receipt_status)??'—'},
        ]}/>
    </div>}</P6Drawer>}

  </P6PageShell>{pendingFinanceDiscard.confirmation}</P6ExportPolicyProvider>;
}

function ExpenseCharts({rows,locale,copy}:{
  rows:ReturnType<typeof summarizeFinanceExpenses>['months'];
  locale:'fr'|'en';
  copy:ReturnType<typeof getFinanceExpenseCopy>;
}) {
  if(!rows.length)return <P6EmptyState title={copy.page.title} description={copy.charts.empty}/>;
  const data=rows.map(row=>({...row,month:formatP6Month(row.month+'-01',{locale})}));
  const charts=[
    {title:copy.charts.amounts,description:copy.charts.amountDescription,
     series:[{key:'total',label:copy.metrics.total,color:'#6366f1'},{key:'paid',label:copy.metrics.paid,color:'#059669'}],
     format:(value:unknown)=>formatP6Currency(p6MeasuredNumber(value),{locale,currency:'EUR',precision:2})},
    {title:copy.charts.count,description:copy.charts.countDescription,
     series:[{key:'count',label:copy.charts.countSeries,color:'#4f46e5'},{key:'inReview',label:copy.metrics.review,color:'#d97706'}],
     format:(value:unknown)=>formatP6Number(p6MeasuredNumber(value),{locale})},
  ];
  return <P6ChartGrid>{charts.map(({title,description,series,format})=>
    <HrChartCard key={title} title={title} description={description} exportConfig={{type:"bar",data,nameKey:"month",series}}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid {...p6ChartGrid}/><XAxis dataKey="month"/><YAxis/>
          <Tooltip formatter={format}/><Legend/>
          {series.map(entry=><Bar key={entry.key} dataKey={entry.key} name={entry.label} fill={entry.color}/>)}
        </BarChart>
      </ResponsiveContainer>
    </HrChartCard>
  )}</P6ChartGrid>;
}
