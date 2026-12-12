'use client';
import {P6ChartGrid} from "@/components/p6/P6ChartGrid";
import {use,useLayoutEffect,useRef,useState} from 'react';import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useSearchParams} from 'next/navigation';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useAuth} from '@/lib/AuthContext';
import {nexaFounderScope} from '@/lib/hr/nexaFounderRecords';
import {NexaCapacityWorkspace} from './NexaCapacityWorkspace';
import {CalendarDays,Plus,Clock3,CheckCircle2,XCircle,RotateCcw,Users,Layers} from 'lucide-react';
import ActionMenu,{type ActionMenuExtraItem} from '@/components/ui/ActionMenu';
import {Bar,BarChart,CartesianGrid,LabelList,ResponsiveContainer} from 'recharts';
import {P6ChartTooltip as Tooltip,P6ChartXAxis as XAxis,P6ChartYAxis as YAxis} from '@/components/p6/P6ChartFormatting';
import {BusinessWorkflowNav} from "@/components/layout/BusinessLocalNav";
import PageTutorial from '@/components/ui/PageTutorial';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {GoldenFilterBlock} from '@/components/golden/GoldenPage';
import type {GoldenColumn} from '@/components/golden/GoldenTable';
import {P6KpiGrid,P6Button,P6FilterBar,P6PageShell,P6SemanticBadge,P6PageHeader,P6EmptyState,P6CoverageNotice,P6SearchField} from '@/components/p6/P6Primitives';
import {ResourceWorkflowSelector as P6WorkflowSelector} from "@/components/hr/HrReferenceUi";
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {createClient} from '@/lib/supabase/client';
import {decideAbsence,readGovernedAbsenceRegister} from '@/lib/hr/resourceAbsenceAccess';
import {assertResourceCollectionComplete} from '@/lib/hr/resourceCollection';
import {useResourceCapabilities} from './ResourceCapabilities';
import {ResourceKpiCard} from './ResourceKpiCard';
import {GovernedResourceChartCard} from './ResourceChartCard';
import {hrInputClassName,hrSelectClassName} from './HrReferenceUi';
import HrCanonicalAbsenceForm from './HrCanonicalAbsenceForm';
import {ResourceFormShell} from './ResourceFormShell';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {p6MeasuredNumber} from '@/lib/p6-ui/formatters';
import {resourceAbsenceChartCounts,resourceAbsenceRegisterError,resourceAbsenceProjectionMode,resourceAbsenceBalanceAvailable,resourceAbsenceBalanceIndicators,resourceAbsenceBalanceScope,resourceAbsenceDecisionAllowed,resourceAbsenceDecisionOutcome,resourceAbsenceDecisionReadback,resourceAbsenceDecisionSelection,resourceAbsenceStatusTone,type AbsenceDecisionAttempt,type ResourceAbsenceDecisionAction} from '@/lib/hr/resourceAbsencePresentation';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import type {LanguageCode} from '@/config/translations';
import {getHrAbsenceCopy,hrAbsenceAmount,hrAbsenceDate,hrAbsenceDecisionError,hrAbsenceStatusLabel,hrAbsenceText,hrAbsenceTypeLabel,hrAbsenceUnitLabel,selectedHrAbsence} from './HrAbsenceCopy';

type Row=Record<string,unknown>&{id:string};
const db=createClient();
const filterDefaults={absence_search:'',absence_status:'all',resource:'all',absence_from:'',absence_to:''};
const balanceFilterDefaults={absence_balance_search:'',resource:'all',absence_from:'',absence_to:''};
const defaults={absence_view:'requests',absence_request:'',...filterDefaults,...balanceFilterDefaults};
async function load(organizationId:string,language:LanguageCode){
 const copy=getHrAbsenceCopy(language);
 try {
  const governed=await readGovernedAbsenceRegister(db,organizationId);
  if(governed)return governed;
 } catch {
  // A configured authority that refuses or fails must stay closed.
  throw new Error(copy.loadDataError);
 }
 const results=await Promise.all(['hr_absence_request_overview','hr_employee_overview','hr_absence_types','hr_absence_balances'].map(table=>db.from(table as never).select('*').eq('organization_id',organizationId).limit(1000)));
 const errors=results.flatMap(result=>result.error?[result.error]:[]);
 if(errors.length)throw resourceAbsenceRegisterError(copy.loadDataError,errors);
 results.forEach(r=>assertResourceCollectionComplete(r.data,1000));
 return {source:'legacy' as const,organization:{id:organizationId},requests:results[0].data as unknown as Row[],employees:results[1].data as unknown as Row[],types:results[2].data as unknown as Row[],balances:results[3].data as unknown as Row[]};
}
export default function HrAbsencesPage({params}:{params:Promise<{orgId:string}>}){
 const {orgId}=use(params);
 const tenant=useP6Tenant();
 const account=useAuth().rawUser?.id;
 const workspaceKey=JSON.stringify([orgId,tenant.active?.id,account]);
 return <HrAbsencesWorkspace key={workspaceKey} orgId={orgId} tenant={tenant} account={account}/>;
}
function HrAbsencesWorkspace({orgId,tenant,account}:{orgId:string;tenant:ReturnType<typeof useP6Tenant>;account?:string}){
 const language=useP6SelectorLanguage(),copy=getHrAbsenceCopy(language),cap=useResourceCapabilities(),cache=useQueryClient(),[workspace,setWorkspace]=useWorkspaceQuery(defaults);
 const requestSelections=useSearchParams().getAll('absence_request');
 const tenantId=tenant.active?.id;
 const contextReady=Boolean(account&&cap.canRead&&!tenant.loading&&!tenant.switching&&!tenant.error
  &&tenant.active&&(tenant.active.id===orgId||tenant.active.slug===orgId)&&tenant.allowedModules.includes('resources'));
 const projectionEligible=contextReady&&nexaFounderScope(tenant.active?.id,tenant.isFounder&&tenant.canOpenDemo);
 const [capacityOpen,setCapacityOpen]=useState(false);
 const [form,setForm]=useState<Row|null|undefined>(),[decision,setDecision]=useState<{row:Row;action:ResourceAbsenceDecisionAction;label:string}|null>(null);
 const [comment,setComment]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [unconfirmed,setUnconfirmed]=useState<{attempt:AbsenceDecisionAttempt;acknowledged:boolean;origin:string}|null>(null);
 const [receipt,setReceipt]=useState<{organizationId:string;acknowledged:boolean}|null>(null);
 const inFlight=useRef(false);
 const query=useQuery({queryKey:['rh-absences',orgId,tenantId,account,language],enabled:contextReady,retry:false,
  queryFn:()=>contextReady&&tenantId?load(tenantId,language):Promise.reject(Error(copy.loadOrganizationError))});
 const projection=resourceAbsenceProjectionMode({eligible:projectionEligible,pending:query.isFetching,
  requestCount:query.data?.requests.length,error:query.error});
 const refresh=async()=>{await cache.invalidateQueries({queryKey:['rh-absences',orgId]});await Promise.all([['resource-360'],['staffing-capacity'],['hr-time-activities']].map(queryKey=>cache.invalidateQueries({queryKey})));};
 const dataOrg=query.data?.organization.id;
 const canVerify=Boolean(cap.canRead&&!tenant.loading&&!tenant.switching&&!tenant.error&&dataOrg&&tenant.active?.id===dataOrg
  &&(tenant.active?.id===orgId||tenant.active?.slug===orgId)&&tenant.allowedModules.includes('resources'));
 const canVerifyContext=useRef({allowed:false,organizationId:dataOrg});
 useLayoutEffect(()=>{
  canVerifyContext.current={allowed:canVerify,organizationId:dataOrg};
  return ()=>{canVerifyContext.current={allowed:false,organizationId:dataOrg};};
 },[canVerify,dataOrg]);
 if(tenant.loading||tenant.switching||contextReady&&query.isPending)return <p role="status" className="p-6 text-sm">{copy.loading}</p>;
 if(!contextReady)return <p role="alert" className="p-6 text-sm">{copy.unavailable}</p>;
 if(!query.data||query.error&&(!canVerify||!unconfirmed))return <div className="space-y-4 p-6">
  <p role="alert">{query.error?.message??copy.unavailable}</p>
  <P6Button disabled={query.isFetching} onClick={()=>void query.refetch()}>{copy.retry}</P6Button>
  {projection==='fallback'&&<NexaCapacityWorkspace orgId={orgId} view="absences" embedded/>}
 </div>;
 const data=query.data,person=new Map(data.employees.map(p=>[p.id,p]));
 const absenceType=new Map(data.types.map(type=>[type.id,type]));
 const prepareEmployees=data.source==='governed'?data.employees.filter(row=>row.can_prepare===true):data.employees;
 const absenceLabel=(row:Row)=>row.private_details_redacted===true?copy.privateType:hrAbsenceTypeLabel(row.absence_type_name,language);
 const canPrepare=data.source==='governed'?prepareEmployees.length>0:cap.canWrite;
 const balancesView=workspace.absence_view==='balances';
 const balanceScope=resourceAbsenceBalanceScope(data.balances,{
  resource:workspace.resource,from:workspace.absence_from,to:workspace.absence_to,search:workspace.absence_balance_search,
 },row=>{
  const employee=person.get(String(row.employee_id)),type=absenceType.get(String(row.absence_type_id));
  return [employee?.full_name,employee?.employee_number,type?.name,type?.name?hrAbsenceTypeLabel(type.name,language):null];
 });
 const balanceKpis=resourceAbsenceBalanceIndicators(balanceScope.rows);
 const setBalanceSearch=(absence_balance_search:string)=>setWorkspace({absence_balance_search});
 const setRequestSearch=(absence_search:string)=>setWorkspace({absence_search});
 const locale=language==='EN'?'en':'fr';
 const balanceAmount=(key:string,field:string,label:string,secondary=false):GoldenColumn<Row>=>({
  key,label,secondary,filter:{kind:'number'},value:row=>p6MeasuredNumber(row[field]),
  displayValue:row=>hrAbsenceAmount(row[field],language),
 });
 const resourcePeriodFilters=[
  <label key="resource" className="text-sm">{copy.filters.resource}<select aria-label={copy.filters.resourceAria} className={hrSelectClassName} value={workspace.resource} onChange={e=>setWorkspace({resource:e.target.value})}><option value="all">{copy.filters.allResources}</option>{data.employees.map(p=><option key={p.id} value={p.id}>{hrAbsenceText(p.full_name??p.employee_number,language)}</option>)}</select></label>,
  <label key="from" className="text-sm">{copy.filters.from}<P6DateInput aria-label={copy.filters.fromAria} value={workspace.absence_from} onValueChange={absence_from=>setWorkspace({absence_from})}/></label>,
  <label key="to" className="text-sm">{copy.filters.to}<P6DateInput aria-label={copy.filters.toAria} value={workspace.absence_to} onValueChange={absence_to=>setWorkspace({absence_to})}/></label>,
 ];
 const requests=data.requests.filter(r=>{
  if(workspace.absence_status==='archived'?!r.is_archived:r.is_archived||(workspace.absence_status!=='all'&&r.status!==workspace.absence_status))return false;
  if(workspace.resource!=='all'&&r.employee_id!==workspace.resource)return false;
  if(workspace.absence_from&&String(r.end_date)<workspace.absence_from||workspace.absence_to&&String(r.start_date)>workspace.absence_to)return false;
  return !workspace.absence_search||[r.employee_name,r.employee_number,r.absence_type_name,absenceLabel(r),r.manager_name].join(' ').toLocaleLowerCase(locale).includes(workspace.absence_search.toLocaleLowerCase(locale));
 });
 const rows=workspace.absence_view==='approvals'?requests.filter(r=>['submitted','manager_approved'].includes(String(r.status))):requests;
 const requestsView=['requests','approvals'].includes(workspace.absence_view);
 const selectedRequest=requestsView?selectedHrAbsence(rows,requestSelections):null;
 const showRequestUnavailable=requestsView&&requestSelections.length>0&&!selectedRequest;
 const clearRequest=()=>setWorkspace({absence_request:''});
 const requestColumns:GoldenColumn<Row>[]=[
  {key:'person',label:copy.requestsTable.person,value:r=>hrAbsenceText(r.employee_name,language)},
  {key:'type',label:copy.requestsTable.type,value:absenceLabel},
  {key:'status',label:copy.requestsTable.status,value:r=>hrAbsenceStatusLabel(r.status,language),render:r=><P6SemanticBadge label={hrAbsenceStatusLabel(r.status,language)} tone={resourceAbsenceStatusTone(r.status)}/>},
  {key:'from',label:copy.requestsTable.from,value:r=>typeof r.start_date==='string'?r.start_date:null,displayValue:r=>hrAbsenceDate(r.start_date,language),filter:{kind:'date'}},
  {key:'to',label:copy.requestsTable.to,value:r=>typeof r.end_date==='string'?r.end_date:null,displayValue:r=>hrAbsenceDate(r.end_date,language),filter:{kind:'date'}},
  {key:'amount',label:copy.requestsTable.amount,value:r=>p6MeasuredNumber(r.requested_amount),displayValue:r=>hrAbsenceAmount(r.requested_amount,language)},
  {key:'unit',label:copy.requestsTable.unit,value:r=>hrAbsenceUnitLabel(r.absence_unit,language)},
  {key:'manager',label:copy.requestsTable.manager,value:r=>hrAbsenceText(r.manager_name,language),secondary:true},
  {key:'calendar',label:copy.requestsTable.calendar,value:r=>hrAbsenceText(r.holiday_calendar_name,language),secondary:true},
 ];
 const canDecide=(row:Row,action:ResourceAbsenceDecisionAction)=>{
  const fresh=canVerify&&!query.isError&&!query.isFetching&&!query.isPlaceholderData;
  if(data.source==='governed')return fresh&&Array.isArray(row.allowed_actions)&&row.allowed_actions.includes(action);
  return resourceAbsenceDecisionAllowed(row,action,data.organization.id,cap,fresh);
 };
 const latestDecision=decision&&selectedHrAbsence(data.requests,[decision.row.id]);
 const canSubmit=Boolean(decision&&latestDecision&&latestDecision.updated_at===decision.row.updated_at&&canDecide(latestDecision,decision.action));
 const closeDecision=()=>{if(inFlight.current)return;setDecision(null);setUnconfirmed(null);};
 const act=(row:Row,action:ResourceAbsenceDecisionAction,label:string)=>{
  if(inFlight.current||!canDecide(row,action))return;
  setDecision({row,action,label});setComment('');setError('');setUnconfirmed(null);setReceipt(null);
 };
 async function verifyDecision(result:NonNullable<typeof unconfirmed>){
  const {attempt,acknowledged,origin}=result;
  const refreshed=await query.refetch();
  const updated=refreshed.isSuccess&&refreshed.data?.organization.id===data.organization.id
   ?resourceAbsenceDecisionReadback(attempt,refreshed.data.requests):null;
  if(!updated||!canVerifyContext.current.allowed||canVerifyContext.current.organizationId!==data.organization.id){
   setError(copy.decision.retryError);
   return;
  }
  setReceipt({organizationId:data.organization.id,acknowledged});
  if(window.location.href===origin)setWorkspace(resourceAbsenceDecisionSelection(updated,workspace.absence_status));
  setDecision(null);setUnconfirmed(null);
  void Promise.all([['resource-360'],['staffing-capacity'],['hr-time-activities'],['rh-absence-audit',data.organization.id,updated.id]]
   .map(queryKey=>cache.invalidateQueries({queryKey})));
 }
 async function verifyDecisionOnly(){
  if(!unconfirmed||inFlight.current||!canVerify||query.isFetching)return;
  inFlight.current=true;setBusy(true);
  try{await verifyDecision(unconfirmed);}
  catch{setError(copy.decision.retryError);}
  finally{inFlight.current=false;setBusy(false);}
 }
 async function submitDecision(event:React.FormEvent){
  event.preventDefault();
  if(!decision||!canSubmit||unconfirmed||inFlight.current||!comment.trim())return;
  const attempt={row:decision.row,action:decision.action,comment:comment.trim()};
  const origin=window.location.href;
  inFlight.current=true;setBusy(true);setError('');
  try{
   let acknowledged=false;
   try{
    const response=await decideAbsence(db,data.source,data.organization.id,attempt.row.id,attempt.row.updated_at,
     attempt.action,attempt.comment);
    const outcome=resourceAbsenceDecisionOutcome(attempt.row.id,response);
    if(outcome.state==='refused'){
     setError(hrAbsenceDecisionError(outcome.message,language));
     return;
    }
    acknowledged=outcome.state==='acknowledged';
   }catch{
    // A lost response is not proof that the decision was rolled back.
   }
   const result={attempt,acknowledged,origin};
   setUnconfirmed(result);
   await verifyDecision(result);
  }catch{setError(copy.decision.retryError);}
  finally{inFlight.current=false;setBusy(false);}
 }
 const actions=(row:Row)=>{
  const extraItems:ActionMenuExtraItem[]=[];
  if(!row.is_archived&&cap.canWrite){
   if(canDecide(row,'manager_approve'))extraItems.push({label:copy.actions.managerApprove,icon:CheckCircle2,tone:'emerald',onSelect:()=>act(row,'manager_approve',copy.actions.managerDecision)});
   if(canDecide(row,'hr_approve'))extraItems.push({label:copy.actions.approve,icon:CheckCircle2,tone:'emerald',onSelect:()=>act(row,'hr_approve',copy.actions.finalApproval)});
   if(canDecide(row,'reject'))extraItems.push({label:copy.actions.reject,icon:XCircle,tone:'rose',onSelect:()=>act(row,'reject',copy.actions.motivatedRejection)});
   if(canDecide(row,'cancel'))extraItems.push({label:copy.actions.cancel,icon:XCircle,tone:'rose',onSelect:()=>act(row,'cancel',copy.actions.cancellation)});
   if(canDecide(row,'reopen'))extraItems.push({label:copy.actions.reopen,icon:RotateCcw,tone:'sky',onSelect:()=>act(row,'reopen',copy.actions.preparation)});
  }
  return <ActionMenu label={`${copy.actions.menu} · ${hrAbsenceText(row.employee_name,language)}`} archived={!!row.is_archived} onView={()=>setWorkspace({absence_request:row.id})} onEdit={canPrepare&&!row.is_archived&&row.status==='draft'&&(data.source==='legacy'||prepareEmployees.some(employee=>employee.id===row.employee_id))?()=>setForm(row):undefined} onArchive={canDecide(row,'archive')?()=>act(row,'archive',copy.actions.archive):undefined} onReactivate={canDecide(row,'restore')?()=>act(row,'restore',copy.actions.restore):undefined} extraItems={extraItems}/>;
 };
 return <P6PageShell composition={{
  header: <P6PageHeader title={copy.header.title} subtitle={copy.header.subtitle} helpAction={<> <PageTutorial
  compact
  title={copy.help.title}
  description={copy.help.description}
  steps={copy.help.steps.map(([title,description])=>({title,description}))}
  recommendations={[...copy.help.recommendations]}
/> </>} primaryAction={
<P6Button variant="primary" disabled={!canPrepare} disabledReason={copy.header.writeRequired} onClick={()=>setForm(null)}><Plus size={16} aria-hidden/>{copy.header.primary}</P6Button>
}/>,
  form: (form!==undefined||decision||selectedRequest||receipt) ? <>
  {receipt?.organizationId===data.organization.id&&canVerify&&<p role="status" className="text-sm">
   {receipt.acknowledged?copy.decision.saved:copy.decision.observed}
  </p>}
  {form!==undefined&&!decision&&<HrCanonicalAbsenceForm organizationId={data.organization.id} source={data.source} account={account} employees={prepareEmployees} types={data.types} balances={data.balances} request={form} onClose={()=>setForm(undefined)} onSaved={refresh}/>}
  {form===undefined&&!decision&&selectedRequest&&<HrCanonicalAbsenceForm key={selectedRequest.id} organizationId={data.organization.id} source={data.source} account={account} employees={data.employees} types={data.types} balances={data.balances} request={selectedRequest} consultation onClose={clearRequest} onSaved={refresh}/>}
  {decision&&canVerify&&<ResourceFormShell title={decision.label} description={copy.decision.description} onClose={closeDecision} dirty={Boolean(comment)} busy={busy}
   valid={Boolean(comment.trim())&&canSubmit&&!unconfirmed} submitLabel={copy.decision.submit} disabledReason={unconfirmed?copy.decision.retryError:!canSubmit?copy.decision.stale:copy.decision.disabled}
   size="standard" onSubmit={submitDecision} secondaryActions={()=>unconfirmed&&<P6Button disabled={!canVerify||busy||query.isFetching} onClick={()=>void verifyDecisionOnly()}>{copy.decision.verify}</P6Button>}>
   <p className="text-sm">{hrAbsenceText(decision.row.employee_name,language)} · {hrAbsenceDate(decision.row.start_date,language)} → {hrAbsenceDate(decision.row.end_date,language)}</p>
   <label className="block text-sm">{copy.decision.reason}<textarea aria-label={copy.decision.reasonAria} required disabled={Boolean(unconfirmed)}
    className={hrInputClassName+' w-full'} value={comment} onChange={e=>setComment(e.target.value)}/></label>
   {busy&&unconfirmed&&<p role="status" className="text-sm">{copy.decision.checking}</p>}
   {error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
  </ResourceFormShell>}
  </> : undefined,
  kpis: balancesView
   ? balanceScope.state==='ready'&&<P6KpiGrid>
      <ResourceKpiCard meaning="context" icon={CalendarDays} label={copy.balanceScope.count} value={balanceKpis.records} description={copy.balanceScope.countDetail}/>
      <ResourceKpiCard meaning="volume" icon={Users} label={copy.balanceScope.employees} value={balanceKpis.employees} description={copy.balanceScope.employeesDetail}/>
      <ResourceKpiCard meaning="volume" icon={Layers} label={copy.balanceScope.types} value={balanceKpis.types} description={copy.balanceScope.typesDetail}/>
      <ResourceKpiCard meaning="review" icon={Clock3} label={copy.balanceScope.pending} value={balanceKpis.pending} description={copy.balanceScope.pendingDetail}/>
    </P6KpiGrid>
   : <P6KpiGrid>
      <ResourceKpiCard meaning="context" icon={CalendarDays} label={copy.kpis.requests} value={requests.length} description={copy.kpis.requestsDescription}/>
      <ResourceKpiCard meaning="review" icon={Clock3} label={copy.kpis.pending} value={requests.filter(r=>['submitted','manager_approved'].includes(String(r.status))).length} description={copy.kpis.pendingDescription}/>
      <ResourceKpiCard meaning="completed" icon={CheckCircle2} label={copy.kpis.approved} value={requests.filter(r=>r.status==='approved'&&r.approved_at).length} description={copy.kpis.approvedDescription}/>
      <ResourceKpiCard meaning="in_progress" icon={Layers} label={copy.kpis.drafts} value={requests.filter(r=>r.status==='draft').length} description={copy.kpis.draftsDescription}/>
    </P6KpiGrid>,
  scope: balancesView
   ? <GoldenFilterBlock title={copy.balanceScope.title} active={Object.entries(balanceFilterDefaults).some(([key,value])=>workspace[key as keyof typeof balanceFilterDefaults]!==value)} onReset={()=>setWorkspace(balanceFilterDefaults)} resultCount={balanceScope.rows.length} totalCount={data.balances.length}>
      <P6SearchField label={copy.balanceScope.search} placeholder={copy.balanceScope.placeholder} value={workspace.absence_balance_search} onChange={setBalanceSearch}/>
      {resourcePeriodFilters}
     </GoldenFilterBlock>
   : <P6FilterBar search={workspace.absence_search} onSearch={setRequestSearch} active={Object.entries(filterDefaults).some(([key,value])=>workspace[key as keyof typeof filterDefaults]!==value)} onReset={()=>setWorkspace(filterDefaults)} resultCount={rows.length} totalCount={data.requests.length}>
      <label className="text-sm">{copy.filters.status}<select aria-label={copy.filters.statusAria} className={hrSelectClassName} value={workspace.absence_status} onChange={e=>setWorkspace({absence_status:e.target.value})}><option value="all">{copy.filters.allExceptArchived}</option>{Object.keys(copy.status).map(value=><option key={value} value={value}>{hrAbsenceStatusLabel(value,language)}</option>)}<option value="archived">{copy.filters.archived}</option></select></label>
      {resourcePeriodFilters}
     </P6FilterBar>,
  selector: <><BusinessWorkflowNav/><P6WorkflowSelector label={copy.selector.label} value={workspace.absence_view} onChange={value=>setWorkspace({absence_view:value})} items={[{key:'requests',label:copy.selector.requests},{key:'approvals',label:copy.selector.approvals},{key:'analytics',label:copy.selector.analytics},{key:'balances',label:copy.selector.balances}]}/></>,
 }}>
  {showRequestUnavailable&&<P6EmptyState title={copy.requestSelection.unavailable} description={copy.requestSelection.detail} action={<P6Button onClick={clearRequest}>{copy.requestSelection.back}</P6Button>}/>}
  {['requests','approvals'].includes(workspace.absence_view)&&<P6DataTable<Row> label={workspace.absence_view==='approvals'?copy.requestsTable.approvalsLabel:copy.requestsTable.registerLabel} contextKey="rh-absence-requests" rows={rows} canCopy={cap.canExport} canExport={cap.canExport} legend={copy.requestsTable.legend}
   searchControl={{value:workspace.absence_search,onChange:setRequestSearch,rowsAlreadyFiltered:true}}
   columns={requestColumns} selectedId={selectedRequest?.id} onSelect={row=>setWorkspace({absence_request:row.id})} actions={actions}
   renderCard={r=><article className="space-y-3 rounded-lg border p-4"><h3 className="text-sm font-semibold">{hrAbsenceText(r.employee_name,language)}</h3><P6SemanticBadge label={hrAbsenceStatusLabel(r.status,language)} tone={resourceAbsenceStatusTone(r.status)}/><p className="text-sm">{absenceLabel(r)} · {hrAbsenceDate(r.start_date,language)} → {hrAbsenceDate(r.end_date,language)}</p><p className="flex items-center gap-2 text-sm">{hrAbsenceAmount(r.requested_amount,language)} <P6SemanticBadge label={hrAbsenceUnitLabel(r.absence_unit,language)} category="measurement_unit" categoryValue={String(r.absence_unit??'')}/></p>{actions(r)}</article>}/>}
  {balancesView&&(balanceScope.state==='invalid-period'
   ? <P6CoverageNotice title={copy.balanceScope.invalidPeriod} tone="warning">{copy.balanceScope.invalidDetail}</P6CoverageNotice>
   : <P6DataTable<Row> label={copy.balancesTable.label} contextKey="rh-absence-balances" rows={balanceScope.rows} canCopy={cap.canExport} canExport={cap.canExport} legend={copy.balancesTable.legend} emptyTitle={copy.balanceScope.empty}
      searchControl={{value:workspace.absence_balance_search,onChange:setBalanceSearch,rowsAlreadyFiltered:true}}
      columns={[
       {key:'person',label:copy.balancesTable.person,value:r=>{const employee=person.get(String(r.employee_id));return hrAbsenceText(employee?.full_name??employee?.employee_number,language);}},
       {key:'type',label:copy.balancesTable.type,value:r=>hrAbsenceTypeLabel(absenceType.get(String(r.absence_type_id))?.name,language)},
       {key:'from',label:copy.balancesTable.periodFrom,value:r=>typeof r.period_start==='string'?r.period_start:null,filter:{kind:'date'}},
       {key:'to',label:copy.balancesTable.periodTo,value:r=>typeof r.period_end==='string'?r.period_end:null,filter:{kind:'date'}},
       balanceAmount('opening','opening_balance',copy.balancesTable.opening),
       balanceAmount('accrued','accrued_amount',copy.balancesTable.accrued),
       balanceAmount('consumed','consumed_amount',copy.balancesTable.consumed),
       balanceAmount('pending','pending_amount',copy.balancesTable.pending),
       {key:'available',label:copy.balancesTable.available,value:resourceAbsenceBalanceAvailable,filter:{kind:'number'},
        displayValue:row=>hrAbsenceAmount(resourceAbsenceBalanceAvailable(row),language)},
       {key:'unit',label:copy.balancesTable.unit,value:r=>hrAbsenceUnitLabel(absenceType.get(String(r.absence_type_id))?.unit,language)},
       balanceAmount('adjustment','adjustment_amount',copy.balancesTable.adjustment,true),
       balanceAmount('annual','annual_entitlement',copy.balancesTable.annual,true),
       balanceAmount('carried','carried_over_amount',copy.balancesTable.carried,true),
       {key:'calculated',label:copy.balancesTable.calculated,value:r=>typeof r.calculated_at==='string'?r.calculated_at:null,filter:{kind:'date'},secondary:true},
      ]}/>)}
  {workspace.absence_view==='analytics'&&<P6ChartGrid>{([
    [copy.analytics.status, requests.map(row=>hrAbsenceStatusLabel(row.status,language))],
    [copy.analytics.type, requests.map(absenceLabel)],
    [copy.analytics.site, requests.map(row=>hrAbsenceText(row.site_name,language))],
    [copy.analytics.department, requests.map(row=>hrAbsenceText(row.department_name,language))],
   ] as const).map(([title,labels])=>{
    const data=resourceAbsenceChartCounts(labels);
    const series=[{key:'count',label:copy.analytics.series,color:'#0284c7'}];
    return <GovernedResourceChartCard key={title} title={title} description={copy.analytics.description}
     exportConfig={{type:'bar',nameKey:'label',series,data}}>
     <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{top:24,right:16,left:0,bottom:24}}>
       <CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="label" interval={0}/><YAxis allowDecimals={false}/><Tooltip/>
       <Bar dataKey="count" name={copy.analytics.series} fill={series[0].color}><LabelList dataKey="count" position="top"/></Bar>
      </BarChart>
     </ResponsiveContainer>
    </GovernedResourceChartCard>;
   })}</P6ChartGrid>}
  {projection==='supplement'&&<details className="mt-4 rounded-lg border p-3" onToggle={event=>setCapacityOpen(event.currentTarget.open)}>
   <summary className="cursor-pointer text-sm font-medium">{copy.projectCapacity}</summary>
   {capacityOpen&&<div className="mt-3"><NexaCapacityWorkspace orgId={orgId} view="absences" embedded/></div>}
  </details>}
 </P6PageShell>;
}
