'use client';
import {useEffect,useMemo,useRef,useState,type KeyboardEvent} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {useQuery} from '@tanstack/react-query';
import {ArrowLeft,ChevronDown,ChevronRight,CheckCircle2,History} from 'lucide-react';
import {GoldenTable,type GoldenColumn} from '@/components/golden/GoldenTable';
import {GoldenFilterPanel,goldenPanelClassName,goldenDatasetSelectClassName,goldenInputClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6ActionMenu,P6Button,P6Drawer,P6EmptyState,P6PropertyGrid,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {P6FullscreenSurface} from '@/components/p6/P6FullscreenSurface';
import {P6Pagination,P6TableToolbar} from '@/components/p6/P6TableToolbar';
import ProjectVisualActions from '@/components/projects/ProjectVisualActions';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6CanonicalDirtyGuard} from '@/components/p6/useP6DirtyGuard';
import {createClient} from '@/lib/supabase/client';
import {useAuth} from '@/lib/AuthContext';
import {p6CopyDataText} from '@/lib/p6-ui/copyData';
import {sortGoldenRows} from '@/lib/projects/goldenModel';
import {resource360SkillsCopy,resource360SkillsDefaults} from '@/lib/hr/resource360SkillsNavigation';
import {resourceSkillAssessmentIndex,resourceSkillLevel,resourceSkillValidation} from '@/lib/hr/resourceSkills';
import {resourceSkillMatrixCell,resourceSkillRequirementLevels,resourceSkillRequirementDate,type ResourceSkillNeed,type ResourceSkillNeedLink} from '@/lib/hr/resourceSkillMatrixPresentation';
import {resourceSkillHierarchy,resourceSkillSelfLevel,resourceSkillBatchCommand,resourceSkillBatchIssues,resourceSkillOpenGroups,resourceSkillToggleGroup,resourceSkillHistorySource,type ResourceSkillObservation,type ResourceSkillEdit,type SkillTreeRow} from '@/lib/hr/resourceSkillWorkspace';
import type {ResourceSkillCatalogRecord} from '@/lib/hr/resourceSkillCatalog';
import DataExportMenu from './ResourceDataExportMenu';
import {useResourceCapabilities} from './ResourceCapabilities';
import {ResourceFormShell} from './ResourceFormShell';
import {ResourceSkillDecision} from './ResourceSkillDecision';
import {ResourceAuditPanel} from './ResourceAuditPanel';
import {resourceSkillAssessmentHistoryCopy,resourceSkillAssessmentHistoryItems} from './resourceSkillAssessmentHistoryCopy';

type Person={id:string;user_id?:string|null;full_name?:string|null;employee_number?:string|null;job_id?:string|null;job_name?:string|null};
type Phase='idle'|'saving'|'uncertain'|'committed';
const levels=[0,1,2,3,4];
const skillSortLabels:Record<string,string>={name:'Libellé',initial:'Initial',self:'Déclaration',current:'Validé',target:'Cible',gap:'Écart',validity:'Validité'};
const textLevel=(value:unknown)=>resourceSkillLevel(value)===null?'Non renseigné':'N'+String(value);

/** Hierarchical editing is a projection of the existing catalogue/assessment
 * master. No role, account binding, validation actor or new taxonomy is edited. */
export function ResourceSkillAssessmentWorkspace({organizationId,catalog,people,needs,links,requirementsAvailable=true,onSkill,onSaved,onEditingChange,resourceOriginRequested,resourceReturnHref}:{organizationId:string;requirementsAvailable?:boolean;resourceOriginRequested?:boolean;resourceReturnHref?:string|null;catalog:ResourceSkillCatalogRecord[];people:Person[];needs:ResourceSkillNeed[];links:ResourceSkillNeedLink[];onSkill:(id:string)=>void;onSaved:()=>Promise<void>;onEditingChange?:(editing:boolean)=>void}){
 const actorId=useAuth().rawUser?.id;
 const cap=useResourceCapabilities(),target=useRef<HTMLElement>(null),pending=useRef(false);
 const english=useP6SelectorLanguage()==='EN';
 const router=useRouter(),resourceCopy=resource360SkillsCopy(english);
 const historyLocale=english?'en':'fr',historyCopy=resourceSkillAssessmentHistoryCopy(historyLocale);
 const historySelection=useSearchParams().getAll('skill_history');
 const [scope,setScope]=useWorkspaceQuery({skill_resource:'',skill_scope:'applicable',skill_project:'all',skill_chapter:'all',skill_search:'',skill_open_chapters:'[]',skill_open_subchapters:'[]',skill_page:'0',skill_sort:'name',skill_direction:'asc',skill_history:'',...resource360SkillsDefaults});
 const person=people.find(p=>p.id===scope.skill_resource),[edits,setEdits]=useState<Record<string,ResourceSkillEdit>>({}),[phase,setPhase]=useState<Phase>('idle'),[message,setMessage]=useState(''),[evidenceSkill,setEvidenceSkill]=useState<ResourceSkillCatalogRecord|null>(null),[decision,setDecision]=useState<ResourceSkillObservation|null>(null);
 const ownAssessment=Boolean(actorId&&person?.user_id===actorId);
 const dirty=Object.keys(edits).length>0,busy=phase==='saving',{canDiscard,confirmation}=useP6CanonicalDirtyGuard(dirty,busy);
 useEffect(()=>{onEditingChange?.(dirty||busy);return()=>onEditingChange?.(false);},[dirty,busy,onEditingChange]);
 const query=useQuery({queryKey:['rh-skill-observations',organizationId,actorId,person?.id],enabled:!!actorId&&!!person&&cap.canRead,refetchOnMount:'always',queryFn:async()=>{
  const result=await createClient().from('hr_employee_skills').select('*',{count:'exact'}).eq('organization_id',organizationId).eq('employee_id',person!.id).limit(1000);
  if(result.error)throw Error('Les évaluations ne sont pas accessibles. Vérifiez vos droits puis réessayez.');
  if((result.count??0)>1000)throw Error('Le périmètre dépasse 1 000 évaluations ; aucune matrice tronquée n’est présentée.');
  return result.data as unknown as ResourceSkillObservation[];
 }});
 const index=useMemo(()=>resourceSkillAssessmentIndex(query.data??[]),[query.data]);
 const rowFor=(id:string)=>index.get(JSON.stringify([person?.id,id]));
 const historyPending=!!person&&cap.canRead&&!query.error&&(query.isFetching||!query.isFetchedAfterMount);
 const historyRow=cap.canRead&&query.isSuccess&&!historyPending?resourceSkillHistorySource(historySelection,person?.id,index):null;
 const closeHistory=()=>setScope({skill_history:''});
 const cellIssues=new Map(Object.values(edits).map(edit=>[edit.skillId,resourceSkillBatchIssues(edit,rowFor(edit.skillId))]));
 const hasCellIssues=[...cellIssues.values()].some(issues=>Object.keys(issues).length>0);
 const projectScope=requirementsAvailable?scope.skill_project:'all';
 const requirements=useMemo(()=>requirementsAvailable?resourceSkillRequirementLevels(needs,links,projectScope):new Map<string,number>(),[needs,links,projectScope,requirementsAvailable]);
 const noRequirement=requirementsAvailable?'Non requis':'Indisponible';
 const applicable=catalog.filter(s=>requirements.has(s.id)||index.has(JSON.stringify([person?.id,s.id])));
 const applicableIds=new Set(applicable.map(s=>s.id));
 const selected=catalog.filter(s=>(scope.skill_scope==='catalog'||scope.skill_chapter!=='all'||applicableIds.has(s.id))&&(projectScope==='all'||requirements.has(s.id))&&(scope.skill_chapter==='all'||(s.family||'Non classé')===scope.skill_chapter)&&(!scope.skill_search||[s.code,s.name,s.family,s.category].join(' ').toLocaleLowerCase().includes(scope.skill_search.toLocaleLowerCase())));
 const skillRanks=(()=>{
  const ordered=sortGoldenRows(selected,skill=>{const row=index.get(JSON.stringify([person?.id,skill.id]));
   if(scope.skill_sort==='initial')return resourceSkillLevel(row?.initial_level);
   if(scope.skill_sort==='self')return resourceSkillSelfLevel(row);
   if(scope.skill_sort==='current')return row&&resourceSkillValidation(row).validated?resourceSkillLevel(row.current_level):null;
   if(scope.skill_sort==='target')return resourceSkillLevel(row?.target_level);
   if(scope.skill_sort==='gap')return resourceSkillMatrixCell(row,'gap',requirements.get(skill.id),row===null,resourceSkillRequirementDate(needs,scope.skill_project,undefined,skill.id,links)).gap;
   if(scope.skill_sort==='validity')return row?.valid_until??null;
   return skill.name;
  },scope.skill_direction==='desc'?'desc':'asc');
  return new Map(ordered.map((skill,position)=>[skill.id,position]));
 })();
 const openChapters=resourceSkillOpenGroups(scope.skill_open_chapters,catalog.map(s=>s.family||'Non classé')),openSubchapters=resourceSkillOpenGroups(scope.skill_open_subchapters,catalog.map(s=>JSON.stringify([s.family||'Non classé',s.category||'Non classé']))),tree=resourceSkillHierarchy(selected,openChapters,openSubchapters,skillRanks);
 const pages=Math.max(1,Math.ceil(tree.length/60)),page=Math.max(0,Math.min(pages-1,Number.parseInt(scope.skill_page,10)||0));
 const progress=selected.filter(s=>resourceSkillSelfLevel(rowFor(s.id))!==null||resourceSkillValidation(rowFor(s.id)??{}).validated).length;
 const disabled=!cap.canWrite||phase!=='idle'||!person||query.isLoading||!!query.error;
 const dataReady=!!person&&!query.isLoading&&!query.error;
 async function changePerson(id:string){if(await canDiscard()){setEdits({});setPhase('idle');setMessage('');setScope({skill_resource:id,skill_page:'0',skill_history:'',...resource360SkillsDefaults});}}
 function edit(skillId:string,change:Partial<ResourceSkillEdit>){
  if(disabled||rowFor(skillId)===null||(!ownAssessment&&(Object.hasOwn(change,'self')||Object.hasOwn(change,'evidence'))))return;
  setEdits(previous=>({...previous,[skillId]:{...(previous[skillId]??{id:rowFor(skillId)?.id??crypto.randomUUID(),expected_updated_at:rowFor(skillId)?.updated_at??null,skillId}),...change}}));setMessage('');
 }
 const toggle=(key:'skill_open_chapters'|'skill_open_subchapters',value:string)=>setScope({[key]:resourceSkillToggleGroup(scope[key],value),skill_page:'0'});
 function levelInput(item:SkillTreeRow,field:'initial'|'self'|'target'){
  if(!item.skill)return null;
  const existing=rowFor(item.skill.id),editRow=edits[item.skill.id],value=editRow&&Object.hasOwn(editRow,field)?editRow[field]:field==='self'?resourceSkillSelfLevel(existing):field==='initial'?existing?.initial_level:existing?.target_level;
  if(field==='self'&&!ownAssessment)return <span>{textLevel(value)}</span>;
  const locked=disabled||existing===null||(field==='initial'&&existing?.initial_level!=null);
  const issue=cellIssues.get(item.skill.id)?.[field],issueId='skill-'+item.skill.id+'-'+field+'-issue',changed=!!editRow&&Object.hasOwn(editRow,field);
  return <div className={'min-w-0 rounded '+(changed?'ring-1 ring-amber-400/60':'')}><select data-skill-cell aria-invalid={!!issue} aria-describedby={issue?issueId:undefined} aria-label={`${field==='initial'?'Initial':field==='self'?'Déclaration':'Cible'} · ${item.skill.name}`} className={goldenDatasetSelectClassName+' min-w-24'} value={value??''} disabled={locked} onChange={e=>edit(item.skill!.id,{[field]:e.target.value===''?null:Number(e.target.value)})} onKeyDown={nextCell}><option value="" disabled={field!=='target'}>Non renseigné</option>{levels.map(n=><option key={n} value={n}>N{n}</option>)}</select>{issue&&<p id={issueId} role="alert" className="mt-1 max-w-32 whitespace-normal break-words text-xs text-rose-700 dark:text-rose-300">{issue}</p>}</div>;
 }
 function nextCell(event:KeyboardEvent<HTMLSelectElement>){if(event.key!=='Enter')return;event.preventDefault();const cells=[...event.currentTarget.closest('table')!.querySelectorAll<HTMLSelectElement>('select[data-skill-cell]:not(:disabled)')];cells[cells.indexOf(event.currentTarget)+1]?.focus();}
 async function save(){
  if(disabled||pending.current||!person||!dirty)return;
  let commands;try{commands=Object.values(edits).map(e=>resourceSkillBatchCommand(e,rowFor(e.skillId)));}catch(error){setMessage(error instanceof Error?error.message:'Vérifiez les niveaux du lot.');return;}
  pending.current=true;setPhase('saving');setMessage('');
  try{
   const result=await createClient().rpc('p6one_hr_save_skills' as never,{p_organization_id:organizationId,p_employee_id:person.id,p_entries:commands} as never);
   if(result.error){const known=/^RH_SKILL_/.test(result.error.message);setMessage(known?'Le lot a été refusé. Les changements locaux sont conservés ; relisez les versions et vos autorisations.':'Réponse de sauvegarde incertaine. Relisez le serveur avant toute nouvelle saisie ; aucun second lot n’est envoyé automatiquement.');setPhase(known?'idle':'uncertain');return;}
   setPhase('committed');setMessage('Lot enregistré ; relecture serveur en cours.');
   const refreshed=await query.refetch();if(refreshed.error)throw Error('RH_SKILL_COMMITTED_REFRESH_FAILED');
   setEdits({});setPhase('idle');setMessage(`${commands.length} compétence(s) enregistrée(s). Les niveaux validés restent distincts des déclarations.`);
   try{await onSaved();}catch{setMessage(`${commands.length} compétence(s) enregistrée(s) et relue(s). La synthèse de la page doit être actualisée.`);}
  }catch{setPhase('uncertain');setMessage('Sauvegarde ou relecture non confirmée. Relisez les évaluations serveur ; ne soumettez pas de nouveau lot sans vérifier les données.');}
  finally{pending.current=false;}
 }
 async function discard(){if(await canDiscard()){const result=await query.refetch();if(!result.error){setEdits({});setPhase('idle');setMessage('Évaluations serveur relues. Les modifications locales ont été abandonnées.');}}}
 const exportRows=resourceSkillHierarchy(selected,new Set(selected.map(s=>s.family||'Non classé')),new Set(selected.map(s=>JSON.stringify([s.family||'Non classé',s.category||'Non classé']))),skillRanks).flatMap(row=>row.skill?[row.skill]:[]).map(s=>{const row=rowFor(s.id),validation=resourceSkillValidation(row??{}),required=requirements.get(s.id),current=validation.validated?resourceSkillLevel(row?.current_level):null;return {id:s.id,code:s.code??'',name:s.name,chapter:s.family??'',subchapter:s.category??'',expected:expectation(s),initial:textLevel(row?.initial_level),self:textLevel(resourceSkillSelfLevel(row)),validated:current===null?'Non prouvé':textLevel(current),target:textLevel(row?.target_level),required:required===undefined?noRequirement:textLevel(required),gap:required==null||current===null||!resourceSkillValidation(row??{},resourceSkillRequirementDate(needs,scope.skill_project,undefined,s.id,links)).validated?null:Math.max(required-current,0),validity:row?.valid_until??'Échéance non renseignée',status:validation.label};});
 function expectation(skill:ResourceSkillCatalogRecord){
  const row=rowFor(skill.id),target=Object.hasOwn(edits[skill.id]??{},'target')?edits[skill.id].target:row?.target_level,required=requirements.get(skill.id),self=edits[skill.id]?.self??resourceSkillSelfLevel(row);
  const level=required??target??self,origin=required!=null?'exigence projet':target!=null?'cible':'déclaration';
  return level==null?'Niveau de référence non renseigné':`N${level} · ${origin} : ${skill.level_expectations?.[String(level)]||'attendu non renseigné'}`;
 }
 function gapLabel(id:string){const row=rowFor(id),current=row?.current_level,required=requirements.get(id);return resourceSkillValidation(row??{},resourceSkillRequirementDate(needs,scope.skill_project,undefined,id,links)).validated&&current!=null&&required!=null?Math.max(required-current,0):requirements.has(id)?'Non prouvé':noRequirement;}
 const exportColumns=[['code','Code'],['name','Compétence'],['chapter','Chapitre'],['subchapter','Sous-chapitre'],['expected','Attendu de référence'],['initial','Initial'],['self','Déclaration'],['validated','Validé'],['target','Cible'],['required','Exigence projet'],['gap','Écart'],['validity','Validité'],['status','Statut']].map(([key,label])=>({key,label,value:(r:typeof exportRows[number])=>r[key as keyof typeof r]}));
 const columns:GoldenColumn<SkillTreeRow>[]=[
  {key:'name',label:'Compétence',sortable:false,sticky:true,headerClassName:'w-32! min-w-32! max-w-32! sm:w-64! sm:min-w-64! sm:max-w-72!',cellClassName:'w-32! min-w-32! max-w-32! sm:w-64! sm:min-w-64! sm:max-w-72!',value:r=>r.label,render:r=>r.kind==='skill'?<span className="block whitespace-normal break-words pl-5">{r.label}</span>:<P6Button className="max-w-full text-left" aria-expanded={r.kind==='chapter'?openChapters.has(r.chapter):openSubchapters.has(JSON.stringify([r.chapter,r.subchapter]))} onClick={()=>toggle(r.kind==='chapter'?'skill_open_chapters':'skill_open_subchapters',r.kind==='chapter'?r.chapter:JSON.stringify([r.chapter,r.subchapter]))}>{(r.kind==='chapter'?openChapters.has(r.chapter):openSubchapters.has(JSON.stringify([r.chapter,r.subchapter])))?<ChevronDown size={14}/>:<ChevronRight size={14}/>}<span className="whitespace-normal">{r.label} · {r.count}</span></P6Button>},
  {key:'expected',label:'Attendu générique',sortable:false,cellClassName:'min-w-48 max-w-64',value:r=>r.skill?expectation(r.skill):null,render:r=>r.skill?<span className="block max-w-64 whitespace-normal line-clamp-3" title={expectation(r.skill)}>{expectation(r.skill)}</span>:null},
  {key:'initial',label:'Initial',sortable:false,value:r=>r.skill?textLevel(rowFor(r.id)?.initial_level):null,render:r=>levelInput(r,'initial')},
  {key:'self',label:'Déclaration',sortable:false,value:r=>r.skill?textLevel(resourceSkillSelfLevel(rowFor(r.id))):null,render:r=>levelInput(r,'self')},
  {key:'validated',label:'Validé / actuel',sortable:false,value:r=>r.skill&&resourceSkillValidation(rowFor(r.id)??{}).validated?textLevel(rowFor(r.id)?.current_level):null,render:r=>r.skill?<span>{rowFor(r.id)===null?'Conflit':resourceSkillValidation(rowFor(r.id)??{}).validated?textLevel(rowFor(r.id)?.current_level):'Non prouvé'}</span>:null},
  {key:'target',label:'Cible',sortable:false,value:r=>r.skill?textLevel(rowFor(r.id)?.target_level):null,render:r=>levelInput(r,'target')},
  {key:'required',label:'Exigence projet',sortable:false,value:r=>r.skill?requirements.has(r.id)?textLevel(requirements.get(r.id)):noRequirement:null},
  {key:'gap',label:'Écart',sortable:false,value:r=>r.skill?gapLabel(r.id):null,render:r=>r.skill?<span className="block whitespace-normal">{gapLabel(r.id)}</span>:null},
  {key:'validity',label:'Validité',sortable:false,value:r=>r.skill?rowFor(r.id)?.valid_until??'Non renseignée':null,render:r=>r.skill?<span className="block whitespace-normal">{rowFor(r.id)?.valid_until??'Non renseignée'}</span>:null},
  {key:'status',label:'Évaluation',sortable:false,value:r=>r.skill?resourceSkillValidation(rowFor(r.id)??{}).label:null,render:r=>{if(!r.skill)return null;const status=resourceSkillValidation(rowFor(r.id)??{});return <P6SemanticBadge label={rowFor(r.id)?status.label:'Non évaluée'} tone={status.tone}/>;}},
 ];
 return <>{confirmation}
 {resourceReturnHref?<Link href={resourceReturnHref} prefetch={false} className={goldenSecondaryButtonClassName} onNavigate={event=>{if(dirty||busy){event.preventDefault();void canDiscard().then(allowed=>{if(allowed)router.push(resourceReturnHref);});}}}><ArrowLeft size={16} aria-hidden/>{resourceCopy.back}</Link>:resourceOriginRequested&&<p role="status" className="text-sm">{resourceCopy.unavailable}</p>}
 <P6FullscreenSurface surfaceRef={target} data-p6-table data-density="compact" className={'p6-data-table min-w-0 p-4 '+goldenPanelClassName}>
  <P6TableToolbar title="Bilan compétences · saisie groupée" summary={dataReady?`${progress}/${selected.length} compétences évaluées sur le périmètre sélectionné · ${Object.keys(edits).length} modification(s) locale(s)`:'Sélectionnez une ressource ; les niveaux absents restent non renseignés.'} actions={<ProjectVisualActions targetRef={target} label="Bilan compétences" fileName="rh-bilan-competences" canCopy={cap.canExport&&dataReady&&!dirty&&phase==='idle'} copyData={cap.canExport&&dataReady&&!dirty&&phase==='idle'?p6CopyDataText(exportRows,exportColumns):undefined} betweenActions={cap.canExport?<DataExportMenu data={exportRows} columns={exportColumns} fileName="rh-bilan-competences" disabled={!dataReady||dirty||phase!=='idle'} disabledReason={dirty||phase!=='idle'?'Enregistrez ou abandonnez les modifications avant d’exporter les données serveur.':undefined}/>:undefined}/>}/>
  <div data-p6-surface-legend className="mb-3 space-y-3 text-xs">
   <label>Ressource<select aria-label="Ressource du bilan" className={goldenDatasetSelectClassName+' ml-2 max-w-72'} value={person?.id??''} disabled={busy} onChange={e=>void changePerson(e.target.value)}><option value="">Sélectionner une ressource</option>{people.map(p=><option key={p.id} value={p.id}>{p.full_name??p.id} · {p.employee_number}</option>)}</select></label>
   <GoldenFilterPanel title="Périmètre du bilan" summary={`${selected.length} compétences · ${scope.skill_scope==='catalog'?'Catalogue complet':'Évaluées et exigences'} · ${skillSortLabels[scope.skill_sort]??'Libellé'} ${scope.skill_direction==='desc'?'↓':'↑'}`} embedded>
   <div className="flex flex-wrap items-end gap-3">

    <label>Périmètre<select className={goldenDatasetSelectClassName+' ml-2'} value={scope.skill_scope} onChange={e=>setScope({skill_scope:e.target.value,skill_page:'0'})}><option value="applicable">Déjà évaluées et exigences projet</option><option value="catalog">Catalogue complet</option></select></label>
    <label>Chapitre<select className={goldenDatasetSelectClassName+' ml-2'} value={scope.skill_chapter} onChange={e=>setScope({skill_chapter:e.target.value,skill_page:'0'})}><option value="all">Tous les chapitres du périmètre</option>{[...new Set(catalog.map(s=>s.family??'Non classé'))].sort().map(c=><option key={c} value={c}>{c}</option>)}</select></label>
    <label>Projet<select className={goldenDatasetSelectClassName+' ml-2 max-w-64'} value={projectScope} disabled={!requirementsAvailable} onChange={e=>setScope({skill_project:e.target.value,skill_page:'0'})}><option value="all">Tous les besoins ouverts</option>{[...new Set(needs.map(n=>n.project_id))].map(id=><option key={id} value={id}>{needs.filter(n=>n.project_id===id).map(n=>n.title).join(' · ')}</option>)}</select></label>
    <label>Rechercher<input className={goldenInputClassName+' ml-2'} value={scope.skill_search} onChange={e=>setScope({skill_search:e.target.value,skill_page:'0'})}/></label>
   </div>
   <div className="flex flex-wrap items-end gap-3">
    <label>Trier les compétences<select aria-label="Trier les compétences" className={goldenDatasetSelectClassName+' ml-2'} value={scope.skill_sort} disabled={busy} onChange={e=>setScope({skill_sort:e.target.value,skill_page:'0'})}><option value="name">Libellé</option><option value="initial">Niveau initial</option><option value="self">Déclaration</option><option value="current">Niveau validé</option><option value="target">Niveau cible</option><option value="gap">Écart prouvé</option><option value="validity">Fin de validité</option></select></label>
    <label>Ordre<select aria-label="Ordre des compétences" className={goldenDatasetSelectClassName+' ml-2'} value={scope.skill_direction} disabled={busy} onChange={e=>setScope({skill_direction:e.target.value,skill_page:'0'})}><option value="asc">Croissant</option><option value="desc">Décroissant</option></select></label>
   </div>
   <p>Le périmètre n’impose pas les 829 compétences. Les exigences proviennent des besoins Projet canoniques ; aucune correspondance métier/compétence n’est inventée. Une déclaration nouvelle ne remplace jamais une validation indépendante. Le tri reste dans chaque sous-chapitre ; les valeurs inconnues restent en dernier.</p>
   </GoldenFilterPanel>
   <div className="flex flex-wrap items-center gap-2"><P6Button onClick={()=>setScope({skill_open_chapters:'*',skill_open_subchapters:'*',skill_page:'0'})}>Tout déplier</P6Button><P6Button onClick={()=>setScope({skill_open_chapters:'[]',skill_open_subchapters:'[]',skill_page:'0'})}>Tout replier</P6Button><span>Tab pour naviguer · Entrée pour la cellule suivante · N0 explicite ≠ inconnu.</span></div>

   {person&&cap.canWrite&&!ownAssessment&&<p role="status">{english?'Only the person concerned can write their self-assessment and attach its evidence.':'Seule la ressource concernée peut saisir sa déclaration et joindre sa preuve.'}</p>}
   {message&&<p role="status" className="font-medium">{message}</p>}
  </div>
  {!person?<P6EmptyState title="Sélectionnez une ressource" description="Consultez son bilan puis saisissez plusieurs niveaux avant une sauvegarde unique."/>:query.error?<P6EmptyState title="Évaluations indisponibles" description={query.error.message} action={<P6Button onClick={()=>void query.refetch()}>Réessayer</P6Button>}/>:query.isLoading?<p role="status">Chargement des évaluations…</p>:<GoldenTable label="Matrice hiérarchique des compétences" rows={tree.slice(page*60,(page+1)*60)} columns={columns} minWidthClassName="min-w-[1360px]" stickyActions actions={r=>r.skill?<P6ActionMenu label={r.label} onView={()=>onSkill(r.id)} onEdit={!disabled&&ownAssessment?()=>setEvidenceSkill(r.skill!):undefined} extraItems={rowFor(r.id)?[{label:historyCopy.title,icon:History,onSelect:()=>setScope({skill_history:rowFor(r.id)?.id??''})},...(!dirty&&phase==='idle'&&(cap.canWrite||cap.skillsApprovalOnly)&&!ownAssessment&&(cap.canValidate||cap.canApprove)?[{label:'Validation indépendante',icon:CheckCircle2,onSelect:()=>setDecision(rowFor(r.id)!)}]:[])]:[]}/>:null} emptyMessage="Aucune compétence dans ce périmètre. Sélectionnez un chapitre ou le catalogue complet."/>}
  <P6Pagination count={tree.length} pages={pages} page={page} onPage={p=>setScope({skill_page:String(p)})}/>
  <div data-p6-surface-legend className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 text-xs dark:border-slate-700"><span>{dirty?'Les changements locaux ne sont pas encore enregistrés.':'Données serveur ; aucun niveau absent n’est créé à zéro.'}</span><div className="flex gap-2"><P6Button disabled={busy||!dirty} onClick={()=>void discard()}>Abandonner et relire</P6Button><P6Button variant="primary" loading={busy} disabled={disabled||!dirty||hasCellIssues} title={hasCellIssues?'Corrigez les cellules signalées avant d’enregistrer le lot.':undefined} onClick={()=>void save()}>Enregistrer les modifications ({Object.keys(edits).length})</P6Button></div></div>
 </P6FullscreenSurface>
 {evidenceSkill&&ownAssessment&&<SkillDeclarationEvidence skill={evidenceSkill} initial={edits[evidenceSkill.id]?.evidence??rowFor(evidenceSkill.id)?.self_assessment_evidence??''} onClose={()=>setEvidenceSkill(null)} onApply={value=>{edit(evidenceSkill.id,{evidence:value});setEvidenceSkill(null);}}/>}
 {decision&&<ResourceSkillDecision organizationId={organizationId} row={{...decision,current_level:decision.current_level??null,skill_name:catalog.find(s=>s.id===decision.canonical_skill_id)?.name}} onClose={()=>setDecision(null)} onSaved={async()=>{const result=await query.refetch();if(result.error)throw Error('RH_SKILL_REFRESH_FAILED');await onSaved();}}/>}
 {historySelection.length>0&&<P6Drawer title={historyCopy.title} subtitle={historyRow?catalog.find(s=>s.id===historyRow.canonical_skill_id)?.name??historyCopy.source:undefined} onClose={closeHistory} size="large" expandable footer={<P6Button onClick={closeHistory}>{historyCopy.back}</P6Button>}>
  {historyPending?<p role="status">{historyCopy.pending}</p>:historyRow?<div className="space-y-4">
   <P6PropertyGrid columns={2} items={resourceSkillAssessmentHistoryItems(historyRow,historyLocale)}/>
   <ResourceAuditPanel organizationId={organizationId} employeeId={historyRow.employee_id} entityId={historyRow.id} entityTypes={['skill_assessment']}/>
  </div>:<P6EmptyState title={historyCopy.unavailable} description={historyCopy.detail}/>}
 </P6Drawer>}
 </>;
}
function SkillDeclarationEvidence({skill,initial,onClose,onApply}:{skill:ResourceSkillCatalogRecord;initial:string;onClose:()=>void;onApply:(value:string)=>void}){
 const [value,setValue]=useState(initial);
 return <ResourceFormShell title="Détail de la déclaration" description={skill.name+' · preuve facultative, sans modifier la preuve validée.'} onClose={onClose} onSubmit={event=>{event.preventDefault();onApply(value);}} dirty={value!==initial} busy={false} valid submitLabel="Appliquer au lot"><label className="block text-sm">Preuve ou commentaire<textarea className={goldenInputClassName+' mt-2 min-h-32 w-full'} value={value} maxLength={4000} onChange={e=>setValue(e.target.value)}/></label></ResourceFormShell>;
}
