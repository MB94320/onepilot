'use client';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {ResourceFormShell} from './ResourceFormShell';
import {useEffect,useMemo,useRef,useState} from 'react';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useQuery} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {P6ActionMenu,P6Button,P6CoverageNotice,P6EmptyState,P6PageActions,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {P6ViewSwitcher} from '@/components/p6/P6ViewSwitcher';
import {formatP6Date,formatP6Number} from '@/lib/p6-ui/formatters';
import {useResourceCapabilities} from './ResourceCapabilities';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {readResourceColumns} from '@/lib/hr/resourceSourceCompatibility';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {hrInputClassName,hrSelectClassName} from './HrReferenceUi';
import {staffingQuantityStep} from '@/lib/hr/resourceStaffing';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {staffingNeedHref,staffingRecordId,staffingRecordUnavailable} from '@/lib/hr/staffingRecordNavigation';
import {staffingNeedCandidatesHref} from '@/lib/hr/resourceStaffingCandidates';
import {staffingNeedCopy} from '@/lib/hr/staffingNeedCopy';
import {staffingNeedAttemptMatches,staffingNeedReceiptLocation,type StaffingNeedAttempt} from '@/lib/hr/staffingNeedReceipt';
import {resourceSkillNeedIsOpen} from '@/lib/hr/resourceSkillMatrixPresentation';
import {staffingNeedsSkillScope,staffingSkillCatalogueHref,staffingSkillProjectContext,staffingNeedSkillCatalogueHref,staffingSkillSourceDefaults,staffingProjectResourceReturnHref} from '@/lib/hr/staffingSkillNavigation';
type Need={id:string;project_id:string;code:string;title:string;description:string|null;requested_function_id:string|null;start_date:string;end_date:string;requested_hours:number;staffing_status:string;priority:string;decision_comment:string|null;updated_at:string};
type NeedSkill={staffing_need_id:string;canonical_skill_id:string|null;skill_id:string|null;required_level:number};
type Reference={id:string;name:string};
type SkillReference=Reference&{code?:string|null;family?:string|null;category?:string|null};
type Project=Reference&{code:string};
const db=createClient();
const rows=<T,>(r:{data:unknown;error:unknown}):T[]=>{if(r.error||!Array.isArray(r.data)||r.data.length>=1000)throw Error('STAFFING_NEEDS_READ_INCOMPLETE');return r.data as T[];};
export function ResourceStaffingNeeds({orgId,organizationId,projectId,onChanged,openCreateOnMount=false}:{orgId:string;organizationId:string;projectId?:string;onChanged:()=>void;openCreateOnMount?:boolean}){
 const cap=useResourceCapabilities();
 const {active,allowedModules,loading:tenantLoading,error:tenantError,switching:tenantSwitching}=useP6Tenant();
 const language=useP6SelectorLanguage(),copy=staffingNeedCopy(language),locale=language==='EN'?'en':'fr';
 const statuses:Record<string,string>=copy.statuses,priorities:Record<string,string>=copy.priorities;
 const search=useSearchParams();
 const [workspace,updateWorkspace]=useWorkspaceQuery({staffingNeedId:'',staffingSkillId:'',...staffingSkillSourceDefaults});
 const needValues=search.getAll('staffingNeedId');
 const requestedNeedId=needValues.length===1?staffingRecordId(workspace.staffingNeedId):null;
 const [selected,setSelected]=useState<Need|null|undefined>(()=>openCreateOnMount&&cap.canWrite&&!workspace.staffingNeedId?null:undefined);
 const [readOnly,setReadOnly]=useState(false);
 const [receipt,setReceipt]=useState<{attempt:StaffingNeedAttempt;href:string|null;pending:boolean}|null>(null);
 const receiptBusy=useRef(false);
 const [checkingReceipt,setCheckingReceipt]=useState(false);
 const query=useQuery({queryKey:['rh-staffing-needs','skill-picker-v2',organizationId,projectId],queryFn:async()=>{
  let request=db.from('project_staffing_needs').select('*').eq('organization_id',organizationId).order('start_date').limit(1001);
  if(projectId&&projectId!=='all')request=request.eq('project_id',projectId);
  const [needs,links,projects,functions,skills]=await Promise.all([request,
   readResourceColumns(
    ()=>db.from('project_staffing_need_skills').select('staffing_need_id,canonical_skill_id,skill_id,required_level').eq('organization_id',organizationId).limit(1001),
    ()=>db.from('project_staffing_need_skills').select('staffing_need_id,skill_id,required_level').eq('organization_id',organizationId).limit(1001),
    'canonical_skill_id',
   ),
   db.from('project_projects').select('id,code,name').eq('organization_id',organizationId).limit(1001),
   db.from('hr_functions').select('id,name').eq('organization_id',organizationId).eq('is_active',true).limit(1001),
   resourcePagedCollection<SkillReference>((from,to)=>db.from('hr_skill_catalog').select('id,code,name,family,category',{count:'exact'}).eq('organization_id',organizationId).eq('is_active',true).is('archived_at',null).order('id').range(from,to),skill=>skill.id)]);
  return {needs:rows<Need>(needs),links:rows<NeedSkill>(links.result),canonicalRequirementsAvailable:!links.historical,projects:rows<Project>(projects),functions:rows<Reference>(functions),skills};
 }});
 const data=query.data;
 const skillValues=search.getAll('staffingSkillId');
 const requestedSkill=skillValues.length>0?(skillValues.length===1&&workspace.staffingSkillId?workspace.staffingSkillId:'invalid'):'';
 const projectReturnRequested=search.has('staffingProjectResourceReturn');
 const visibleNeeds=data?.needs??[];
 const skillScope=staffingNeedsSkillScope(projectReturnRequested?visibleNeeds.filter(resourceSkillNeedIsOpen):visibleNeeds,data?.links??[],data?.skills??[],requestedSkill,data?.canonicalRequirementsAvailable===true);
 const staffingProject=search.get('staffingSkillProject');
 const returnValues=search.getAll('staffingSkillReturn');
 const projectContextRequested=['staffingSkillProject','staffingSkillView','staffingSkillResource'].some(key=>search.has(key));
 const projectContextAmbiguous=['staffingSkillProject','staffingSkillView','staffingSkillResource','projectId'].some(key=>search.getAll(key).length>1);
 const skillReturnContext=query.isSuccess&&skillScope.skill&&!skillScope.unavailable&&!projectContextAmbiguous&&staffingProject&&staffingProject===projectId
  ?staffingSkillProjectContext(search.get('staffingSkillView')??'',staffingProject,skillScope.skill.id,skillScope.rows,data?.links??[],search.get('staffingSkillResource')??undefined):null;
 const skillReturnReady=query.isSuccess&&!query.isFetching&&!query.isPlaceholderData&&cap.canRead&&!tenantLoading&&!tenantError&&!tenantSwitching;
 const skillCatalogueHref=skillReturnReady&&skillScope.skill&&!skillScope.unavailable&&active?.id===organizationId&&allowedModules.includes('resources')&&(!projectContextRequested||skillReturnContext)
  ?staffingSkillCatalogueHref(orgId,skillScope.skill.id,skillReturnContext??undefined,returnValues):null;
 const projectSkillHref=skillReturnReady&&projectReturnRequested&&skillScope.skill&&!skillScope.unavailable&&active?.id===organizationId
  &&allowedModules.includes('projects')&&allowedModules.includes('resources')&&data?.projects.some(project=>project.id===projectId)
  ?staffingProjectResourceReturnHref(orgId,projectId,skillScope.skill.id,search,skillScope.rows,data.links):null;
 const requestedRows=requestedNeedId?skillScope.rows.filter(row=>row.id.toLowerCase()===requestedNeedId):[];
 const activeSelection=selected===undefined&&requestedRows.length===1?requestedRows[0]:selected;
 const activeNeedRows=activeSelection&&query.isSuccess?skillScope.rows.filter(need=>need.id===activeSelection.id):[];
 const activeNeed=activeNeedRows.length===1&&activeNeedRows[0].project_id===activeSelection?.project_id?activeNeedRows[0]:null;
 const skillSourceHref=activeNeed&&cap.canRead&&data?.canonicalRequirementsAvailable&&active?.id===organizationId&&allowedModules.includes('resources')
  ?(skillId:string)=>data.links.some(link=>link.staffing_need_id===activeNeed.id&&link.canonical_skill_id===skillId)&&data.skills.some(skill=>skill.id===skillId)
   ?staffingNeedSkillCatalogueHref(orgId,skillId,activeNeed,new URLSearchParams(search.toString())):null
  :undefined;
 const canReadReceipt=cap.canRead&&!tenantLoading&&!tenantSwitching&&!tenantError&&active?.id===organizationId&&
  (orgId===active.id||orgId===active.slug)&&allowedModules.includes('resources');
 const assignmentsHref=canReadReceipt&&query.isSuccess&&!query.isFetching&&!query.isPlaceholderData&&activeNeed&&search.getAll('projectId').length<=1
  ?staffingNeedHref(orgId,activeNeed,'assignments',new URLSearchParams(search.toString())):null;
 const candidateHref=canReadReceipt&&query.isSuccess&&!query.isFetching&&!query.isPlaceholderData&&activeNeed&&
  data?.projects.filter(project=>project.id===activeNeed.project_id).length===1
  ?staffingNeedCandidatesHref(orgId,activeNeed,new URLSearchParams(search.toString())):null;
 const receiptContext=useRef({canRead:canReadReceipt,organizationId});
 useEffect(()=>{
  receiptContext.current={canRead:canReadReceipt,organizationId};
  return ()=>{receiptContext.current={canRead:false,organizationId};};
 },[canReadReceipt,organizationId]);
 const canWrite=cap.canWrite && data?.canonicalRequirementsAvailable===true;
 const createDisabledReason = !cap.canWrite ? copy.write
  : query.isLoading ? copy.loading
  : !data ? copy.unavailable
  : copy.canonicalUnavailable;
 const closeSelection=()=>{setSelected(undefined);updateWorkspace({staffingNeedId:''});};

 async function reopenSavedNeed(attempt:StaffingNeedAttempt){
  if(attempt.organizationId!==organizationId||receiptBusy.current)return;
  setReceipt({attempt,href:null,pending:true});
  if(!receiptContext.current.canRead)return;
  receiptBusy.current=true;setCheckingReceipt(true);
  try{
   const refreshed=await query.refetch();
   const result=refreshed.isSuccess?refreshed.data:null;
   if(!receiptContext.current.canRead||receiptContext.current.organizationId!==attempt.organizationId)return;
   if(result){
    const params=new URLSearchParams(window.location.search);
    const skillValues=params.getAll('staffingSkillId');
    const skill=skillValues.length===1?skillValues[0]:skillValues.length?'invalid':'';
    const visible=staffingNeedsSkillScope(result.needs,result.links,result.skills,skill,result.canonicalRequirementsAvailable);
    const location=staffingNeedReceiptLocation(orgId,attempt,result.needs,visible.rows,params);
    if(location.state==='visible'){
     setReceipt({attempt,href:null,pending:false});
     setSelected(undefined);
     setReadOnly(true);
     updateWorkspace({staffingNeedId:location.row.id});
     return;
    }
    if(location.state==='outside-filter'){
     setReceipt({attempt,href:location.href,pending:false});
     closeSelection();
     return;
    }
   }
   setReceipt({attempt,href:null,pending:true});
   closeSelection();
  }catch{
   setReceipt({attempt,href:null,pending:true});
   closeSelection();
  }finally{receiptBusy.current=false;setCheckingReceipt(false);}
 }
 return <section className="space-y-4"><header className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">{copy.title}</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{copy.description}</p></div><P6PageActions><P6Button variant="primary" disabled={!canWrite} disabledReason={createDisabledReason} onClick={()=>{updateWorkspace({staffingNeedId:''});setReadOnly(false);setSelected(null);}}>{copy.create}</P6Button></P6PageActions></header>
  {receipt?.attempt.organizationId===organizationId&&<div className="flex flex-wrap items-center gap-3">
   <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{copy.saved}</p>
   {receipt.pending&&<><p className="text-sm">{copy.receiptPending}</p>{canReadReceipt&&<P6Button loading={checkingReceipt} onClick={()=>void reopenSavedNeed(receipt.attempt)}>{copy.verifySave}</P6Button>}</>}
   {receipt.href&&canReadReceipt&&<Link href={receipt.href} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.openSaved}</Link>}
  </div>}
  {staffingRecordUnavailable(workspace.staffingNeedId,query.isSuccess,activeSelection)&&<P6EmptyState title={copy.recordUnavailable} description={copy.recordUnavailableDetail} action={<P6Button onClick={closeSelection}>{copy.back}</P6Button>}/>}
  {data?.canonicalRequirementsAvailable===false&&<P6CoverageNotice title={copy.requirementsCoverage} tone="warning">{copy.canonicalUnavailable}</P6CoverageNotice>}
  {requestedSkill&&query.isSuccess&&<div className="flex flex-wrap items-center gap-3">
   <p role="status" className="text-sm">{skillScope.skill?<>{copy.skillScope} · <strong>{skillScope.skill.name}</strong></>:copy.skillScopeUnavailable}</p>
   {projectSkillHref&&<Link className={goldenSecondaryButtonClassName} href={projectSkillHref} prefetch={false}>{copy.returnProjectSkill}</Link>}
   {!projectReturnRequested&&skillCatalogueHref&&<Link className={goldenSecondaryButtonClassName} href={skillCatalogueHref} prefetch={false}>{copy.openSkill}</Link>}
   {skillReturnReady&&(projectReturnRequested?!projectSkillHref:!skillCatalogueHref&&(returnValues.length>0||projectContextRequested))&&<P6CoverageNotice title={copy.skillReturnUnavailable} tone="warning">{copy.skillReturnUnavailableDetail}</P6CoverageNotice>}
   <P6Button onClick={()=>updateWorkspace({staffingSkillId:'',staffingNeedId:'',...staffingSkillSourceDefaults})}>{copy.clearSkillScope}</P6Button>
  </div>}
  {requestedSkill&&query.isSuccess&&skillScope.unavailable?<P6EmptyState
   title={skillScope.skill?copy.skillScopeIncomplete:copy.skillScopeUnavailable}
   description={skillScope.skill?copy.skillScopeIncompleteDetail:copy.skillScopeUnavailableDetail}/>
  :<P6DataTable label={copy.register} rows={skillScope.rows} loading={query.isLoading} error={query.isError?copy.unavailable:undefined} onRetry={()=>void query.refetch()} canCopy={cap.canExport} canExport={cap.canExport} contextKey="rh-staffing-needs" emptyTitle={skillScope.skill?copy.noSkillNeeds:undefined} columns={[
   {key:'title',label:copy.name,value:r=>r.title,filter:{kind:'text'}},
   {key:'project',label:copy.project,value:r=>data?.projects.find(p=>p.id===r.project_id)?.name??copy.projectUnavailable,filter:{kind:'text'}},
   {key:'function',label:copy.role,value:r=>data?.functions.find(p=>p.id===r.requested_function_id)?.name??copy.missing},
   {key:'start',label:copy.from,value:r=>r.start_date,filter:{kind:'date'},render:r=>formatP6Date(r.start_date,{locale})},{key:'end',label:copy.to,value:r=>r.end_date,filter:{kind:'date'},render:r=>formatP6Date(r.end_date,{locale})},
   {key:'hours',label:copy.hours,value:r=>r.requested_hours,render:r=>formatP6Number(r.requested_hours,{locale,precision:2}),filter:{kind:'number'}},
   {key:'status',label:copy.status,value:r=>statuses[r.staffing_status]??copy.unknown,render:r=><P6SemanticBadge semanticValue={r.staffing_status} label={statuses[r.staffing_status]??copy.unknown}/>},
   {key:'priority',label:copy.priority,value:r=>priorities[r.priority]??copy.unknown,secondary:true},
   {key:'requirements',label:copy.requirements,value:r=>data?.links.filter(l=>l.staffing_need_id===r.id).map(l=>`${data.skills.find(s=>s.id===l.canonical_skill_id)?.name??copy.historical} · ${copy.level} ${l.required_level}`).join(' ; ')||(data?.canonicalRequirementsAvailable===false?copy.canonicalUnavailable:copy.emptyRequirements),secondary:true},
  ]} actions={r=><P6ActionMenu label={r.title} onView={()=>{setSelected(undefined);setReadOnly(true);updateWorkspace({staffingNeedId:r.id});}} onEdit={canWrite?()=>{setReadOnly(false);setSelected(r);updateWorkspace({staffingNeedId:r.id});}:undefined}/>}/>}
  {activeSelection===null&&!canWrite&&<p role="status">{createDisabledReason}</p>}
  {activeSelection!==undefined&&data&&(activeSelection!==null||canWrite)&&<NeedForm key={activeSelection?activeSelection.id+':'+activeSelection.updated_at+':'+(readOnly?'view':'edit'):'new'} organizationId={organizationId} initialProjectId={projectId} row={activeSelection} projectSkillHref={activeNeed?projectSkillHref:null} assignmentsHref={assignmentsHref} candidateHref={candidateHref} skillSourceHref={skillSourceHref} data={data} readOnly={readOnly||Boolean(requestedNeedId&&selected===undefined)||!canWrite} canReadReceipt={canReadReceipt} onClose={closeSelection} onSaved={async attempt=>{
    await reopenSavedNeed(attempt);
    onChanged();
  }}/>}
 </section>;
}
function NeedForm({organizationId,initialProjectId,row,projectSkillHref,assignmentsHref,candidateHref,skillSourceHref,data,readOnly,canReadReceipt,onClose,onSaved}:{organizationId:string;initialProjectId?:string;row:Need|null;projectSkillHref:string|null;assignmentsHref:string|null;candidateHref:string|null;skillSourceHref?:(skillId:string)=>string|null;data:{links:NeedSkill[];projects:Project[];functions:Reference[];skills:SkillReference[]};readOnly:boolean;canReadReceipt:boolean;onClose:()=>void;onSaved:(attempt:StaffingNeedAttempt)=>Promise<void>}){
 const cap=useResourceCapabilities(),[id]=useState(()=>row?.id??crypto.randomUUID());
 const pending=useRef(false);
 const [unconfirmed,setUnconfirmed]=useState<StaffingNeedAttempt|null>(null);
 const [committed,setCommitted]=useState(false);
 const language=useP6SelectorLanguage(),copy=staffingNeedCopy(language),locale=language==='EN'?'en':'fr';
 const statuses:Record<string,string>=copy.statuses,priorities:Record<string,string>=copy.priorities;
 const [originalForm]=useState({project_id:row?.project_id??(data.projects.some(project=>project.id===initialProjectId)?initialProjectId!:''),title:row?.title??'',description:row?.description??'',requested_function_id:row?.requested_function_id??'',start_date:row?.start_date??'',end_date:row?.end_date??'',requested_hours:row?String(row.requested_hours):'',staffing_status:row?.staffing_status??'open',priority:row?.priority??'normal',decision_comment:row?.decision_comment??''});
 const [form,setForm]=useState(originalForm);
 const originalRequirements=useMemo(()=>Object.fromEntries(data.links.filter(l=>l.staffing_need_id===row?.id&&l.canonical_skill_id).map(l=>[l.canonical_skill_id!,String(l.required_level)])),[data.links,row?.id]);
 const [requirements,setRequirements]=useState<Record<string,string>>(originalRequirements);
 const [saving,setSaving]=useState(false),[error,setError]=useState(''),[skillView,setSkillView]=useState('selected'),[chapter,setChapter]=useState('all'),[subchapter,setSubchapter]=useState('all');
 const dirty = !readOnly && (JSON.stringify(form) !== JSON.stringify(originalForm)
  || JSON.stringify(Object.entries(requirements).sort()) !== JSON.stringify(Object.entries(originalRequirements).sort()));
 const skillOptions=useMemo<SkillReference[]>(()=>{
  const accessible=new Set(data.skills.map(skill=>skill.id));
  return [...data.skills,...Object.keys(originalRequirements).filter(id=>!accessible.has(id)).map(id=>({id,name:copy.skillUnavailable}))];
 },[data.skills,originalRequirements,copy.skillUnavailable]);
 const chapters=[...new Set(skillOptions.map(skill=>skill.family||copy.unclassified))].sort((a,b)=>a.localeCompare(b,locale));
 const subchapters=[...new Set(skillOptions.filter(skill=>chapter==='all'||(skill.family||copy.unclassified)===chapter).map(skill=>skill.category||copy.unclassified))].sort((a,b)=>a.localeCompare(b,locale));
 const requirementRows=skillOptions.filter(skill=>(skillView==='all'||Object.hasOwn(requirements,skill.id))&&(chapter==='all'||(skill.family||copy.unclassified)===chapter)&&(subchapter==='all'||(skill.category||copy.unclassified)===subchapter));
 const set=(key:keyof typeof form,value:string)=>setForm(current=>({...current,[key]:value}));
 const validationIssue = !form.title.trim() || !form.project_id ? copy.needProject
  : !form.start_date || !form.end_date || form.end_date<form.start_date ? copy.invalidPeriod
  : !form.requested_hours.trim() || !Number.isFinite(Number(form.requested_hours)) || Number(form.requested_hours)<0 ? copy.invalidHours
  : !form.decision_comment.trim() ? copy.missingReason
  : Object.values(requirements).some(level=>!/^[0-4]$/.test(level)) ? copy.missingLevel
  : undefined;
 async function save(event:React.FormEvent){
  event.preventDefault();
  if(readOnly||pending.current||committed||unconfirmed||!dirty||validationIssue)return;
  const attempt:StaffingNeedAttempt={id,organizationId,expectedVersion:row?.updated_at??null,
   values:{...form,title:form.title.trim(),requested_function_id:form.requested_function_id||null,requested_hours:Number(form.requested_hours)},
   skills:Object.entries(requirements).map(([canonical_skill_id,level])=>({canonical_skill_id,required_level:Number(level)}))};
  pending.current=true;setSaving(true);setError('');
  try {
    const result=await db.rpc('p6one_hr_save_staffing_need' as never,{p_organization_id:organizationId,p_id:id,p_expected_updated_at:attempt.expectedVersion,p_values:attempt.values,p_skills:attempt.skills} as never);
    if(result.error&&(result.error.message==='RH_NEED_CONCURRENT_UPDATE'||result.error.code==='42501')){
      setError(result.error.code==='42501'?copy.write:copy.conflict);
      return;
    }
    if(result.error&&result.status>=400&&result.status<500&&result.status!==408){
      setError(copy.rejected);
      return;
    }
    if(result.error||result.data!==id){
      setUnconfirmed(attempt);
      setError(copy.uncertain);
      return;
    }
    setCommitted(true);
    await onSaved(attempt);
  }catch{
    setUnconfirmed(attempt);
    setError(copy.uncertain);
  }finally{
    pending.current=false;setSaving(false);
  }
 }
 async function verifySave(){
  if(!canReadReceipt||!unconfirmed||pending.current||committed)return;
  const attempt=unconfirmed;
  pending.current=true;setSaving(true);setError('');
  try{
   const project=attempt.values.project_id;
   const persisted=await db.from('project_staffing_needs')
    .select('id,organization_id,project_id,updated_at,title,description,requested_function_id,start_date,end_date,requested_hours,staffing_status,priority,decision_comment').eq('organization_id',organizationId)
    .eq('project_id',project).eq('id',attempt.id).maybeSingle();
   if(persisted.error||!persisted.data){setError(copy.uncertain);return;}
   const skills=await db.from('project_staffing_need_skills').select('staffing_need_id,canonical_skill_id,required_level',{count:'exact'})
    .eq('organization_id',organizationId).eq('staffing_need_id',attempt.id).not('canonical_skill_id','is',null).limit(101);
   const recheck=await db.from('project_staffing_needs').select('updated_at').eq('organization_id',organizationId)
    .eq('project_id',project).eq('id',attempt.id).maybeSingle();
   if(skills.error||skills.count!==skills.data?.length||!skills.data||recheck.error||recheck.data?.updated_at!==persisted.data.updated_at||
      !staffingNeedAttemptMatches(attempt,persisted.data,skills.data)){
    setError(copy.uncertain);
    return;
   }
   setCommitted(true);
   await onSaved(attempt);
  }catch{
   setError(copy.uncertain);
  }finally{
   pending.current=false;setSaving(false);
  }
 }
 const field=(key:keyof typeof form,label:string,type='text')=><label className="space-y-1 text-sm"><span>{label}</span>{type==='date'?<P6DateInput aria-label={label} required disabled={readOnly||saving} value={form[key]} onValueChange={value=>set(key,value)}/>:<input className={`${hrInputClassName} w-full`} type={type} value={form[key]} onChange={e=>set(key,e.target.value)} required step={type==='number'?staffingQuantityStep:undefined} min={type==='number'?0:undefined}/>}</label>;
 const skillsSection = <section className="mt-4 min-w-0 space-y-3" aria-label={copy.requirements}>
   <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">{copy.skills}</h3><p role="status" className="mt-1 text-xs text-slate-600 dark:text-slate-300">{copy.selected} · {formatP6Number(Object.keys(requirements).length,{locale})}</p></div><P6ViewSwitcher value={skillView} onChange={setSkillView} items={[{key:'selected',label:copy.selected},{key:'all',label:copy.catalogue}]}/></div>
   <P6DataTable label={copy.skills} rows={requirementRows} pageSize={12} minWidthClassName="min-w-[620px]" canCopy={false} canExport={false} filtersActive={chapter!=='all'||subchapter!=='all'} onResetFilters={()=>{setChapter('all');setSubchapter('all');}} filters={<div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs">{copy.chapter}<select aria-label={copy.chapter} className={hrSelectClassName+' w-full'} value={chapter} onChange={e=>{setChapter(e.target.value);setSubchapter('all');}}><option value="all">{copy.allChapters}</option>{chapters.map(value=><option key={value} value={value}>{value}</option>)}</select></label><label className="space-y-1 text-xs">{copy.subchapter}<select aria-label={copy.subchapter} className={hrSelectClassName+' w-full'} value={subchapter} onChange={e=>setSubchapter(e.target.value)}><option value="all">{copy.allSubchapters}</option>{subchapters.map(value=><option key={value} value={value}>{value}</option>)}</select></label></div>} emptyDescription={skillView==='selected'?copy.noSelected:copy.noSkills} columns={[
    {key:'skill',label:copy.canonicalSkill,value:skill=>skill.name,cellClassName:'min-w-[16rem]',render:skill=><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" aria-label={copy.retain+' '+skill.name} disabled={readOnly||saving} checked={Object.hasOwn(requirements,skill.id)} onChange={e=>setRequirements(current=>{const next={...current};if(e.target.checked)next[skill.id]='';else delete next[skill.id];return next;})}/><span>{skill.name}</span></label>},
    {key:'level',label:copy.level,value:skill=>Object.hasOwn(requirements,skill.id)&&requirements[skill.id]!==''?Number(requirements[skill.id]):null,filter:{kind:'number'},render:skill=>Object.hasOwn(requirements,skill.id)?<div className="space-y-1"><select required aria-label={copy.level+' '+skill.name} aria-invalid={requirements[skill.id]===''||undefined} disabled={readOnly||saving} className={hrSelectClassName+' min-w-28'} value={requirements[skill.id]} onChange={e=>setRequirements(current=>({...current,[skill.id]:e.target.value}))}><option value="">{copy.choose}</option>{[0,1,2,3,4].map(level=><option key={level} value={level}>N{level}</option>)}</select>{requirements[skill.id]===''&&<p className="text-xs text-rose-700 dark:text-rose-300">{copy.explicitLevel}</p>}</div>:copy.notSelected},
    {key:'selected',label:copy.selectedRequirement,value:skill=>Object.hasOwn(requirements,skill.id)?copy.yes:copy.no},
    {key:'code',label:copy.code,value:skill=>skill.code??null,secondary:true},
    {key:'chapter',label:copy.chapter,value:skill=>skill.family??copy.unclassified,secondary:true},
    {key:'subchapter',label:copy.subchapter,value:skill=>skill.category??copy.unclassified,secondary:true},
   ]} actions={readOnly&&skillSourceHref?skill=>{
    const href=skillSourceHref(skill.id);
    return href?<Link href={href} className={goldenSecondaryButtonClassName} prefetch={false} aria-label={`${copy.openRequirementSkill} · ${skill.name}`}>{copy.openRequirementSkill}</Link>:null;
   }:undefined}/>
   {data.links.some(l=>l.staffing_need_id===row?.id&&l.skill_id)&&<p role="note" className="text-xs">{copy.legacyRequirements}</p>}
  </section>;
 const history = row && <div className="mt-5"><ResourceAuditPanel organizationId={organizationId} entityId={row.id}/></div>;
 return <ResourceFormShell
  title={readOnly?copy.detail:row?copy.edit:copy.create}
  description={copy.formDescription}
  onClose={onClose} onSubmit={save} dirty={dirty||!!unconfirmed} busy={saving} valid={dirty&&!validationIssue&&!unconfirmed&&!committed}
  readOnly={readOnly} submitLabel={copy.save}
  disabledReason={unconfirmed?copy.uncertain:validationIssue??copy.unchanged}
  afterForm={<>{readOnly&&projectSkillHref&&<Link href={projectSkillHref} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.returnProjectSkill}</Link>}{readOnly&&candidateHref&&<Link href={candidateHref} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.openCandidates}</Link>}{readOnly&&assignmentsHref&&<Link href={assignmentsHref} className={goldenSecondaryButtonClassName}>{copy.openAssignments}</Link>}{readOnly&&skillsSection}{history}</>}
 >
  <div className="grid gap-4 sm:grid-cols-2">
  {field('title',copy.name)}
  <label className="space-y-1 text-sm"><span>{copy.project}</span><select className={`${hrSelectClassName} w-full`} required disabled={!!row} value={form.project_id} onChange={e=>set('project_id',e.target.value)}><option value="">{copy.choose}</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></label>
  <label className="space-y-1 text-sm"><span>{copy.role}</span><select className={`${hrSelectClassName} w-full`} value={form.requested_function_id} onChange={e=>set('requested_function_id',e.target.value)}><option value="">{copy.missing}</option>{data.functions.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
  <label className="space-y-1 text-sm"><span>{copy.needStatus}</span><select className={`${hrSelectClassName} w-full`} value={form.staffing_status} onChange={e=>set('staffing_status',e.target.value)}>{Object.entries(statuses).map(([key,label])=><option key={key} value={key} disabled={['partially_staffed','staffed'].includes(key)&&!cap.canValidate}>{label}</option>)}</select></label>
  {field('start_date',copy.from,'date')}{field('end_date',copy.to,'date')}{field('requested_hours',copy.formHours,'number')}
  <label className="space-y-1 text-sm"><span>{copy.priority}</span><select className={`${hrSelectClassName} w-full`} value={form.priority} onChange={e=>set('priority',e.target.value)}>{Object.entries(priorities).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  <label className="space-y-1 text-sm sm:col-span-2"><span>{copy.detailDescription}</span><textarea className={`${hrInputClassName} w-full`} value={form.description} onChange={e=>set('description',e.target.value)}/></label>
  <label className="space-y-1 text-sm sm:col-span-2"><span>{copy.reason}</span><textarea required className={`${hrInputClassName} w-full`} value={form.decision_comment} onChange={e=>set('decision_comment',e.target.value)}/></label>
  </div>
  {!readOnly&&skillsSection}
  {unconfirmed&&!committed&&canReadReceipt&&<P6Button loading={saving} onClick={()=>void verifySave()}>{copy.verifySave}</P6Button>}
  {committed&&<p role="status" className="mt-4 text-sm">{copy.saved}</p>}
  {error&&<p role="alert" className="mt-4 rounded border border-rose-400 p-3 text-sm">{error}</p>}
 </ResourceFormShell>;
}
