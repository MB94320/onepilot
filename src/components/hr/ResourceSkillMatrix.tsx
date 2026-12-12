'use client';
import {useMemo,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useAuth} from '@/lib/AuthContext';
import {createClient} from '@/lib/supabase/client';
import {P6ActionMenu,P6Button,P6CoverageNotice,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatP6Number} from '@/lib/p6-ui/formatters';
import {resourceSkillAssessmentIndex,resourceSkillColumns} from '@/lib/hr/resourceSkills';
import {resourceSkillMatrixCell,resourceSkillMatrixScope,resourceSkillRequirementLevels,resourceSkillRequirementDate,resourceSkillMatrixVersatility,resourceSkillMatrixTeamCoverage,type ResourceSkillMatrixAssessment,type ResourceSkillMatrixDimension,type ResourceSkillNeed,type ResourceSkillNeedLink} from '@/lib/hr/resourceSkillMatrixPresentation';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {ResourceDataTable} from './ResourceDataTable';
import {useResourceCapabilities} from './ResourceCapabilities';
import {resourceSkillMatrixCopy} from './resourceSkillMatrixCopy';
import {hrSkillCriticalityLabel} from './HrSkillsCopy';
type Skill={id:string;name:string;family?:string|null;category?:string|null;criticality?:string|null};
type Person={id:string;full_name?:string|null;employee_number?:string|null;job_id?:string|null;job_name?:string|null};
export function ResourceSkillMatrix({organizationId,catalog,assessments,people,needs,links,fixedProject,requirementsAvailable=true,initialDimension='current',initialVersatility=false,onSkill,onResource}:{organizationId?:string;initialDimension?:ResourceSkillMatrixDimension;initialVersatility?:boolean;requirementsAvailable?:boolean;fixedProject?:Readonly<{id:string;label:string}>;catalog:Skill[];assessments:ResourceSkillMatrixAssessment[];people:Person[];needs:ResourceSkillNeed[];links:ResourceSkillNeedLink[];onSkill:(id:string)=>void;onResource?:(id:string)=>void}){
 const cap=useResourceCapabilities();
 const actorId=useAuth().rawUser?.id;
 const [showVersatility,setShowVersatility]=useState(initialVersatility);
 const language=useP6SelectorLanguage();
 const locale=language==='EN'?'en':'fr';
 const copy=resourceSkillMatrixCopy(locale);
 const number=(value:number)=>formatP6Number(value,{locale});
 const [scope,setScope]=useWorkspaceQuery({matrix_page:'0',matrix_columns:'4',matrix_dimension:initialDimension,matrix_job:'all',matrix_project:'all',matrix_gaps:'all'});
 const dimension=(Object.hasOwn(copy.dimensions,scope.matrix_dimension)?scope.matrix_dimension:'current') as ResourceSkillMatrixDimension;
 const projectScope=fixedProject?.id??scope.matrix_project,gapScope=scope.matrix_gaps;
 const {openNeeds,projects,state}=resourceSkillMatrixScope(scope,needs,requirementsAvailable,fixedProject?.id);
 const jobs=[...new Map(people.filter(p=>p.job_id).map(p=>[p.job_id!,{id:p.job_id!,name:p.job_name??copy.missingJob}])).values()];
 const employees=resourceSkillColumns(people.filter(p=>scope.matrix_job==='all'||p.job_id===scope.matrix_job).map(p=>({...p,employee_id:p.id})));
 const pageSize=scope.matrix_columns==='8'?8:4,pages=Math.max(1,Math.ceil(employees.length/pageSize)),page=Math.max(0,Math.min(pages-1,Number.parseInt(scope.matrix_page,10)||0));
 const visible=employees.slice(page*pageSize,(page+1)*pageSize);
 const ids=visible.map(person=>person.id);
 const observations=useQuery({queryKey:['rh-skill-matrix-observations',organizationId,actorId,ids],enabled:!!organizationId&&!!actorId&&cap.canRead&&ids.length>0&&state==='ready',staleTime:0,gcTime:0,queryFn:({signal})=>{
  if(!organizationId||!ids.length)return [];
  const db=createClient();
  return resourcePagedCollection<ResourceSkillMatrixAssessment>((from,to)=>db.from('hr_employee_skills')
   .select('*',{count:'exact'}).eq('organization_id',organizationId).in('employee_id',ids)
   .order('id').range(from,to).abortSignal(signal),row=>row.id??'',1000,ids.length*1000);
 }});
 const index=useMemo(()=>resourceSkillAssessmentIndex(organizationId?(observations.data??[]):assessments),[organizationId,observations.data,assessments]);
 const requirements=resourceSkillRequirementLevels(openNeeds,links,projectScope);
 const result=(skill:Skill,personId:string,view=dimension)=>{const key=JSON.stringify([personId,skill.id]);return resourceSkillMatrixCell(index.get(key),view,requirements.get(skill.id),index.has(key)&&index.get(key)===null,view==='gap'?resourceSkillRequirementDate(needs,projectScope,undefined,skill.id,links):undefined,locale,Boolean(organizationId||fixedProject));};
 const rows=catalog.filter(skill=>(projectScope==='all'||requirements.has(skill.id))&&(gapScope==='all'||visible.some(person=>{const gap=result(skill,person.id,'gap').gap;return gapScope==='unknown'?requirements.has(skill.id)&&gap===null:gap!==null&&gap>0;})));
 const horizon=new Map(showVersatility?rows.filter(skill=>requirements.has(skill.id)).map(skill=>[skill.id,resourceSkillRequirementDate(openNeeds,projectScope,undefined,skill.id,links)]):[]);
 const versatility=showVersatility?visible.map(person=>({person,coverage:resourceSkillMatrixVersatility(rows,person.id,index,horizon)})):[];
 const collective=showVersatility?rows.map(skill=>({...skill,coverage:resourceSkillMatrixTeamCoverage(skill.id,ids,index,requirements.get(skill.id),horizon.get(skill.id))})):[];
 const teamState=(row:typeof collective[number])=>row.coverage.qualified===null?'unknown':
  row.coverage.qualified===0?'unproven':row.coverage.qualified===1?'single':'relay';
 const resetComparison=()=>setScope({matrix_dimension:'current',matrix_project:'all',matrix_gaps:'all',matrix_page:'0'});
 const controls=<div className="space-y-3">
  <div className="flex flex-wrap items-end gap-3 text-xs">
   <label>{copy.measure}<select className={goldenDatasetSelectClassName+' ml-2'} value={dimension} onChange={e=>setScope({matrix_dimension:e.target.value})}>{Object.entries(copy.dimensions).map(([value,label])=><option key={value} value={value} disabled={!requirementsAvailable&&['required','gap'].includes(value)}>{label}</option>)}</select></label>
   <label>{copy.job}<select className={goldenDatasetSelectClassName+' ml-2'} value={scope.matrix_job} onChange={e=>setScope({matrix_job:e.target.value,matrix_page:'0'})}><option value="all">{copy.allJobs}</option>{jobs.map(job=><option key={job.id} value={job.id}>{job.name}</option>)}</select></label>
   {fixedProject?<p>{copy.project} · <strong>{fixedProject.label}</strong></p>:<label>{copy.project}<select className={goldenDatasetSelectClassName+' ml-2 max-w-64'} value={projectScope} disabled={!requirementsAvailable} onChange={e=>setScope({matrix_project:e.target.value,matrix_page:'0'})}><option value="all">{copy.allProjects}</option>{projectScope!=='all'&&!projects.includes(projectScope)&&<option value={projectScope}>{copy.unavailableProjectOption}</option>}{projects.map(id=><option key={id} value={id}>{openNeeds.filter(n=>n.project_id===id).map(n=>n.title).join(' · ')}</option>)}</select></label>}
   <label>{copy.coverage}<select className={goldenDatasetSelectClassName+' ml-2'} value={gapScope} disabled={!requirementsAvailable} onChange={e=>setScope({matrix_gaps:e.target.value})}><option value="all">{copy.allMeasures}</option><option value="gap">{copy.gaps}</option><option value="unknown">{copy.unknown}</option></select></label>
  </div>
  {state==='ready'&&<div className="flex flex-wrap items-center justify-between gap-2 text-xs">{!observations.isLoading&&!observations.isError&&<p>{copy.summary(employees.length,number(page+1),number(pages),rows.length)}</p>}<div className="flex flex-wrap items-center gap-2"><label>{copy.columns}<select className={goldenDatasetSelectClassName+' ml-2'} value={String(pageSize)} onChange={e=>setScope({matrix_columns:e.target.value,matrix_page:'0'})}><option value="4">{copy.resources(number(4))}</option><option value="8">{copy.resources(number(8))}</option></select></label><P6Button disabled={page===0} onClick={()=>setScope({matrix_page:String(page-1)})}>{copy.previous}</P6Button><P6Button disabled={page>=pages-1} onClick={()=>setScope({matrix_page:String(page+1)})}>{copy.next}</P6Button></div></div>}
 </div>;
 if(state!=='ready')return <div className="space-y-3">{controls}
  {state==='project-unavailable'?<P6CoverageNotice title={copy.projectUnavailable} tone="warning" action={<P6Button onClick={()=>setScope({matrix_project:'all',matrix_page:'0'})}>{copy.resetProject}</P6Button>}>{copy.projectDetail}</P6CoverageNotice>
   :<P6CoverageNotice title={copy.requirementsUnavailable} tone="warning" action={<P6Button onClick={resetComparison}>{copy.resetComparison}</P6Button>}>{copy.requirementsDetail}</P6CoverageNotice>}
 </div>;
 return <div className="space-y-3">{controls}
  {cap.canWrite&&onResource&&visible.length>0&&<div className="flex flex-wrap gap-2">
   {visible.map(person=><P6Button key={person.id} variant="secondary" onClick={()=>onResource(person.id)}>{copy.editResource(person.label)}</P6Button>)}
  </div>}
  {visible.length>0&&rows.length>0&&(!organizationId||observations.isSuccess)&&!observations.isError&&
   <details className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700" open={showVersatility} onToggle={event=>setShowVersatility(event.currentTarget.open)}>
    <summary className="cursor-pointer font-medium">{copy.versatilityTitle}</summary>
    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{copy.versatilityHelp}</p>
    <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">
     {versatility.map(({person,coverage})=><li className="flex flex-wrap items-center justify-between gap-2 py-2" key={person.id}>
      <div><p className="font-medium">{person.label}</p><p className="text-xs">{copy.versatilityCoverage(number(coverage.proven),number(coverage.assessed),number(coverage.total),number(coverage.chapters))}</p></div>
      {cap.canRead&&onResource&&<P6Button variant="secondary" onClick={()=>onResource(person.id)}>{copy.openAssessment(person.label)}</P6Button>}
     </li>)}
    </ul>
    {showVersatility&&<ResourceDataTable label={copy.team.title} rows={collective} contextKey="rh-skill-team-coverage" legend={copy.team.help}
     columns={[
      {key:'skill',label:copy.skill,value:row=>row.name},
      {key:'criticality',label:copy.team.criticality,value:row=>hrSkillCriticalityLabel(row.criticality,language)},
      {key:'threshold',label:copy.team.threshold,value:row=>row.coverage.threshold===null?null:'N'+row.coverage.threshold},
      {key:'assessed',label:copy.team.assessed,value:row=>row.coverage.assessed,render:row=>number(row.coverage.assessed)+' / '+number(row.coverage.total),filter:{kind:'number'}},
      {key:'qualified',label:copy.team.qualified,value:row=>row.coverage.qualified,filter:{kind:'number'}},
      {key:'relays',label:copy.team.relays,value:row=>row.coverage.relays,filter:{kind:'number'}},
      {key:'state',label:copy.team.coverage,value:row=>copy.team[teamState(row)],render:row=>{
       const state=teamState(row);
       return <P6SemanticBadge label={copy.team[state]} tone={state==='relay'?'success':state==='single'||state==='unproven'?'warning':'neutral'}/>;
      }},
     ]} actions={row=><P6ActionMenu label={row.name} onView={()=>onSkill(row.id)}/>}/>}
   </details>}
  <ResourceDataTable<Skill> label={copy.title} rows={rows} loading={!!organizationId&&observations.isLoading} error={observations.error?copy.readError:undefined} onRetry={()=>void observations.refetch()} contextKey={'rh-skill-matrix-'+dimension} minWidthClassName="min-w-[760px]" stickyActions canCopy={cap.canExport&&!observations.error} canExport={cap.canExport&&!observations.error}
   legend={copy.legend}
   columns={[{key:'name',label:copy.skill,value:s=>s.name,filter:{kind:'text'},headerClassName:'w-52 min-w-52 max-w-52',cellClassName:'w-52 min-w-52 max-w-52'},...visible.map(person=>({key:'person-'+person.id,label:person.label,value:(skill:Skill)=>result(skill,person.id).label,headerClassName:'w-36 min-w-36 max-w-36 [&_button]:whitespace-normal [&_button]:break-words',cellClassName:'w-36 min-w-36 max-w-36',render:(skill:Skill)=>{const value=result(skill,person.id);return <P6SemanticBadge label={value.label} tone={value.tone}/>;}}))]}
   actions={skill=><P6ActionMenu label={skill.name} onView={()=>onSkill(skill.id)}/>}/></div>;
}
