import {financePeriodSourceHref} from '../business/financePeriods.ts';
import {pilotageRegisterFilterDate} from './registerDateFilter.ts';

export type PilotageReportFinanceSource={
 id:string;projectId:string;periodStart:string;periodEnd:string;href:string;
};

export type PilotageReportFinanceCoverage=
 |{state:'not_declared'|'unavailable'|'missing_project'|'invalid_period'|'empty';items:readonly []}
 |{state:'available';items:readonly PilotageReportFinanceSource[]};

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const returnFilterKeys=['pilotage_search','pilotage_status','pilotage_owner','pilotage_axis'] as const;
const financeSourceProvenance={
 reportStart:'pilotage_report_start',reportEnd:'pilotage_report_end',
 periodStart:'pilotage_finance_start',periodEnd:'pilotage_finance_end',
} as const;

function date(value:unknown){
 const candidate=typeof value==='string'?value.slice(0,10):'';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(candidate))return null;
 const parsed=new Date(candidate+'T00:00:00Z');
 return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===candidate?candidate:null;
}

function record(value:unknown):Record<string,unknown>{
 return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
}

function id(value:unknown){
 return typeof value==='string'&&uuid.test(value)?value.toLowerCase():null;
}

function exactDate(search:Pick<URLSearchParams,'getAll'>,key:string){
 const values=search.getAll(key);
 return values.length===1?date(values[0]):null;
}

function preserveReportFilters(
 target:URLSearchParams,
 search:Pick<URLSearchParams,'getAll'>|undefined,
 projectId:string,
){
 if(!search)return;
 for(const key of returnFilterKeys){
  const values=search.getAll(key);
  if(values.length!==1)continue;
  const value=values[0].trim();
  if(value&&value.length<=200&&!/[\u0000-\u001f\u007f]/.test(value))target.set(key,value);
 }
 const dates=search.getAll('pilotage_end');
 const end=dates.length===1?pilotageRegisterFilterDate(dates[0]):null;
 if(end)target.set('pilotage_end',end);
 const layouts=search.getAll('pilotage_layout');
 if(layouts.length===1&&layouts[0]==='table')target.set('pilotage_layout','table');
 const views=search.getAll('pilotage_view');
 // A project-focused report supports Alerts, but not the organisation-wide
 // Analyses view. Preserve only that non-default active view.
 if(views.length===1&&views[0]==='alerts')target.set('pilotage_view','alerts');
 const scopes=search.getAll('pilotage_project');
 const scope=scopes.length===1?id(scopes[0]):null;
 if(scope===projectId)target.set('pilotage_project',scope);
}

export function pilotageReportUsesFinance(report:unknown){
 const modules=record(report).source_modules;
 return Array.isArray(modules)&&modules.some(module=>typeof module==='string'&&module.trim().toLowerCase()==='finance');
}

/** Exact Finance records supporting a project-scoped report period. Invalid,
 * unlinked and non-overlapping records are never inferred into the result. */
export function pilotageReportFinanceSources(
 organization:string,
 report:unknown,
 linkedProjectIds:readonly string[],
 periods:readonly unknown[],
 filterContext?:Pick<URLSearchParams,'getAll'>,
):PilotageReportFinanceSource[]{
 const reportRecord=record(report);
 const reportId=id(reportRecord.id);
 const reportStart=date(reportRecord.period_start),reportEnd=date(reportRecord.period_end);
 if(!pilotageReportUsesFinance(reportRecord)||!organization.trim()||!reportStart||!reportEnd||reportStart>reportEnd)return [];
 const projects=new Set(linkedProjectIds.filter(id=>uuid.test(id)).map(id=>id.toLowerCase()));
 if(!projects.size)return [];
 const seen=new Set<string>();
 const result:PilotageReportFinanceSource[]=[];
 for(const value of periods){
  const row=record(value);
  if(row.archived_at!==null&&row.archived_at!==undefined&&row.archived_at!=='')continue;
  const periodId=id(row.id);
  const projectId=id(row.project_id);
  const periodStart=date(row.period_start),periodEnd=date(row.period_end);
  if(!periodId||seen.has(periodId)||!projectId||!projects.has(projectId)||!periodStart||!periodEnd||periodStart>periodEnd)continue;
  if(periodEnd<reportStart||periodStart>reportEnd)continue;
  const baseHref=financePeriodSourceHref(organization,'marges',projectId,periodId,periodStart);
  if(!baseHref)continue;
  const url=new URL(baseHref,'http://p6one.local');
  if(reportId){
   url.searchParams.set('finance_report_origin',reportId);
   url.searchParams.set('finance_report_project',projectId);
   const filters=new URLSearchParams();
   preserveReportFilters(filters,filterContext,projectId);
   // Carry the exact dated provenance in the existing return context. Finance
   // already clears this parameter with the report origin, while the Pilotage
   // filter allowlist below never reflects these internal values into the URL.
   filters.set(financeSourceProvenance.reportStart,reportStart);
   filters.set(financeSourceProvenance.reportEnd,reportEnd);
   filters.set(financeSourceProvenance.periodStart,periodStart);
   filters.set(financeSourceProvenance.periodEnd,periodEnd);
   url.searchParams.set('finance_report_filters',filters.toString());
  }
  seen.add(periodId);
  result.push({id:periodId,projectId,periodStart,periodEnd,href:url.pathname+url.search});
 }
 return result.sort((left,right)=>left.periodStart.localeCompare(right.periodStart)||left.projectId.localeCompare(right.projectId)||left.id.localeCompare(right.id));
}

/** Qualifies Finance provenance without turning a missing project, an invalid
 * report period or an incomplete authorised read into an empty result. */
export function pilotageReportFinanceSourceCoverage(
 organization:string,
 report:unknown,
 authorizedProjectIds:readonly string[],
 periods:readonly unknown[],
 complete:boolean,
 filterContext?:Pick<URLSearchParams,'getAll'>,
):PilotageReportFinanceCoverage{
 if(!pilotageReportUsesFinance(report))return {state:'not_declared',items:[]};
 if(!complete)return {state:'unavailable',items:[]};
 const row=record(report),start=date(row.period_start),end=date(row.period_end);
 if(!organization.trim()||!start||!end||start>end)return {state:'invalid_period',items:[]};
 const projects=authorizedProjectIds.filter(value=>uuid.test(value));
 if(!projects.length)return {state:'missing_project',items:[]};
 const items=pilotageReportFinanceSources(organization,row,projects,periods,filterContext);
 return items.length?{state:'available',items}:{state:'empty',items:[]};
}

/** Return to the exact persisted report only from the Finance row carried by
 * the outbound link. Repeated, malformed or mismatched context fails closed. */
export function pilotageReportFinanceReturnHref(
 organization:string,
 search:Pick<URLSearchParams,'getAll'>,
 selectedRow:unknown,
):string|null{
 const values=(key:string)=>search.getAll(key);
 const origins=values('finance_report_origin'),projects=values('finance_report_project');
 const periods=values('finance_period'),records=values('finance_record');
 if(origins.length!==1||projects.length!==1||periods.length!==1||records.length!==1)return null;
 const reportId=id(origins[0]),projectId=id(projects[0]),periodId=id(periods[0]),recordId=id(records[0]);
 const selected=record(selectedRow),selectedId=id(selected.id),selectedProject=id(selected.project_id);
 const selectedStart=date(selected.period_start),selectedEnd=date(selected.period_end);
 const filters=values('finance_report_filters');
 if(filters.length!==1||filters[0].length>4096)return null;
 const provenance=new URLSearchParams(filters[0]);
 const reportStart=exactDate(provenance,financeSourceProvenance.reportStart);
 const reportEnd=exactDate(provenance,financeSourceProvenance.reportEnd);
 const periodStart=exactDate(provenance,financeSourceProvenance.periodStart);
 const periodEnd=exactDate(provenance,financeSourceProvenance.periodEnd);
 if(!organization.trim()||!reportId||!projectId||!periodId||recordId!==periodId||selectedId!==periodId||selectedProject!==projectId
  ||!reportStart||!reportEnd||reportStart>reportEnd||!periodStart||!periodEnd||periodStart>periodEnd
  ||selectedStart!==periodStart||selectedEnd!==periodEnd||periodEnd<reportStart||periodStart>reportEnd)return null;
 const query=new URLSearchParams({pilotage_project:projectId,pilotage_report:reportId});
 preserveReportFilters(query,provenance,projectId);
 return `/${encodeURIComponent(organization)}/pilotage/rapports?${query}`;
}
