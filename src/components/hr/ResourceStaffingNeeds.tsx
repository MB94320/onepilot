'use client';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {ResourceFormShell} from './ResourceFormShell';
import {useMemo,useState} from 'react';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {useQuery} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {P6ActionMenu,P6Button,P6EmptyState,P6PageActions,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {P6ViewSwitcher} from '@/components/p6/P6ViewSwitcher';
import {formatP6Date} from '@/lib/p6-ui/formatters';
import {useResourceCapabilities} from './ResourceCapabilities';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {canonicalSkillRequirementsUnavailable,readResourceColumns} from '@/lib/hr/resourceSourceCompatibility';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {hrInputClassName,hrSelectClassName} from './HrReferenceUi';
import {staffingQuantityStep} from '@/lib/hr/resourceStaffing';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {staffingNeedHref,staffingRecordId,staffingRecordUnavailable} from '@/lib/hr/staffingRecordNavigation';
type Need={id:string;project_id:string;code:string;title:string;description:string|null;requested_function_id:string|null;start_date:string;end_date:string;requested_hours:number;staffing_status:string;priority:string;decision_comment:string|null;updated_at:string};
type NeedSkill={staffing_need_id:string;canonical_skill_id:string|null;skill_id:string|null;required_level:number};
type Reference={id:string;name:string};
type SkillReference=Reference&{code?:string|null;family?:string|null;category?:string|null};
type Project=Reference&{code:string};
const db=createClient();
const statuses:Record<string,string>={draft:'Brouillon',open:'Ouvert',partially_staffed:'Partiellement couvert',staffed:'Couvert',closed:'Clos',cancelled:'Annulé'};
const priorities:Record<string,string>={low:'Basse',normal:'Normale',high:'Haute',critical:'Critique'};
const rows=<T,>(r:{data:unknown;error:unknown}):T[]=>{if(r.error||!Array.isArray(r.data)||r.data.length>=1000)throw Error('Les besoins ou leurs références ne sont pas tous accessibles. Réduisez le périmètre ou réessayez.');return r.data as T[];};
export function ResourceStaffingNeeds({orgId,organizationId,projectId,onChanged,openCreateOnMount=false}:{orgId:string;organizationId:string;projectId?:string;onChanged:()=>void;openCreateOnMount?:boolean}){
 const cap=useResourceCapabilities();
 const english=useP6SelectorLanguage()==='EN';
 const search=useSearchParams();
 const [workspace,updateWorkspace]=useWorkspaceQuery({staffingNeedId:''});
 const requestedNeedId=staffingRecordId(workspace.staffingNeedId);
 const [selected,setSelected]=useState<Need|null|undefined>(()=>openCreateOnMount&&cap.canWrite&&!workspace.staffingNeedId?null:undefined);
 const [readOnly,setReadOnly]=useState(false);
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
 const activeSelection=selected===undefined&&requestedNeedId?data?.needs.find(row=>row.id.toLowerCase()===requestedNeedId):selected;
 const assignmentsHref=activeSelection?staffingNeedHref(orgId,activeSelection,'assignments',new URLSearchParams(search.toString())):null;
 const canWrite=cap.canWrite && data?.canonicalRequirementsAvailable===true;
 const createDisabledReason = !cap.canWrite ? 'L’autorisation d’écriture Ressources est requise.'
  : query.isLoading ? 'Chargement des références de staffing.'
  : !data ? 'Les références de staffing sont indisponibles.'
  : canonicalSkillRequirementsUnavailable;
 const closeSelection=()=>{setSelected(undefined);updateWorkspace({staffingNeedId:''});};
 return <section className="space-y-4"><header className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">Besoins de staffing</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Besoin, fonction, période, volume et compétences requises. Sans exigences, le matching reste non calculable.</p></div><P6PageActions><P6Button variant="primary" disabled={!canWrite} disabledReason={createDisabledReason} onClick={()=>{updateWorkspace({staffingNeedId:''});setReadOnly(false);setSelected(null);}}>Nouveau besoin</P6Button></P6PageActions></header>
  {staffingRecordUnavailable(workspace.staffingNeedId,query.isSuccess,activeSelection)&&<P6EmptyState title={english?'Staffing need unavailable':'Besoin de staffing indisponible'} description={english?'The requested record is unavailable in the current scope.':'La fiche demandée est indisponible dans le périmètre actuel.'} action={<P6Button onClick={closeSelection}>{english?'Back to the register':'Revenir au registre'}</P6Button>}/>}
  {data?.canonicalRequirementsAvailable===false&&<p role="status" className="text-sm text-amber-800 dark:text-amber-200">{canonicalSkillRequirementsUnavailable}</p>}
  <P6DataTable label="Registre des besoins" rows={data?.needs??[]} loading={query.isLoading} error={query.error?.message} onRetry={()=>void query.refetch()} canCopy={cap.canExport} canExport={cap.canExport} contextKey="rh-staffing-needs" columns={[
   {key:'title',label:'Besoin',value:r=>r.title,filter:{kind:'text'}},
   {key:'project',label:'Projet',value:r=>data?.projects.find(p=>p.id===r.project_id)?.name??'Projet non accessible',filter:{kind:'text'}},
   {key:'function',label:'Fonction requise',value:r=>data?.functions.find(p=>p.id===r.requested_function_id)?.name??'Non renseignée'},
   {key:'start',label:'Début',value:r=>r.start_date,filter:{kind:'date'},render:r=>formatP6Date(r.start_date)},{key:'end',label:'Fin',value:r=>r.end_date,filter:{kind:'date'},render:r=>formatP6Date(r.end_date)},
   {key:'hours',label:'Demandé (h)',value:r=>r.requested_hours,render:r=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(r.requested_hours),filter:{kind:'number'}},
   {key:'status',label:'Statut',value:r=>statuses[r.staffing_status]??r.staffing_status,render:r=><P6SemanticBadge semanticValue={r.staffing_status} label={statuses[r.staffing_status]??r.staffing_status}/>},
   {key:'priority',label:'Priorité',value:r=>priorities[r.priority]??r.priority,secondary:true},
   {key:'requirements',label:'Exigences',value:r=>data?.links.filter(l=>l.staffing_need_id===r.id).map(l=>`${data.skills.find(s=>s.id===l.canonical_skill_id)?.name??'Référence historique'} · niveau ${l.required_level}`).join(' ; ')||(data?.canonicalRequirementsAvailable===false?'Exigences canoniques indisponibles':'Aucune exigence renseignée'),secondary:true},
  ]} actions={r=><P6ActionMenu label={r.title} onView={()=>{setSelected(undefined);setReadOnly(true);updateWorkspace({staffingNeedId:r.id});}} onEdit={canWrite?()=>{setReadOnly(false);setSelected(r);updateWorkspace({staffingNeedId:r.id});}:undefined}/>}/>
  {activeSelection===null&&!canWrite&&<p role="status">{createDisabledReason}</p>}
  {activeSelection!==undefined&&data&&(activeSelection!==null||canWrite)&&<NeedForm key={activeSelection?.id??'new'} organizationId={organizationId} initialProjectId={projectId} row={activeSelection} assignmentsHref={assignmentsHref} data={data} readOnly={readOnly||Boolean(requestedNeedId&&selected===undefined)||!canWrite} onClose={closeSelection} onSaved={()=>{closeSelection();void query.refetch();onChanged();}}/>}
 </section>;
}
function NeedForm({organizationId,initialProjectId,row,assignmentsHref,data,readOnly,onClose,onSaved}:{organizationId:string;initialProjectId?:string;row:Need|null;assignmentsHref:string|null;data:{links:NeedSkill[];projects:Project[];functions:Reference[];skills:SkillReference[]};readOnly:boolean;onClose:()=>void;onSaved:()=>void}){
 const cap=useResourceCapabilities(),[id]=useState(row?.id??crypto.randomUUID());
 const english=useP6SelectorLanguage()==='EN';
 const [originalForm]=useState({project_id:row?.project_id??(data.projects.some(project=>project.id===initialProjectId)?initialProjectId!:''),title:row?.title??'',description:row?.description??'',requested_function_id:row?.requested_function_id??'',start_date:row?.start_date??'',end_date:row?.end_date??'',requested_hours:row?String(row.requested_hours):'',staffing_status:row?.staffing_status??'open',priority:row?.priority??'normal',decision_comment:row?.decision_comment??''});
 const [form,setForm]=useState(originalForm);
 const originalRequirements=useMemo(()=>Object.fromEntries(data.links.filter(l=>l.staffing_need_id===row?.id&&l.canonical_skill_id).map(l=>[l.canonical_skill_id!,String(l.required_level)])),[data.links,row?.id]);
 const [requirements,setRequirements]=useState<Record<string,string>>(originalRequirements);
 const [saving,setSaving]=useState(false),[error,setError]=useState(''),[skillView,setSkillView]=useState('selected'),[chapter,setChapter]=useState('all'),[subchapter,setSubchapter]=useState('all');
 const dirty = !readOnly && (JSON.stringify(form) !== JSON.stringify(originalForm)
  || JSON.stringify(Object.entries(requirements).sort()) !== JSON.stringify(Object.entries(originalRequirements).sort()));
 const skillOptions=useMemo<SkillReference[]>(()=>{
  const accessible=new Set(data.skills.map(skill=>skill.id));
  return [...data.skills,...Object.keys(originalRequirements).filter(id=>!accessible.has(id)).map(id=>({id,name:'Compétence liée non accessible'}))];
 },[data.skills,originalRequirements]);
 const chapters=[...new Set(skillOptions.map(skill=>skill.family||'Non classé'))].sort((a,b)=>a.localeCompare(b,'fr'));
 const subchapters=[...new Set(skillOptions.filter(skill=>chapter==='all'||(skill.family||'Non classé')===chapter).map(skill=>skill.category||'Non classé'))].sort((a,b)=>a.localeCompare(b,'fr'));
 const requirementRows=skillOptions.filter(skill=>(skillView==='all'||Object.hasOwn(requirements,skill.id))&&(chapter==='all'||(skill.family||'Non classé')===chapter)&&(subchapter==='all'||(skill.category||'Non classé')===subchapter));
 const set=(key:keyof typeof form,value:string)=>setForm(current=>({...current,[key]:value}));
 const validationIssue = !form.title.trim() || !form.project_id ? 'Renseignez le nom du besoin et le projet.'
  : !form.start_date || !form.end_date || form.end_date<form.start_date ? 'Renseignez une période valide.'
  : !form.requested_hours.trim() || !Number.isFinite(Number(form.requested_hours)) || Number(form.requested_hours)<0 ? 'Renseignez un volume horaire positif ou égal à zéro.'
  : !form.decision_comment.trim() ? 'Renseignez le motif de la décision.'
  : Object.values(requirements).some(level=>!/^[0-4]$/.test(level)) ? 'Choisissez un niveau N0 à N4 pour chaque compétence retenue.'
  : undefined;
 async function save(event:React.FormEvent){
  event.preventDefault();
  if(readOnly||saving||!dirty||validationIssue)return;
  setSaving(true);setError('');
  const uncertainSave = 'Sauvegarde non confirmée. Relisez le besoin avant de réessayer ; une réponse perdue ne prouve pas l’absence d’enregistrement.';
  try {
    const result=await db.rpc('p6one_hr_save_staffing_need' as never,{p_organization_id:organizationId,p_id:id,p_expected_updated_at:row?.updated_at??null,p_values:{...form,title:form.title.trim(),requested_function_id:form.requested_function_id||null,requested_hours:Number(form.requested_hours)},p_skills:Object.entries(requirements).map(([canonical_skill_id,level])=>({canonical_skill_id,required_level:Number(level)}))} as never);
    if(result.error||result.data!==id){
      setError(result.error?.message==='RH_NEED_CONCURRENT_UPDATE'?'Ce besoin a changé depuis son ouverture. Rechargez-le avant de réessayer.':uncertainSave);
      return;
    }
  } catch {
    setError(uncertainSave);
    return;
  } finally {
    setSaving(false);
  }
  onSaved();
 }
 const field=(key:keyof typeof form,label:string,type='text')=><label className="space-y-1 text-sm"><span>{label}</span>{type==='date'?<P6DateInput aria-label={label} required disabled={readOnly||saving} value={form[key]} onValueChange={value=>set(key,value)}/>:<input className={`${hrInputClassName} w-full`} type={type} value={form[key]} onChange={e=>set(key,e.target.value)} required step={type==='number'?staffingQuantityStep:undefined} min={type==='number'?0:undefined}/>}</label>;
 const skillsSection = <section className="mt-4 min-w-0 space-y-3" aria-label="Exigences du besoin">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">Compétences requises</h3><p role="status" className="mt-1 text-xs text-slate-600 dark:text-slate-300">{Object.keys(requirements).length} exigence(s) retenue(s) · niveaux N0–N4 explicites.</p></div><P6ViewSwitcher value={skillView} onChange={setSkillView} items={[{key:'selected',label:'Exigences retenues'},{key:'all',label:'Catalogue'}]}/></div>
   <P6DataTable label="Compétences requises du besoin" rows={requirementRows} pageSize={12} minWidthClassName="min-w-[620px]" canCopy={false} canExport={false} filtersActive={chapter!=='all'||subchapter!=='all'} onResetFilters={()=>{setChapter('all');setSubchapter('all');}} filters={<div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs">Chapitre<select aria-label="Chapitre des exigences" className={hrSelectClassName+' w-full'} value={chapter} onChange={e=>{setChapter(e.target.value);setSubchapter('all');}}><option value="all">Tous les chapitres</option>{chapters.map(value=><option key={value} value={value}>{value}</option>)}</select></label><label className="space-y-1 text-xs">Sous-chapitre<select aria-label="Sous-chapitre des exigences" className={hrSelectClassName+' w-full'} value={subchapter} onChange={e=>setSubchapter(e.target.value)}><option value="all">Tous les sous-chapitres</option>{subchapters.map(value=><option key={value} value={value}>{value}</option>)}</select></label></div>} emptyDescription={skillView==='selected'?'Aucune exigence retenue. Ouvrez le catalogue pour rechercher les compétences utiles ; sans exigence, la couverture reste non calculable.':'Aucune compétence canonique active accessible.'} columns={[
    {key:'skill',label:'Compétence canonique',value:skill=>skill.name,cellClassName:'min-w-[16rem]',render:skill=><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5" aria-label={'Retenir '+skill.name} disabled={readOnly||saving} checked={Object.hasOwn(requirements,skill.id)} onChange={e=>setRequirements(current=>{const next={...current};if(e.target.checked)next[skill.id]='';else delete next[skill.id];return next;})}/><span>{skill.name}</span></label>},
    {key:'level',label:'Niveau requis',value:skill=>Object.hasOwn(requirements,skill.id)&&requirements[skill.id]!==''?Number(requirements[skill.id]):null,filter:{kind:'number'},render:skill=>Object.hasOwn(requirements,skill.id)?<div className="space-y-1"><select required aria-label={'Niveau requis '+skill.name} aria-invalid={requirements[skill.id]===''||undefined} disabled={readOnly||saving} className={hrSelectClassName+' min-w-28'} value={requirements[skill.id]} onChange={e=>setRequirements(current=>({...current,[skill.id]:e.target.value}))}><option value="">Choisir</option>{[0,1,2,3,4].map(level=><option key={level} value={level}>N{level}</option>)}</select>{requirements[skill.id]===''&&<p className="text-xs text-rose-700 dark:text-rose-300">Choisissez un niveau explicite.</p>}</div>:'Non retenue'},
    {key:'selected',label:'Exigence retenue',value:skill=>Object.hasOwn(requirements,skill.id)?'Oui':'Non'},
    {key:'code',label:'Code',value:skill=>skill.code??null,secondary:true},
    {key:'chapter',label:'Chapitre',value:skill=>skill.family??'Non classé',secondary:true},
    {key:'subchapter',label:'Sous-chapitre',value:skill=>skill.category??'Non classé',secondary:true},
   ]}/>
   {data.links.some(l=>l.staffing_need_id===row?.id&&l.skill_id)&&<p role="note" className="text-xs">Exigences historiques conservées sans remapping ; elles ne valent pas couverture canonique.</p>}
  </section>;
 const history = row && <div className="mt-5"><ResourceAuditPanel organizationId={organizationId} entityId={row.id}/></div>;
 return <ResourceFormShell
  title={readOnly?'Détail du besoin':row?'Modifier le besoin':'Nouveau besoin de staffing'}
  description="Projet, période, charge demandée et compétences requises."
  onClose={onClose} onSubmit={save} dirty={dirty} busy={saving} valid={dirty&&!validationIssue}
  readOnly={readOnly} submitLabel="Enregistrer le besoin"
  disabledReason={validationIssue??'Aucune modification à enregistrer.'}
  afterForm={<>{readOnly&&assignmentsHref&&<Link href={assignmentsHref} className={goldenSecondaryButtonClassName}>{english?'View assignments for this need':'Voir les affectations de ce besoin'}</Link>}{readOnly&&skillsSection}{history}</>}
 >
  <div className="grid gap-4 sm:grid-cols-2">
  {field('title','Besoin')}
  <label className="space-y-1 text-sm"><span>Projet</span><select className={`${hrSelectClassName} w-full`} required disabled={!!row} value={form.project_id} onChange={e=>set('project_id',e.target.value)}><option value="">Sélectionner</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></label>
  <label className="space-y-1 text-sm"><span>Fonction requise</span><select className={`${hrSelectClassName} w-full`} value={form.requested_function_id} onChange={e=>set('requested_function_id',e.target.value)}><option value="">Non renseignée</option>{data.functions.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
  <label className="space-y-1 text-sm"><span>Statut du besoin</span><select className={`${hrSelectClassName} w-full`} value={form.staffing_status} onChange={e=>set('staffing_status',e.target.value)}>{Object.entries(statuses).map(([key,label])=><option key={key} value={key} disabled={['partially_staffed','staffed'].includes(key)&&!cap.canValidate}>{label}</option>)}</select></label>
  {field('start_date','Début','date')}{field('end_date','Fin','date')}{field('requested_hours','Charge demandée sur la période (h)','number')}
  <label className="space-y-1 text-sm"><span>Priorité</span><select className={`${hrSelectClassName} w-full`} value={form.priority} onChange={e=>set('priority',e.target.value)}>{Object.entries(priorities).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  <label className="space-y-1 text-sm sm:col-span-2"><span>Description</span><textarea className={`${hrInputClassName} w-full`} value={form.description} onChange={e=>set('description',e.target.value)}/></label>
  <label className="space-y-1 text-sm sm:col-span-2"><span>Motif / décision</span><textarea required className={`${hrInputClassName} w-full`} value={form.decision_comment} onChange={e=>set('decision_comment',e.target.value)}/></label>
  </div>
  {!readOnly&&skillsSection}
  {error&&<p role="alert" className="mt-4 rounded border border-rose-400 p-3 text-sm">{error}</p>}
 </ResourceFormShell>;
}
