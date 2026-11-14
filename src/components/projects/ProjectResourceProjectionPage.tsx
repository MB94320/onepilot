"use client";
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {projectResourceProjectionReturnHref} from '@/lib/projects/projectDetailNavigation';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {useQuery} from '@tanstack/react-query';
import PageHeader from '@/components/ui/PageHeader';
import {P6Button,P6Drawer,P6EmptyState,P6Loading} from '@/components/p6/P6Primitives';
import {P6WorkflowSelector} from '@/components/p6/P6LocalSectionSelect';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {ProjectResourceWorkloadChart} from './ProjectResourceWorkloadChart';
import {ResourceSkillMatrix} from '@/components/hr/ResourceSkillMatrix';
import {ResourceCapabilitiesProvider} from '@/components/hr/ResourceCapabilities';
import type {ProjectWorkloadChartProjection} from '@/lib/projects/projectWorkloadChartProjection';
import type {readProjectResourceSkills} from '@/lib/server/projects/resourceSkillsProjection';
type Result={project:{id:string;code:string};workload:{workloadChart:ProjectWorkloadChartProjection;canExportWorkload:boolean}|null;workloadWarning:string|null;skills:Awaited<ReturnType<typeof readProjectResourceSkills>>|null;skillsWarning:string|null};
/** Shared Project shell, existing RH/Project chart and matrix. This view only
 * reads canonical sources; it adds no editor or parallel business engine. */
export function ProjectResourceProjectionPage({organizationId,projectId}:{organizationId:string;projectId:string}){
 const [context,setContext]=useWorkspaceQuery({resource_projection:'capacity',resource_skill:''});
 const returnHref=projectResourceProjectionReturnHref(organizationId,projectId,useSearchParams());
 const english=useP6SelectorLanguage()==='EN';
 const query=useQuery<Result>({retry:false,queryKey:['project-resource-projection',organizationId,projectId],queryFn:async()=>{const r=await fetch('/api/organizations/'+encodeURIComponent(organizationId)+'/projects/'+encodeURIComponent(projectId)+'/staffing',{cache:'no-store'});if(!r.ok)throw Error(r.status===403?'Vous ne disposez pas de la lecture de ce projet.':'Les sources Ressources du projet ne sont pas accessibles.');return r.json();}});
 const view=context.resource_projection==='skills'?'skills':'capacity',data=query.data;
 const skill=data?.skills?.catalog.find(row=>row.id===context.resource_skill)??null;
 return <div className="min-w-0 space-y-5"><PageHeader actions={returnHref&&<Link className={goldenSecondaryButtonClassName} href={returnHref} prefetch={false}>{english?'Return to project':'Revenir au projet'}</Link>} title="Ressources du projet" subtitle={data?.project.code?'Projection canonique RH · '+data.project.code:'Capacité, charges et exigences de compétences du projet.'}/><P6WorkflowSelector label="Projection Ressources du projet" presentation="segmented" value={view} onChange={resource_projection=>setContext({resource_projection,...(resource_projection==='capacity'?{resource_skill:''}:{})})} items={[{key:'capacity',label:'Capacité et charges'},{key:'skills',label:'Compétences requises'}]}/>
 {query.isLoading?<P6Loading/>:query.error?<P6EmptyState title="Projection indisponible" description={query.error.message} action={<P6Button onClick={()=>void query.refetch()}>Réessayer</P6Button>}/>:data&&<>
 {view==='capacity'?<><ProjectResourceWorkloadChart projection={data.workload?.workloadChart} canExport={data.workload?.canExportWorkload===true}/>{data.workloadWarning&&<p role="status" className="text-xs text-amber-800 dark:text-amber-200">Les sources de capacité ou de charge ne sont pas entièrement accessibles. Aucune mesure de substitution n’est affichée.</p>}</>:data.skills?<ResourceCapabilitiesProvider value={{canRead:true,canWrite:false,canExport:data.workload?.canExportWorkload===true}}><ResourceSkillMatrix catalog={data.skills.catalog} assessments={data.skills.assessments} people={data.skills.people} needs={data.skills.needs} links={data.skills.links} onSkill={resource_skill=>setContext({resource_projection:'skills',resource_skill})}/></ResourceCapabilitiesProvider>:<P6EmptyState title="Compétences non disponibles" description="Les exigences ou évaluations canoniques ne sont pas accessibles ; aucune couverture n’est inventée."/>}
 </>}{skill&&<P6Drawer title="Compétence canonique" onClose={()=>setContext({resource_skill:''})}><p>{skill.name}</p><p className="mt-2 text-sm">Les évaluations et leur validation sont gérées dans le domaine Ressources.</p></P6Drawer>}</div>;
}
