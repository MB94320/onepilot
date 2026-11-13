'use client';
import {useMemo} from 'react';
import {useQuery} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {P6ActionMenu,P6Button,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {resourceSkillAssessmentIndex,resourceSkillColumns} from '@/lib/hr/resourceSkills';
import {resourceSkillMatrixCell,resourceSkillRequirementLevels,resourceSkillRequirementDate,type ResourceSkillMatrixAssessment,type ResourceSkillMatrixDimension,type ResourceSkillNeed,type ResourceSkillNeedLink} from '@/lib/hr/resourceSkillMatrixPresentation';
import {ResourceDataTable} from './ResourceDataTable';
import {useResourceCapabilities} from './ResourceCapabilities';
type Skill={id:string;name:string;family?:string|null;category?:string|null};
type Person={id:string;full_name?:string|null;employee_number?:string|null;job_id?:string|null;job_name?:string|null};
export function ResourceSkillMatrix({organizationId,catalog,assessments,people,needs,links,requirementsAvailable=true,onSkill}:{organizationId?:string;requirementsAvailable?:boolean;catalog:Skill[];assessments:ResourceSkillMatrixAssessment[];people:Person[];needs:ResourceSkillNeed[];links:ResourceSkillNeedLink[];onSkill:(id:string)=>void}){
 const cap=useResourceCapabilities();
 const [scope,setScope]=useWorkspaceQuery({matrix_page:'0',matrix_columns:'4',matrix_dimension:'current',matrix_job:'all',matrix_project:'all',matrix_gaps:'all'});
 const dimensions=requirementsAvailable?['initial','current','target','required','gap']:['initial','current','target'];
 const dimension=(dimensions.includes(scope.matrix_dimension)?scope.matrix_dimension:'current') as ResourceSkillMatrixDimension;
 const projectScope=requirementsAvailable?scope.matrix_project:'all';
 const gapScope=requirementsAvailable?scope.matrix_gaps:'all';
 const jobs=[...new Map(people.filter(p=>p.job_id).map(p=>[p.job_id!,{id:p.job_id!,name:p.job_name??'Métier · '+p.job_id}])).values()];
 const employees=resourceSkillColumns(people.filter(p=>scope.matrix_job==='all'||p.job_id===scope.matrix_job).map(p=>({...p,employee_id:p.id})));
 const pageSize=scope.matrix_columns==='8'?8:4,pages=Math.max(1,Math.ceil(employees.length/pageSize)),page=Math.max(0,Math.min(pages-1,Number.parseInt(scope.matrix_page,10)||0));
 const visible=employees.slice(page*pageSize,(page+1)*pageSize);
 const ids=visible.map(person=>person.id);
 const observations=useQuery({queryKey:['rh-skill-matrix-observations',organizationId,ids],enabled:!!organizationId,queryFn:async()=>{
  const batches=await Promise.all(ids.map(async id=>{
   const result=await createClient().from('hr_employee_skills').select('*',{count:'exact'}).eq('organization_id',organizationId!).eq('employee_id',id).limit(1000);
   if(result.error||(result.count??0)>1000)throw Error('Les évaluations du périmètre ne sont pas entièrement accessibles. Aucune matrice partielle n’est présentée.');
   return result.data as ResourceSkillMatrixAssessment[];
  }));return batches.flat();
 }});
 const index=useMemo(()=>resourceSkillAssessmentIndex(organizationId?(observations.data??[]):assessments),[organizationId,observations.data,assessments]);
 const requirements=useMemo(()=>resourceSkillRequirementLevels(needs,links,projectScope),[needs,links,projectScope]);
 const result=(skill:Skill,personId:string,view=dimension)=>{const key=JSON.stringify([personId,skill.id]);return resourceSkillMatrixCell(index.get(key),view,requirements.get(skill.id),index.has(key)&&index.get(key)===null,view==='gap'?resourceSkillRequirementDate(needs,projectScope,undefined,skill.id,links):undefined);};
 const rows=catalog.filter(skill=>(projectScope==='all'||requirements.has(skill.id))&&(gapScope==='all'||visible.some(person=>{const gap=result(skill,person.id,'gap').gap;return gapScope==='unknown'?requirements.has(skill.id)&&gap===null:gap!==null&&gap>0;})));
 const projects=[...new Set(needs.map(n=>n.project_id))];
 const controls=<div className="space-y-3">
  <div className="flex flex-wrap items-end gap-3 text-xs">
   <label>Mesure<select className={goldenDatasetSelectClassName+' ml-2'} value={dimension} onChange={e=>setScope({matrix_dimension:e.target.value})}><option value="initial">Niveau initial</option><option value="current">Niveau actuel et validation</option><option value="target">Niveau cible</option><option value="required" disabled={!requirementsAvailable}>Exigence Staffing</option><option value="gap" disabled={!requirementsAvailable}>Écart à l’exigence</option></select></label>
   <label>Métier<select className={goldenDatasetSelectClassName+' ml-2'} value={scope.matrix_job} onChange={e=>setScope({matrix_job:e.target.value,matrix_page:'0'})}><option value="all">Tous les métiers</option>{jobs.map(job=><option key={job.id} value={job.id}>{job.name}</option>)}</select></label>
   <label>Projet des besoins<select className={goldenDatasetSelectClassName+' ml-2 max-w-64'} value={projectScope} disabled={!requirementsAvailable} onChange={e=>setScope({matrix_project:e.target.value,matrix_page:'0'})}><option value="all">Tous les besoins ouverts</option>{projects.map(id=><option key={id} value={id}>{needs.filter(n=>n.project_id===id).map(n=>n.title).join(' · ')}</option>)}</select></label>
   <label>Couverture des ressources affichées<select className={goldenDatasetSelectClassName+' ml-2'} value={gapScope} disabled={!requirementsAvailable} onChange={e=>setScope({matrix_gaps:e.target.value})}><option value="all">Toutes les mesures</option><option value="gap">Écarts prouvés</option><option value="unknown">Couverture non prouvée</option></select></label>
  </div>
  <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><p>{employees.length} ressources · page {page+1}/{pages} · {rows.length} compétences</p><div className="flex flex-wrap items-center gap-2"><label>Colonnes ressources<select className={goldenDatasetSelectClassName+' ml-2'} value={String(pageSize)} onChange={e=>setScope({matrix_columns:e.target.value,matrix_page:'0'})}><option value="4">4 ressources</option><option value="8">8 ressources</option></select></label><P6Button disabled={page===0} onClick={()=>setScope({matrix_page:String(page-1)})}>Précédent</P6Button><P6Button disabled={page>=pages-1} onClick={()=>setScope({matrix_page:String(page+1)})}>Suivant</P6Button></div></div>
 </div>;
 return <ResourceDataTable<Skill> label="Matrice des compétences" rows={rows} loading={!!organizationId&&observations.isLoading} error={observations.error?.message} onRetry={()=>void observations.refetch()} contextKey={'rh-skill-matrix-'+dimension} minWidthClassName="min-w-[760px]" stickyActions canCopy={cap.canExport&&!observations.error} canExport={cap.canExport&&!observations.error}
   legend={<div className="space-y-3">{controls}<p>Initial, actuel, cible et exigence sont distincts. Une déclaration ou une évaluation expirée ne prouve pas la couverture. N0 explicite ≠ non renseigné. Exigence = niveau maximal des besoins Staffing ouverts sélectionnés ; aucune compétence n’est reliée par son nom.</p></div>}
   columns={[{key:'name',label:'Compétence',value:s=>s.name,filter:{kind:'text'},headerClassName:'w-52 min-w-52 max-w-52',cellClassName:'w-52 min-w-52 max-w-52'},...visible.map(person=>({key:'person-'+person.id,label:person.label,value:(skill:Skill)=>result(skill,person.id).label,headerClassName:'w-36 min-w-36 max-w-36 [&_button]:whitespace-normal [&_button]:break-words',cellClassName:'w-36 min-w-36 max-w-36',render:(skill:Skill)=>{const value=result(skill,person.id);return <P6SemanticBadge label={value.label} tone={value.tone}/>;}}))]}
   actions={skill=><P6ActionMenu label={skill.name} onView={()=>onSkill(skill.id)}/>}/>;
}
