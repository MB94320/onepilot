'use client';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {ResourceFormShell} from './ResourceFormShell';
import {formatP6Date,formatP6Number,p6MeasuredNumber} from '@/lib/p6-ui/formatters';
import {useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {P6ActionMenu,P6Button,P6EmptyState,P6PageActions,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {semanticEntry} from '@/lib/business/taxonomies';
import {hrInputClassName,hrSelectClassName} from './HrReferenceUi';
import {useResourceCapabilities} from './ResourceCapabilities';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {staffingAllocationPercent,staffingQuantityStep} from '@/lib/hr/resourceStaffing';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {staffingNeedHref,staffingRecordId,staffingRecordUnavailable,visibleStaffingNeed} from '@/lib/hr/staffingRecordNavigation';

type Person={id:string;full_name:string;employee_number:string;is_active:boolean;employment_status:string};
type Project={id:string;name:string;code:string};
type Role={id:string;name:string};
type Need={id:string;title:string;project_id:string;staffing_status:string};
type Assignment={id:string;employee_id:string;project_id:string;staffing_need_id:string|null;function_id:string|null;start_date:string;end_date:string;planned_hours:number;allocation_percent:number;assignment_status:string;assignment_reason:string|null;updated_at:string};
const db=createClient();
const statuses:Record<string,string>={proposed:'Proposée',planned:'Planifiée',confirmed:'Confirmée',active:'Active',completed:'Terminée',cancelled:'Annulée'};
const entityRows=<T,>(result:{error:unknown;data:unknown}):T[]=>{if(result.error||!Array.isArray(result.data)||result.data.length>=1000)throw Error('Les affectations ou leurs références ne sont pas toutes accessibles. Filtrez une ressource ou réessayez.');return result.data as T[];};

/** Writes the existing canonical assignment master; no staffing copy in RH.
 * Resource and Project immediately consume the same persisted assignment id. */
export function ResourceStaffingAssignments({orgId,organizationId,employeeId,projectId,onChanged,openCreateOnMount=false}:{orgId:string;organizationId:string;employeeId?:string;projectId?:string;onChanged:()=>void;openCreateOnMount?:boolean}){
 const capabilities=useResourceCapabilities();
 const english=useP6SelectorLanguage()==='EN';
 const search=useSearchParams();
 const [workspace,updateWorkspace]=useWorkspaceQuery({staffingAssignmentId:'',staffingNeedScope:''});
 const requestedAssignmentId=staffingRecordId(workspace.staffingAssignmentId);
 const scopeRequested=Boolean(workspace.staffingNeedScope);
 const [selection,setSelection]=useState<Assignment|null|undefined>(()=>openCreateOnMount&&capabilities.canWrite&&!scopeRequested&&!workspace.staffingAssignmentId?null:undefined);
 const [readOnly,setReadOnly]=useState(false);
 const needScopeId=staffingRecordId(workspace.staffingNeedScope);
 const projectScopeId=staffingRecordId(projectId);
 const query=useQuery({queryKey:['resource-assignment-register',organizationId,employeeId,projectId,needScopeId],enabled:!scopeRequested||Boolean(needScopeId&&projectScopeId),queryFn:async()=>{
  let assignments=db.from('project_staffing_assignments').select('*').eq('organization_id',organizationId).order('start_date',{ascending:false}).limit(1001);
  if(employeeId&&employeeId!=='all')assignments=assignments.eq('employee_id',employeeId);
  if(projectId&&projectId!=='all')assignments=assignments.eq('project_id',projectId);
  if(needScopeId)assignments=assignments.eq('staffing_need_id',needScopeId);
  const [rows,people,projects,roles,needs]=await Promise.all([
   assignments,
   db.from('hr_employee_overview').select('id,full_name,employee_number,is_active,employment_status').eq('organization_id',organizationId).limit(1001),
   db.from('project_projects').select('id,name,code').eq('organization_id',organizationId).limit(1001),
   db.from('hr_functions').select('id,name').eq('organization_id',organizationId).eq('is_active',true).limit(1001),
   db.from('project_staffing_needs').select('id,title,project_id,staffing_status').eq('organization_id',organizationId).limit(1001),
  ]);
  return {rows:entityRows<Assignment>(rows),people:entityRows<Person>(people),projects:entityRows<Project>(projects),roles:entityRows<Role>(roles),needs:entityRows<Need>(needs)};
 }});
 const data=query.data;
 const scopedNeed=visibleStaffingNeed(data?.needs??[],needScopeId,projectScopeId);
 const scopeAvailable=!scopeRequested||Boolean(scopedNeed);
 const scopeUnavailable=english?'This staffing need is unavailable for the selected project.':'Ce besoin de staffing est indisponible pour le projet sélectionné.';
 const selectedAssignment=selection===undefined&&requestedAssignmentId?data?.rows.find(row=>row.id.toLowerCase()===requestedAssignmentId):selection;
 const activeSelection=scopeAvailable&&(!scopedNeed||!selectedAssignment||(selectedAssignment.staffing_need_id===scopedNeed.id&&selectedAssignment.project_id===scopedNeed.project_id))?selectedAssignment:undefined;
 const returnHref=scopedNeed?staffingNeedHref(orgId,scopedNeed,'needs',new URLSearchParams(search.toString())):null;
 const capacityHref=scopedNeed?staffingNeedHref(orgId,scopedNeed,'employees',new URLSearchParams(search.toString())):null;
 const scopedProjectAvailable=!scopedNeed||data?.projects.some(project=>project.id===scopedNeed.project_id);
 const canCreateInScope=!scopeRequested||Boolean(scopedNeed&&scopedProjectAvailable&&['open','partially_staffed'].includes(scopedNeed.staffing_status));
 const createDisabledReason = !capabilities.canWrite ? 'L’autorisation d’écriture Ressources est requise.'
  : query.isLoading ? 'Chargement des références d’affectation.'
  : !scopeAvailable ? scopeUnavailable
  : !scopedProjectAvailable ? (english?'The linked project is unavailable.':'Le projet lié est indisponible.')
  : !canCreateInScope ? (english?'Assignments can be added to open or partially staffed needs.':'Seuls les besoins ouverts ou partiellement couverts acceptent une nouvelle affectation.')
  : 'Les références d’affectation sont indisponibles.';
 const personName=(id:string)=>data?.people.find(p=>p.id===id)?.full_name??'Ressource non accessible';
 const projectName=(id:string)=>data?.projects.find(p=>p.id===id)?.name??'Projet non accessible';
 const roleName=(id:string|null)=>data?.roles.find(r=>r.id===id)?.name??'Non renseigné';
 const closeSelection=()=>{setSelection(undefined);updateWorkspace({staffingAssignmentId:''});};
 return <section className="space-y-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">Affectations canoniques</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Projet, ressource, fonction, période et engagement. La charge affectée n’est pas du temps réalisé.</p></div><P6PageActions><P6Button variant="primary" disabled={!capabilities.canWrite||!data||!canCreateInScope} disabledReason={createDisabledReason} onClick={()=>{updateWorkspace({staffingAssignmentId:''});setReadOnly(false);setSelection(null);}}>Nouvelle affectation</P6Button></P6PageActions></div>
  {scopedNeed&&<div className="flex flex-wrap items-center gap-3"><p className="text-sm">{english?'Staffing need':'Besoin de staffing'} · <strong>{scopedNeed.title}</strong></p>{returnHref&&<Link href={returnHref} className={goldenSecondaryButtonClassName}>{english?'Return to staffing need':'Revenir au besoin de staffing'}</Link>}{capacityHref&&<Link href={capacityHref} className={goldenSecondaryButtonClassName}>{english?'View resources and capacity':'Voir les ressources et la capacité'}</Link>}</div>}
  {scopeRequested&&!query.isLoading&&!query.isError&&<div className="flex flex-wrap items-center gap-3">{!scopeAvailable&&<p role="status" className="text-sm">{scopeUnavailable}</p>}<P6Button onClick={()=>{setSelection(undefined);updateWorkspace({staffingNeedScope:'',staffingAssignmentId:''});}}>{english?'Clear need filter':'Retirer le filtre de besoin'}</P6Button></div>}
  {scopeAvailable&&staffingRecordUnavailable(workspace.staffingAssignmentId,query.isSuccess,activeSelection)&&<P6EmptyState title={english?'Staffing assignment unavailable':'Affectation de staffing indisponible'} description={english?'The requested record is unavailable in the current scope.':'La fiche demandée est indisponible dans le périmètre actuel.'} action={<P6Button onClick={closeSelection}>{english?'Back to the register':'Revenir au registre'}</P6Button>}/>}
  {(scopeAvailable||query.isLoading||query.isError)&&<P6DataTable label="Registre des affectations" rows={scopeAvailable?data?.rows??[]:[]} loading={query.isLoading} error={query.error?.message} onRetry={()=>void query.refetch()} canCopy={scopeAvailable&&capabilities.canExport} canExport={scopeAvailable&&capabilities.canExport} contextKey={scopedNeed?'rh-need-assignments':'rh-assignments'} legend="Affectations canoniques Ressources et références Projet contextuelles. Copie/export exigent la décision EXPORT du domaine ; READ seul ne les autorise jamais." columns={[
   {key:'person',label:'Ressource',value:r=>personName(r.employee_id),filter:{kind:'text'}},
   {key:'project',label:'Projet',value:r=>projectName(r.project_id),filter:{kind:'text'}},
   {key:'role',label:'Fonction',value:r=>roleName(r.function_id),filter:{kind:'text'}},
   {key:'need',label:'Besoin lié',value:r=>data?.needs.find(n=>n.id===r.staffing_need_id)?.title??'Sans besoin lié',secondary:true},
   {key:'start',label:'Début',value:r=>r.start_date,filter:{kind:'date'},render:r=>formatP6Date(r.start_date)},{key:'end',label:'Fin',value:r=>r.end_date,filter:{kind:'date'},render:r=>formatP6Date(r.end_date)},
   {key:'hours',label:'Affecté (h)',value:r=>r.planned_hours,filter:{kind:'number'},render:r=>formatP6Number(p6MeasuredNumber(r.planned_hours),{precision:2})},
   {key:'percent',label:'Allocation (%)',value:r=>p6MeasuredNumber(r.allocation_percent)===null?null:staffingAllocationPercent(r.allocation_percent),filter:{kind:'number'},render:r=>formatP6Number(p6MeasuredNumber(r.allocation_percent)===null?null:staffingAllocationPercent(r.allocation_percent),{precision:2})},
   {key:'status',label:'Statut',value:r=>statuses[r.assignment_status]??'Non renseigné',render:r=><P6SemanticBadge semanticValue={r.assignment_status} label={statuses[r.assignment_status]??'Non renseigné'} tone={semanticEntry(r.assignment_status)?.tone??'neutral'}/>},
  ]} actions={row=><P6ActionMenu label={personName(row.employee_id)+' · '+projectName(row.project_id)} onView={()=>{setSelection(undefined);setReadOnly(true);updateWorkspace({staffingAssignmentId:row.id});}} onEdit={capabilities.canWrite?()=>{setReadOnly(false);setSelection(row);updateWorkspace({staffingAssignmentId:row.id});}:undefined}/> }/>}
  {activeSelection===null&&(!capabilities.canWrite||!data||!canCreateInScope)&&<p role="status">{createDisabledReason}</p>}
  {activeSelection!==undefined&&data&&(activeSelection!==null||(capabilities.canWrite&&canCreateInScope))&&<AssignmentForm key={activeSelection?.id??scopedNeed?.id??'new'} organizationId={organizationId} initialEmployeeId={employeeId} initialProjectId={projectId} initialNeedId={scopedNeed?.id} row={activeSelection} data={data} readOnly={readOnly||Boolean(requestedAssignmentId&&selection===undefined)||!capabilities.canWrite} onClose={closeSelection} onSaved={()=>{closeSelection();void query.refetch();onChanged();}}/>}
 </section>;
}

function AssignmentForm({organizationId,initialEmployeeId,initialProjectId,initialNeedId,row,data,readOnly,onClose,onSaved}:{organizationId:string;initialEmployeeId?:string;initialProjectId?:string;initialNeedId?:string;row:Assignment|null;data:{people:Person[];projects:Project[];roles:Role[];needs:Need[]};readOnly:boolean;onClose:()=>void;onSaved:()=>void}){
 const capabilities=useResourceCapabilities();
 const cache=useQueryClient();
 const fixedNeed=Boolean(!row&&initialNeedId);
 const [form,setForm]=useState({employee:row?.employee_id??(initialEmployeeId!=='all'?initialEmployeeId:'')??'',project:row?.project_id??(data.projects.some(project=>project.id===initialProjectId)?initialProjectId!:''),need:row?.staffing_need_id??initialNeedId??'',role:row?.function_id??'',start:row?.start_date??'',end:row?.end_date??'',hours:row?String(row.planned_hours):'',percent:row?String(staffingAllocationPercent(row.allocation_percent)):'',status:row?.assignment_status??'planned',reason:row?.assignment_reason??''});
 const [initialForm]=useState(()=>JSON.stringify(form));
 const dirty=JSON.stringify(form)!==initialForm;
 const [saving,setSaving]=useState(false),[error,setError]=useState('');
 const set=(key:keyof typeof form,value:string)=>setForm(current=>({...current,[key]:value}));
 const validationIssue = !form.employee || !form.project || !form.role ? 'Sélectionnez la ressource, le projet et la fonction.'
  : form.need&&!data.needs.some(need=>need.id===form.need&&need.project_id===form.project) ? 'Le besoin lié n’appartient pas au projet sélectionné.'
  : !form.start || !form.end || form.end<form.start ? 'Renseignez une période valide.'
  : !form.hours.trim() || !form.percent.trim() || !Number.isFinite(Number(form.hours)) || !Number.isFinite(Number(form.percent)) || Number(form.hours)<0 || Number(form.percent)<0 ? 'Renseignez la charge et l’allocation avec des valeurs positives ou nulles.'
  : !form.reason.trim() ? 'Renseignez le motif de l’affectation.'
  : undefined;
 async function save(event:React.FormEvent){
  event.preventDefault();
  if(readOnly||saving||!dirty||validationIssue)return;
  setSaving(true);setError('');
  const payload={organization_id:organizationId,employee_id:form.employee,project_id:form.project,staffing_need_id:form.need||null,function_id:form.role,start_date:form.start,end_date:form.end,planned_hours:Number(form.hours),allocation_percent:Number(form.percent)/100,assignment_status:form.status,assignment_reason:form.reason.trim()};
  try{
   const result=row?await db.from('project_staffing_assignments').update(payload).eq('organization_id',organizationId).eq('id',row.id).eq('updated_at',row.updated_at).select('id'):await db.from('project_staffing_assignments').insert({...payload,id:crypto.randomUUID()}).select('id');
   if(result.error){
    const messages:Record<string,string>={RH_ASSIGNMENT_OUTSIDE_CONTRACT:'La période dépasse le contrat applicable de la ressource.',RH_RESOURCE_INELIGIBLE_FOR_ASSIGNMENT:'La ressource est inactive ou hors de sa période de disponibilité.',RH_STAFFING_VALIDATION_REQUIRED:'Cette confirmation ou surcharge nécessite l’autorisation de validation Ressources.',RH_ASSIGNMENT_ROLE_DENIED:'La fonction n’est pas accessible dans cette organisation.'};
    throw Error(Object.hasOwn(messages,result.error.message)?messages[result.error.message]:result.error.code==='23505'?'Une affectation identique existe déjà.':result.error.code==='42501'?'Votre autorisation ne permet pas cette affectation.':'La sauvegarde a été refusée. Vérifiez les références, le contrat, la période et vos droits.');
   }
   if(result.data?.length!==1)throw Error('Cette affectation a changé depuis son ouverture. Fermez la fiche et rechargez le registre.');
   void cache.invalidateQueries({queryKey:['resource-server-audit',organizationId]});
   onSaved();
  }catch(cause){setError(cause instanceof Error?cause.message:'La sauvegarde a échoué.');}finally{setSaving(false);}
 }
 const field=(key:keyof typeof form,label:string,type='text')=><label className="space-y-1 text-sm"><span>{label}</span>{type==='date'?<P6DateInput aria-label={label} required disabled={readOnly||saving} value={form[key]} onValueChange={value=>set(key,value)}/>:<input className={`${hrInputClassName} w-full`} type={type} step={type==='number'?staffingQuantityStep:undefined} min={type==='number'?0:undefined} value={form[key]} onChange={e=>set(key,e.target.value)} required/>}</label>;
 return <ResourceFormShell title={readOnly?'Détail de l’affectation':row?'Modifier l’affectation':'Nouvelle affectation'} description="Ressource, projet, fonction et charge engagée sur une période." onClose={onClose} onSubmit={save} dirty={dirty} busy={saving} valid={dirty&&!readOnly&&!validationIssue} disabledReason={validationIssue??'Aucune modification à enregistrer.'} readOnly={readOnly} submitLabel="Enregistrer l’affectation" afterForm={row&&<ResourceAuditPanel organizationId={organizationId} entityId={row.id}/> }><div className="grid gap-4 sm:grid-cols-2">
  <label className="space-y-1 text-sm"><span>Ressource</span><select required className={`${hrSelectClassName} w-full`} value={form.employee} disabled={!!row} onChange={e=>set('employee',e.target.value)}><option value="">Sélectionner une ressource</option>{data.people.map(p=><option key={p.id} value={p.id} disabled={!p.is_active||!['active','probation','preboarding','notice_period'].includes(p.employment_status)}>{p.full_name} · {p.employee_number}{!p.is_active?' · inactive':''}</option>)}</select></label>
  <label className="space-y-1 text-sm"><span>Projet</span><select required className={`${hrSelectClassName} w-full`} value={form.project} disabled={Boolean(row)||fixedNeed} onChange={e=>setForm(current=>({...current,project:e.target.value,need:data.needs.some(need=>need.id===current.need&&need.project_id===e.target.value)?current.need:''}))}><option value="">Sélectionner un projet</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></label>
  <label className="space-y-1 text-sm"><span>Fonction dans l’affectation</span><select required className={`${hrSelectClassName} w-full`} value={form.role} onChange={e=>set('role',e.target.value)}><option value="">Sélectionner une fonction canonique</option>{data.roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
  <label className="space-y-1 text-sm"><span>Besoin de staffing lié</span><select className={`${hrSelectClassName} w-full`} value={form.need} disabled={fixedNeed} onChange={e=>set('need',e.target.value)}><option value="">Sans besoin lié</option>{data.needs.filter(n=>n.project_id===form.project&&(n.id===row?.staffing_need_id||['open','partially_staffed'].includes(n.staffing_status))).map(n=><option key={n.id} value={n.id}>{n.title}</option>)}</select></label>
  <label className="space-y-1 text-sm"><span>Statut</span><select className={`${hrSelectClassName} w-full`} value={form.status} onChange={e=>set('status',e.target.value)}>{Object.entries(statuses).map(([key,label])=><option key={key} value={key} disabled={['active','confirmed'].includes(key)&&!capabilities.canValidate}>{label}</option>)}</select></label>
  {field('start','Début','date')}{field('end','Fin','date')}{field('hours','Charge affectée sur la période (h)','number')}{field('percent','Allocation de la ressource (%)','number')}
  <label className="space-y-1 text-sm sm:col-span-2"><span>Motif / justification</span><textarea required className={`${hrInputClassName} min-h-24 w-full`} value={form.reason} onChange={e=>set('reason',e.target.value)}/></label>
 </div>{error&&<p role="alert" className="mt-4 rounded-lg border border-rose-500 p-3 text-sm">{error}</p>}</ResourceFormShell>;
}
