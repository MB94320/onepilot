'use client';
import type {PostgrestSingleResponse} from '@supabase/supabase-js';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {ResourceFormShell} from './ResourceFormShell';
import {formatP6Date,formatP6Number,p6MeasuredNumber} from '@/lib/p6-ui/formatters';
import {useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {P6ActionMenu,P6Button,P6EmptyState,P6PageActions,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {semanticEntry} from '@/lib/business/taxonomies';
import {hrInputClassName,hrSelectClassName} from './HrReferenceUi';
import {useResourceCapabilities} from './ResourceCapabilities';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {refreshStaffingReadModels,staffingAllocationPercent,staffingAssignmentAuthorityIssue,staffingAssignmentEditMatches,staffingAssignmentFunctionId,staffingAssignmentInRegister,staffingAssignmentPeriodIssue,staffingAssignmentReceiptHref,staffingAssignmentValidationRequired,staffingAssignmentWriteMatches,staffingQuantityStep,type StaffingAssignmentAttempt,type StaffingAssignmentEditAttempt,type StaffingAssignmentStored} from '@/lib/hr/resourceStaffing';
import {missingResourceRpc} from '@/lib/hr/resourceSourceCompatibility';
import {readStaffingAssignmentPage} from '@/lib/hr/staffingAssignmentRead';
import {staffingAssignmentCopy,staffingAssignmentError} from '@/lib/hr/staffingAssignmentCopy';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {clearStaffingCandidateAssignment,staffingCandidateAssignmentMatchesRegistry,staffingCandidateAssignmentReturnHref,type CandidateAssignmentScope} from '@/lib/hr/resourceStaffingCandidates';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {staffingAssignmentCapacityHref,staffingAssignmentTimeHref,staffingNeedHref,staffingRecordId,staffingRecordUnavailable,staffingTimeEligibleStatuses,visibleStaffingNeed} from '@/lib/hr/staffingRecordNavigation';

type Person={id:string;full_name:string;employee_number:string;is_active:boolean;employment_status:string};
type Project={id:string;name:string;code:string};
type Role={id:string;name:string};
type Need={id:string;title:string;project_id:string;staffing_status:string;start_date:string;end_date:string;requested_function_id:string|null};
type Assignment=StaffingAssignmentStored;
const assignmentWriteFields='id,organization_id,employee_id,project_id,staffing_need_id,function_id,start_date,end_date,planned_hours,allocation_percent,assignment_status,assignment_reason,updated_at';
type AssignmentPeriod={from:string;to:string;error:string|null};
const db=createClient();
const entityRows=<T,>(result:{error:unknown;data:unknown}):T[]=>{if(result.error||!Array.isArray(result.data)||result.data.length>=1000)throw Error('STAFFING_ASSIGNMENTS_READ_INCOMPLETE');return result.data as T[];};

/** Writes the existing canonical assignment master; no staffing copy in RH.
 * Resource and Project immediately consume the same persisted assignment id. */
export function ResourceStaffingAssignments({orgId,organizationId,employeeId,projectId,period,onClearPeriod,onChanged,openCreateOnMount=false,candidateRequested=false,candidateScope=null,candidateChecking=false}:{orgId:string;organizationId:string;employeeId?:string;projectId?:string;period?:AssignmentPeriod|null;onClearPeriod?:()=>void;onChanged:()=>void;openCreateOnMount?:boolean;candidateRequested?:boolean;candidateScope?:CandidateAssignmentScope|null;candidateChecking?:boolean}){
 const capabilities=useResourceCapabilities();
 const cache=useQueryClient();
 const tenant=useP6Tenant();
 const language=useP6SelectorLanguage();
 const copy=staffingAssignmentCopy(language),locale=language==='EN'?'en':'fr';
 const search=useSearchParams();
 const [workspace,updateWorkspace]=useWorkspaceQuery({staffingAssignmentId:'',staffingNeedScope:'',...clearStaffingCandidateAssignment});
 const requestedAssignmentId=staffingRecordId(workspace.staffingAssignmentId);
 const needScopeValues=search.getAll('staffingNeedScope');
 const scopeRequested=needScopeValues.length>0;
 const [selection,setSelection]=useState<Assignment|null|undefined>(()=>openCreateOnMount&&capabilities.canWrite&&!scopeRequested&&!workspace.staffingAssignmentId?null:undefined);
 const [readOnly,setReadOnly]=useState(false);
 const [receipt,setReceipt]=useState<{href:string|null;requiresReload:boolean}|null>(null);
 const needScopeId=needScopeValues.length===1?staffingRecordId(workspace.staffingNeedScope):null;
 const projectScopeId=search.getAll('projectId').length<=1?staffingRecordId(projectId):null;
 const currentTenant=!tenant.loading&&!tenant.switching&&!tenant.error&&tenant.active?.id===organizationId
  &&(tenant.active?.id===orgId||tenant.active?.slug===orgId)&&tenant.allowedModules.includes('resources');
 const canReadRegister=capabilities.canRead&&currentTenant;
 const periodUnavailable=Boolean(period?.error);
 const query=useQuery({queryKey:['resource-assignment-register',organizationId,employeeId,projectId,needScopeId,period?.from,period?.to],enabled:canReadRegister&&!periodUnavailable&&(!scopeRequested||Boolean(needScopeId&&projectScopeId)),queryFn:async()=>{
  const scope={organizationId,employeeId:employeeId&&employeeId!=='all'?employeeId:undefined,
   projectId:projectId&&projectId!=='all'?projectId:undefined,needId:needScopeId??undefined,period:period??undefined};
  const assignments=readStaffingAssignmentPage<Assignment>(db,scope,0,999,()=>{
   let query=db.from('project_staffing_assignments').select(assignmentWriteFields,{count:'exact'})
    .eq('organization_id',organizationId).order('start_date',{ascending:false}).order('id').range(0,999);
   if(scope.employeeId)query=query.eq('employee_id',scope.employeeId);
   if(scope.projectId)query=query.eq('project_id',scope.projectId);
   if(scope.needId)query=query.eq('staffing_need_id',scope.needId);
   if(scope.period)query=query.lte('start_date',scope.period.to).gte('end_date',scope.period.from);
   return query;
  },true);
  const [rows,people,projects,roles,needs]=await Promise.all([
   assignments,
   db.from('hr_employee_overview').select('id,full_name,employee_number,is_active,employment_status').eq('organization_id',organizationId).limit(1001),
   db.from('project_projects').select('id,name,code').eq('organization_id',organizationId).limit(1001),
   db.from('hr_functions').select('id,name').eq('organization_id',organizationId).eq('is_active',true).limit(1001),
   db.from('project_staffing_needs').select('id,title,project_id,staffing_status,start_date,end_date,requested_function_id').eq('organization_id',organizationId).limit(1001),
  ]);
  return {rows:entityRows<Assignment>(rows),people:entityRows<Person>(people),projects:entityRows<Project>(projects),roles:entityRows<Role>(roles),needs:entityRows<Need>(needs)};
 }});
 const data=canReadRegister?query.data:undefined;
 const scopedNeed=visibleStaffingNeed(data?.needs??[],needScopeId,projectScopeId);
 const scopeAvailable=!scopeRequested||Boolean(scopedNeed);
 const selectedAssignment=selection===undefined&&requestedAssignmentId?data?.rows.find(row=>row.id.toLowerCase()===requestedAssignmentId):selection;
 const candidateAuthorized=capabilities.canRead&&capabilities.canWrite&&currentTenant;
 const verifiedCandidate=candidateRequested&&candidateAuthorized&&candidateScope
  &&candidateScope.projectId===projectScopeId&&candidateScope.employeeId===staffingRecordId(employeeId)
  &&candidateScope.needId===needScopeId&&period?.from===candidateScope.from&&period.to===candidateScope.to
  &&staffingCandidateAssignmentMatchesRegistry(candidateScope,scopedNeed,data?.people??[])?candidateScope:null;
 const candidateForm=Boolean(candidateRequested&&candidateAuthorized&&verifiedCandidate&&selection===undefined&&!search.has('staffingAssignmentId'));
 const candidateReady=Boolean(candidateForm&&!query.isError&&!query.isPlaceholderData&&!query.isFetching&&!candidateChecking);
 const activeSelection=scopeAvailable&&(!scopedNeed||!selectedAssignment||(selectedAssignment.staffing_need_id===scopedNeed.id&&selectedAssignment.project_id===scopedNeed.project_id))
  ?candidateForm?null:selectedAssignment:undefined;
 const params=new URLSearchParams(search.toString());
 const registerParams=new URLSearchParams(params);
 for(const key of Object.keys(clearStaffingCandidateAssignment))registerParams.delete(key);
 const candidateReturnHref=candidateReady?staffingCandidateAssignmentReturnHref(orgId,params):null;
 const returnHref=scopedNeed?staffingNeedHref(orgId,scopedNeed,'needs',registerParams):null;
 const capacityHref=scopedNeed?staffingNeedHref(orgId,scopedNeed,'employees',registerParams):null;
 const needForAssignment=(row:Assignment)=>visibleStaffingNeed(data?.needs??[],staffingRecordId(row.staffing_need_id),staffingRecordId(row.project_id));
 const detailNeed=activeSelection?needForAssignment(activeSelection):undefined;
 const detailNeedHref=detailNeed?staffingNeedHref(orgId,detailNeed,'needs',params):null;
 const detailCapacityHref=activeSelection&&data?.people.some(person=>person.id===activeSelection.employee_id)&&data.projects.some(project=>project.id===activeSelection.project_id)
  ?staffingAssignmentCapacityHref(orgId,activeSelection,params):null;
 const detailTimeHref=activeSelection&&detailCapacityHref&&staffingTimeEligibleStatuses.some(status=>status===activeSelection.assignment_status)
  ?staffingAssignmentTimeHref(orgId,activeSelection,params):null;
 const scopedProjectAvailable=!scopedNeed||data?.projects.some(project=>project.id===scopedNeed.project_id);
 const canCreateInScope=!periodUnavailable&&(!scopeRequested||Boolean(query.isSuccess&&!query.isFetching&&!query.isPlaceholderData&&scopedNeed&&scopedProjectAvailable&&['open','partially_staffed'].includes(scopedNeed.staffing_status)));
 const canKeepCreateForm=capabilities.canWrite&&Boolean(data&&scopeAvailable&&scopedProjectAvailable);
 const createDisabledReason = !capabilities.canWrite ? copy.writeRequired
  : query.isError ? copy.referencesUnavailable
  : query.isLoading||scopeRequested&&(query.isFetching||query.isPlaceholderData) ? copy.loading
  : !scopeAvailable ? copy.scopeUnavailable
  : !scopedProjectAvailable ? copy.projectUnavailable
  : !canCreateInScope ? copy.scopeClosed
  : copy.referencesUnavailable;
 const personName=(id:string)=>data?.people.find(p=>p.id===id)?.full_name??copy.resourceUnavailable;
 const projectName=(id:string)=>data?.projects.find(p=>p.id===id)?.name??copy.projectUnavailable;
 const roleName=(id:string|null)=>data?.roles.find(r=>r.id===id)?.name??copy.unknown;
 const statusLabel=(status:string)=>Object.hasOwn(copy.statuses,status)?copy.statuses[status as keyof typeof copy.statuses]:copy.unknown;
 const closeSelection=()=>{setSelection(undefined);updateWorkspace({staffingAssignmentId:'',...clearStaffingCandidateAssignment});};
 if(periodUnavailable)return <P6EmptyState title={copy.invalidPeriod} description={copy.invalidPeriodDescription} action={onClearPeriod&&<P6Button onClick={onClearPeriod}>{copy.clearPeriod}</P6Button>}/>;
 return <section className="space-y-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">{copy.title}</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{copy.description}</p></div><P6PageActions><P6Button variant="primary" disabled={!capabilities.canWrite||!data||!canCreateInScope||candidateRequested} disabledReason={createDisabledReason} onClick={()=>{updateWorkspace({staffingAssignmentId:'',...clearStaffingCandidateAssignment});setReadOnly(false);setSelection(null);}}>{copy.create}</P6Button></P6PageActions></div>
  {candidateRequested&&!verifiedCandidate&&<p role="status" className="text-sm">{candidateChecking||query.isFetching?copy.loading:copy.candidateUnavailable}</p>}
  {candidateRequested&&!verifiedCandidate&&<P6Button onClick={closeSelection}>{copy.clearCandidate}</P6Button>}
  {period&&<div className="flex flex-wrap items-center gap-3"><p role="status" className="text-sm">{copy.filteredPeriod} · {formatP6Date(period.from,{locale})} → {formatP6Date(period.to,{locale})}</p>{onClearPeriod&&<P6Button onClick={onClearPeriod}>{copy.clearPeriod}</P6Button>}</div>}
  {canReadRegister&&receipt&&<div className="flex flex-wrap items-center gap-3">
    <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{copy.saved}</p>
    {receipt.requiresReload&&<p className="text-sm">{copy.receiptPending}</p>}
    {receipt.href&&<Link href={receipt.href} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.receiptOpen}</Link>}
  </div>}
  {scopedNeed&&<div className="flex flex-wrap items-center gap-3"><p className="text-sm">{copy.scopeLabel} · <strong>{scopedNeed.title}</strong></p>{returnHref&&<Link href={returnHref} className={goldenSecondaryButtonClassName}>{copy.returnToNeed}</Link>}{capacityHref&&<Link href={capacityHref} className={goldenSecondaryButtonClassName}>{copy.openCapacity}</Link>}</div>}
  {scopeRequested&&!query.isLoading&&!query.isError&&<div className="flex flex-wrap items-center gap-3">{!scopeAvailable&&<p role="status" className="text-sm">{copy.scopeUnavailable}</p>}<P6Button onClick={()=>{setSelection(undefined);updateWorkspace({staffingNeedScope:'',staffingAssignmentId:'',...clearStaffingCandidateAssignment});}}>{copy.clearNeed}</P6Button></div>}
  {scopeAvailable&&staffingRecordUnavailable(workspace.staffingAssignmentId,query.isSuccess,activeSelection)&&<P6EmptyState title={copy.recordUnavailable} description={copy.recordUnavailableDescription} action={<P6Button onClick={closeSelection}>{copy.back}</P6Button>}/>}
  {(scopeAvailable||query.isLoading||query.isError)&&<P6DataTable label={copy.register} rows={scopeAvailable?data?.rows??[]:[]} loading={query.isLoading} error={query.isError?copy.referencesUnavailable:undefined} onRetry={()=>void query.refetch()} canCopy={scopeAvailable&&capabilities.canExport} canExport={scopeAvailable&&capabilities.canExport} contextKey={scopedNeed?'rh-need-assignments':'rh-assignments'} legend={copy.exportLegend} emptyTitle={scopedNeed?copy.emptyNeed:copy.empty} emptyDescription={copy.emptyDescription} columns={[
   {key:'person',label:copy.resource,value:r=>personName(r.employee_id),filter:{kind:'text'}},
   {key:'project',label:copy.project,value:r=>projectName(r.project_id),filter:{kind:'text'}},
   {key:'role',label:copy.role,value:r=>roleName(r.function_id),filter:{kind:'text'}},
   {key:'need',label:copy.need,value:r=>r.staffing_need_id?needForAssignment(r)?.title??copy.needUnavailable:copy.unlinked,secondary:true},
   {key:'start',label:copy.start,value:r=>r.start_date,filter:{kind:'date'},render:r=>formatP6Date(r.start_date,{locale})},{key:'end',label:copy.end,value:r=>r.end_date,filter:{kind:'date'},render:r=>formatP6Date(r.end_date,{locale})},
   {key:'hours',label:copy.hours,value:r=>r.planned_hours,filter:{kind:'number'},render:r=>formatP6Number(p6MeasuredNumber(r.planned_hours),{precision:2,locale})},
   {key:'percent',label:copy.percent,value:r=>p6MeasuredNumber(r.allocation_percent)===null?null:staffingAllocationPercent(r.allocation_percent),filter:{kind:'number'},render:r=>formatP6Number(p6MeasuredNumber(r.allocation_percent)===null?null:staffingAllocationPercent(r.allocation_percent),{precision:2,locale})},
   {key:'status',label:copy.status,value:r=>statusLabel(r.assignment_status),render:r=><P6SemanticBadge semanticValue={r.assignment_status} label={statusLabel(r.assignment_status)} tone={semanticEntry(r.assignment_status)?.tone??'neutral'}/>},
  ]} actions={row=><P6ActionMenu label={personName(row.employee_id)+' · '+projectName(row.project_id)} onView={()=>{setSelection(undefined);setReadOnly(true);updateWorkspace({staffingAssignmentId:row.id,...clearStaffingCandidateAssignment});}} onEdit={capabilities.canWrite?()=>{setReadOnly(false);setSelection(row);updateWorkspace({staffingAssignmentId:row.id,...clearStaffingCandidateAssignment});}:undefined}/> }/>}
  {activeSelection===null&&!canKeepCreateForm&&<p role="status">{createDisabledReason}</p>}
  {activeSelection!==undefined&&data&&(activeSelection!==null||canKeepCreateForm)&&<AssignmentForm key={activeSelection?.id??(candidateForm?verifiedCandidate?.employeeId+'-'+needScopeId:scopedNeed?.id)??'new'} organizationId={organizationId} initialEmployeeId={employeeId} initialProjectId={projectId} initialNeedId={scopedNeed?.id} candidate={candidateForm?verifiedCandidate:null} candidateReturnHref={candidateReturnHref} row={activeSelection} data={data} copy={copy} detailNeedHref={detailNeedHref} detailCapacityHref={detailCapacityHref} detailTimeHref={detailTimeHref} onNeedConflict={()=>void query.refetch()} scopeIssue={candidateForm&&!candidateReady?(query.isFetching||candidateChecking?copy.loading:copy.candidateUnavailable):activeSelection===null&&!canCreateInScope?createDisabledReason:undefined} readOnly={readOnly||Boolean(requestedAssignmentId&&selection===undefined)||!capabilities.canWrite} onClose={closeSelection} onSaved={async confirmed=>{
    const {id}=confirmed;
    const refreshed=await query.refetch();
    const persisted=!refreshed.isError?staffingAssignmentInRegister(confirmed,refreshed.data?.rows??[]):null;
    setReceipt({href:persisted?null:staffingAssignmentReceiptHref(orgId,confirmed,params),requiresReload:!persisted});
    if(persisted){setSelection(persisted);setReadOnly(true);updateWorkspace({staffingAssignmentId:id,...clearStaffingCandidateAssignment});}
    else closeSelection();
    onChanged();
    const active=tenant.active?.id===organizationId?tenant.active:null;
    void refreshStaffingReadModels(cache,[orgId,organizationId,active?.slug],confirmed.project_id,'resources');
  }}/>}
 </section>;
}

function AssignmentForm({organizationId,initialEmployeeId,initialProjectId,initialNeedId,candidate,candidateReturnHref,row,data,copy,detailNeedHref,detailCapacityHref,detailTimeHref,onNeedConflict,scopeIssue,readOnly,onClose,onSaved}:{organizationId:string;initialEmployeeId?:string;initialProjectId?:string;initialNeedId?:string;candidate:CandidateAssignmentScope|null;candidateReturnHref:string|null;row:Assignment|null;data:{people:Person[];projects:Project[];roles:Role[];needs:Need[]};copy:ReturnType<typeof staffingAssignmentCopy>;detailNeedHref:string|null;detailCapacityHref:string|null;detailTimeHref:string|null;onNeedConflict:()=>void;scopeIssue?:string;readOnly:boolean;onClose:()=>void;onSaved:(receipt:StaffingAssignmentStored)=>Promise<void>}){
 const capabilities=useResourceCapabilities();
 const cache=useQueryClient();
 const tenant=useP6Tenant();
 const canReadEdit=capabilities.canRead&&!tenant.loading&&!tenant.switching&&!tenant.error&&tenant.active?.id===organizationId&&tenant.allowedModules.includes('resources');
 const fixedNeed=Boolean(!row&&initialNeedId);
 const initialNeed=visibleStaffingNeed(data.needs,staffingRecordId(initialNeedId),staffingRecordId(initialProjectId));
 const initialRole=staffingAssignmentFunctionId(initialNeed?.requested_function_id,data.roles);
 const [form,setForm]=useState({employee:row?.employee_id??candidate?.employeeId??(initialEmployeeId!=='all'?initialEmployeeId:'')??'',project:row?.project_id??(data.projects.some(project=>project.id===initialProjectId)?initialProjectId!:''),need:row?.staffing_need_id??initialNeedId??'',role:row?row.function_id??'':initialRole??'',start:row?.start_date??initialNeed?.start_date??'',end:row?.end_date??initialNeed?.end_date??'',hours:row?String(row.planned_hours):'',percent:row?String(staffingAllocationPercent(row.allocation_percent)):'',status:row?.assignment_status??'planned',reason:row?.assignment_reason??''});
 const [initialForm]=useState(()=>JSON.stringify(form));
 const dirty=JSON.stringify(form)!==initialForm;
 const [saving,setSaving]=useState(false),[error,setError]=useState('');
 const pending=useRef(false);
 const unconfirmedCreate=useRef<StaffingAssignmentAttempt|null>(null);
 const [unconfirmedEdit,setUnconfirmedEdit]=useState<StaffingAssignmentEditAttempt|null>(null);
 const [dateReset,setDateReset]=useState(0);
 const locale=useP6SelectorLanguage()==='EN'?'en':'fr';
 const set=(key:keyof typeof form,value:string)=>{setError('');setForm(current=>({...current,[key]:value}));};
 const linkedNeed=visibleStaffingNeed(data.needs,staffingRecordId(form.need),staffingRecordId(form.project));
 const requestedRoleId=staffingAssignmentFunctionId(linkedNeed?.requested_function_id,data.roles);
 const requestedRole=data.roles.find(role=>role.id===requestedRoleId);
 const periodIssue=staffingAssignmentPeriodIssue(form.start,form.end,form.status,linkedNeed);
 const authorityIssue=staffingAssignmentAuthorityIssue(form.status,staffingAllocationPercent(Number(form.percent)/100),capabilities);
 function applyNeedDates(){
  if(!linkedNeed)return;
  setForm(current=>({...current,start:linkedNeed.start_date,end:linkedNeed.end_date}));
  setDateReset(value=>value+1);
  setError('');
 }
 const candidateMismatch=Boolean(candidate&&(staffingRecordId(form.employee)!==candidate.employeeId||staffingRecordId(form.project)!==candidate.projectId
  ||staffingRecordId(form.need)!==candidate.needId||form.start<candidate.from||form.end>candidate.to));
 const validationIssue = scopeIssue ?? (candidateMismatch ? copy.candidateUnavailable : !form.employee || !form.project || !form.role ? copy.required
  : !staffingAssignmentFunctionId(form.role,data.roles) ? copy.roleUnavailable
  : form.need&&!linkedNeed ? copy.wrongProject
  : periodIssue ? copy[periodIssue]
  : !form.hours.trim() || !form.percent.trim() || !Number.isFinite(Number(form.hours)) || !Number.isFinite(Number(form.percent)) || Number(form.hours)<0 || Number(form.percent)<0 ? copy.quantity
  : !form.reason.trim() ? copy.reasonRequired
  : authorityIssue ? copy[authorityIssue]
  : undefined);
 async function verifyEdit(attempt:StaffingAssignmentEditAttempt){
  if(!canReadEdit||!row||attempt.id!==row.id||attempt.values.organization_id!==organizationId||
     attempt.values.project_id!==row.project_id||attempt.values.employee_id!==row.employee_id)return;
  const result=await readStaffingAssignmentPage<Assignment>(db,{
   organizationId,projectId:row.project_id,employeeId:row.employee_id,assignmentId:attempt.id,
  },0,0,()=>db.from('project_staffing_assignments').select(assignmentWriteFields,{count:'exact'})
   .eq('organization_id',organizationId).eq('project_id',row.project_id).eq('employee_id',row.employee_id).eq('id',attempt.id).range(0,0));
  const observed=result.data?.[0];
  if(result.error||!observed||!staffingAssignmentEditMatches(attempt,observed)){setError(copy.editUnconfirmed);return;}
  void cache.invalidateQueries({queryKey:['resource-server-audit',organizationId]});
  await onSaved(observed);
  setUnconfirmedEdit(null);
 }
 async function recoverEdit(attempt:StaffingAssignmentEditAttempt){
  setUnconfirmedEdit(attempt);
  try{await verifyEdit(attempt);}catch{setError(copy.editUnconfirmed);}
 }
 async function verifyEditOnly(){
  if(!unconfirmedEdit||!canReadEdit||pending.current)return;
  pending.current=true;setSaving(true);setError('');
  try{await verifyEdit(unconfirmedEdit);}catch{setError(copy.editUnconfirmed);}
  finally{pending.current=false;setSaving(false);}
 }
 async function save(event:React.FormEvent){
  event.preventDefault();
  if(unconfirmedEdit||!canReadEdit)return;
  if(readOnly||pending.current||!dirty||validationIssue)return;
  pending.current=true;setSaving(true);setError('');
  const payload={organization_id:organizationId,employee_id:form.employee,project_id:form.project,staffing_need_id:form.need||null,function_id:form.role,start_date:form.start,end_date:form.end,planned_hours:Number(form.hours),allocation_percent:Number(form.percent)/100,assignment_status:form.status,assignment_reason:form.reason.trim()};
  let editAttempt:StaffingAssignmentEditAttempt|null=null;
  try{
   const previous=unconfirmedCreate.current;
   const id=row?.id??previous?.id??crypto.randomUUID();
   if(row)editAttempt={id,values:payload,expectedUpdatedAt:row.updated_at};
   if(previous){
    if(!staffingAssignmentWriteMatches(previous.values,payload)){setError(copy.restoreAttempt);return;}
    const existing=await readStaffingAssignmentPage<Assignment>(db,{
     organizationId,projectId:payload.project_id,employeeId:payload.employee_id,assignmentId:previous.id,
    },0,0,()=>db.from('project_staffing_assignments').select(assignmentWriteFields,{count:'exact'})
     .eq('organization_id',organizationId).eq('project_id',payload.project_id).eq('employee_id',payload.employee_id)
     .eq('id',previous.id).range(0,0));
    if(existing.error){setError(copy.resultUncertain);return;}
    const returned=existing.data?.[0];
    if(returned){
     if(returned.id!==previous.id||!staffingAssignmentWriteMatches(previous.values,returned)){setError(copy.stale);return;}
     unconfirmedCreate.current=null;
     void cache.invalidateQueries({queryKey:['resource-server-audit',organizationId]});
     await onSaved(returned);
     return;
    }
   }
   if(!row)unconfirmedCreate.current={id,values:payload};
   const command=(await db.rpc('p6one_hr_staffing_assignment_write' as never,{
    p_organization_id:organizationId,p_id:id,p_expected_updated_at:row?.updated_at??null,p_values:payload,
   } as never)) as PostgrestSingleResponse<StaffingAssignmentStored>;
   // Older schemas retain their own RLS-bound path. A live command refusal
   // never retries the same action through a direct table write.
   const result=missingResourceRpc(command.error,'p6one_hr_staffing_assignment_write')
    ? row?await db.from('project_staffing_assignments').update(payload).eq('organization_id',organizationId).eq('id',row.id).eq('updated_at',row.updated_at).select(assignmentWriteFields)
      :await db.from('project_staffing_assignments').insert({...payload,id}).select(assignmentWriteFields)
    :{data:command.data?[command.data]:null,error:command.error,status:command.status};
   if(result.error){
    if(result.error.message==='RH_ASSIGNMENT_WRITE_CONFLICT'){setError(copy.stale);return;}
    if(editAttempt&&(result.status===0||result.status===408||result.status>=500)){await recoverEdit(editAttempt);return;}
    if(!row&&(result.status===0||result.status>=500)){setError(copy.resultUncertain);return;}
    if(!previous||result.error.code!=='23505')unconfirmedCreate.current=null;
    setError(staffingAssignmentError(copy,result.error));
    if(result.error.message==='RH_ASSIGNMENT_NEED_PERIOD_DENIED')onNeedConflict();
    return;
   }
   if(result.data?.length!==1||result.data[0].id!==id||!staffingAssignmentWriteMatches(payload,result.data[0])||
      (editAttempt&&!staffingAssignmentEditMatches(editAttempt,result.data[0]))){
    if(editAttempt&&result.data?.length!==0){await recoverEdit(editAttempt);return;}
    setError(row?copy.stale:copy.resultUncertain);
    return;
   }
   unconfirmedCreate.current=null;
   void cache.invalidateQueries({queryKey:['resource-server-audit',organizationId]});
   await onSaved(result.data[0]);
  }catch{
    if(editAttempt)await recoverEdit(editAttempt);
    else setError(unconfirmedCreate.current?copy.resultUncertain:copy.saveFailed);
  }finally{pending.current=false;setSaving(false);}
 }
 const field=(key:keyof typeof form,label:string,type='text')=><label className="space-y-1 text-sm"><span>{label}</span>{type==='date'?<P6DateInput aria-label={label} required disabled={readOnly||saving} value={form[key]} resetKey={dateReset} min={readOnly?undefined:linkedNeed?.start_date} max={readOnly?undefined:linkedNeed?.end_date} onValueChange={value=>set(key,value)}/>:<input className={`${hrInputClassName} w-full`} type={type} step={type==='number'?staffingQuantityStep:undefined} min={type==='number'?0:undefined} value={form[key]} onChange={e=>set(key,e.target.value)} required/>}</label>;
 return <ResourceFormShell title={readOnly?copy.view:row?copy.edit:copy.create} description={copy.formDescription} onClose={()=>{if(!pending.current)onClose();}} onSubmit={save} dirty={dirty} busy={saving} valid={dirty&&!readOnly&&!unconfirmedEdit&&!validationIssue} disabledReason={validationIssue??copy.unchanged} readOnly={readOnly||Boolean(unconfirmedEdit)} submitLabel={copy.save} afterForm={row&&<>{unconfirmedEdit&&<P6Button type="button" disabled={!canReadEdit||saving} onClick={()=>void verifyEditOnly()}>{copy.verifyEdit}</P6Button>}{!unconfirmedEdit&&(readOnly&&<div className="flex flex-wrap gap-2">{detailNeedHref&&<Link href={detailNeedHref} className={goldenSecondaryButtonClassName}>{copy.openNeed}</Link>}{detailCapacityHref&&<Link href={detailCapacityHref} className={goldenSecondaryButtonClassName}>{copy.openAssignedCapacity}</Link>}{detailTimeHref&&<Link href={detailTimeHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.openTime}</Link>}</div>)}<ResourceAuditPanel organizationId={organizationId} entityId={row.id}/></>}><div className="grid gap-4 sm:grid-cols-2">
  <label className="space-y-1 text-sm"><span>{copy.resource}</span><select required className={`${hrSelectClassName} w-full`} value={form.employee} disabled={!!row||Boolean(candidate)} onChange={e=>set('employee',e.target.value)}><option value="">{copy.chooseResource}</option>{data.people.map(p=><option key={p.id} value={p.id} disabled={!p.is_active||!['active','probation','preboarding','notice_period'].includes(p.employment_status)}>{p.full_name} · {p.employee_number}{!p.is_active?` · ${copy.inactive}`:''}</option>)}</select></label>
  <label className="space-y-1 text-sm"><span>{copy.project}</span><select required className={`${hrSelectClassName} w-full`} value={form.project} disabled={Boolean(row)||fixedNeed} onChange={e=>setForm(current=>({...current,project:e.target.value,need:data.needs.some(need=>need.id===current.need&&need.project_id===e.target.value)?current.need:''}))}><option value="">{copy.chooseProject}</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></label>
  <label className="space-y-1 text-sm"><span>{copy.role}</span><select required className={`${hrSelectClassName} w-full`} value={form.role} onChange={e=>set('role',e.target.value)}><option value="">{copy.chooseRole}</option>{data.roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
  <label className="space-y-1 text-sm"><span>{copy.need}</span><select className={`${hrSelectClassName} w-full`} value={form.need} disabled={fixedNeed} onChange={e=>set('need',e.target.value)}><option value="">{copy.unlinked}</option>{row?.staffing_need_id&&!detailNeedHref&&<option value={row.staffing_need_id} disabled>{copy.needUnavailable}</option>}{data.needs.filter(n=>n.project_id===form.project&&(n.id===row?.staffing_need_id||['open','partially_staffed'].includes(n.staffing_status))).map(n=><option key={n.id} value={n.id}>{n.title}</option>)}</select></label>
  <label className="space-y-1 text-sm"><span>{copy.status}</span><select className={`${hrSelectClassName} w-full`} value={form.status} onChange={e=>set('status',e.target.value)}>{Object.entries(copy.statuses).map(([key,label])=><option key={key} value={key} disabled={staffingAssignmentValidationRequired(key,0)&&capabilities.canValidate!==true}>{label}</option>)}</select></label>
  {linkedNeed&&<div className="flex flex-wrap items-center gap-2 text-xs sm:col-span-2">
   <p>{copy.needPeriod} · {formatP6Date(linkedNeed.start_date,{locale})} → {formatP6Date(linkedNeed.end_date,{locale})}</p>
   {!readOnly&&<P6Button variant="secondary" onClick={applyNeedDates}>{copy.useNeedDates}</P6Button>}
  </div>}
  {linkedNeed?.requested_function_id&&<div className="flex flex-wrap items-center gap-2 text-xs sm:col-span-2">
   {requestedRole?<><p>{copy.requestedRole} · <strong>{requestedRole.name}</strong></p>
    {!readOnly&&form.role!==requestedRole.id&&<P6Button variant="secondary" disabled={saving} onClick={()=>set('role',requestedRole.id)}>{copy.useRequestedRole}</P6Button>}</>
    :<p role="status">{copy.requestedRoleUnavailable}</p>}
  </div>}
  {field('start',copy.start,'date')}{field('end',copy.end,'date')}{field('hours',copy.hours,'number')}{field('percent',copy.percent,'number')}
  <label className="space-y-1 text-sm sm:col-span-2"><span>{copy.reason}</span><textarea required className={`${hrInputClassName} min-h-24 w-full`} value={form.reason} onChange={e=>set('reason',e.target.value)}/></label>
 </div>{candidate&&candidateReturnHref&&!dirty&&<Link href={candidateReturnHref} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.backToCandidates}</Link>}{!readOnly&&authorityIssue&&<p role="status" className="mt-4 text-sm text-slate-700 dark:text-slate-200">{copy[authorityIssue]}</p>}{error&&<p role="alert" className="mt-4 rounded-lg border border-rose-500 p-3 text-sm">{error}</p>}</ResourceFormShell>;
}
