"use client";
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {projectResourceProjectionReturnHref} from '@/lib/projects/projectDetailNavigation';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {useQuery} from '@tanstack/react-query';
import {BusinessWorkflowNav} from '@/components/layout/BusinessLocalNav';
import {P6Button,P6Drawer,P6EmptyState,P6HeaderHelp,P6Loading,P6PageHeader,P6PageShell} from '@/components/p6/P6Primitives';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {requestProjectResourceExportAuthority} from '@/lib/projects/projectResourceExport';
import {P6WorkflowSelector} from '@/components/p6/P6LocalSectionSelect';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {ProjectStaffingCapacityTotals} from './ProjectStaffingCapacityTotals';
import {staffingCapacityPeriod} from '@/lib/projects/staffingCapacityTotals';
import {ProjectResourceWorkloadChart} from './ProjectResourceWorkloadChart';
import {projectResourceSourceState} from '@/lib/projects/projectResourceSourceState';
import {ResourceSkillMatrix} from '@/components/hr/ResourceSkillMatrix';
import {ResourceCapabilitiesProvider} from '@/components/hr/ResourceCapabilities';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import type {readProjectResourceSkills} from '@/lib/server/projects/resourceSkillsProjection';
import {projectStaffingReadCopy,readProjectStaffingResponse} from '@/lib/projects/projectStaffingRead';
import {projectSkillStaffingNeeds} from '@/lib/hr/staffingSkillNavigation';
import {staffingRecordId} from '@/lib/hr/staffingRecordNavigation';
import {nexaFounderScope,nexaStaffingProject} from '@/lib/hr/nexaFounderRecords';

type Result=Awaited<ReturnType<typeof readProjectStaffingResponse>>&{skills?:Awaited<ReturnType<typeof readProjectResourceSkills>>|null;skillsWarning?:string|null};

/** Read the same governed Project/RH projection as the staffing register. */
export function ProjectResourceProjectionPage({organizationId,projectId}:{organizationId:string;projectId:string}){
 const [context,setContext]=useWorkspaceQuery({resource_projection:'capacity',resource_skill:''});
 const search=useSearchParams();
 const [,setCapacityPeriod]=useWorkspaceQuery({capacity_from:'',capacity_to:''});
 const {active,allowedModules,loading,switching,error:tenantError,isFounder,canOpenDemo}=useP6Tenant();
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const returnHref=projectResourceProjectionReturnHref(organizationId,projectId,search);
 const tenantReady=Boolean(!loading&&!switching&&!tenantError&&active&&(active.id===organizationId||active.slug===organizationId));
 const canReadProject=tenantReady&&allowedModules.includes('projects');
 const canReadResources=tenantReady&&allowedModules.includes('resources');
 const view=context.resource_projection==='skills'?'skills':'capacity';
 const from=search.get('capacity_from')??'',to=search.get('capacity_to')??'';
 const periodFromUrl=search.getAll('capacity_from').length===1&&search.getAll('capacity_to').length===1&&staffingCapacityPeriod(from,to);
 const scopedCapacity=canReadProject&&!canReadResources;
 const query=useQuery<Result>({
  retry:false,enabled:canReadProject&&!scopedCapacity,queryKey:['project-resource-projection',organizationId,projectId,active?.id],
  queryFn:async({signal})=>readProjectStaffingResponse(
   await fetch('/api/organizations/'+encodeURIComponent(organizationId)+'/projects/'+encodeURIComponent(projectId)+'/staffing',{signal,cache:'no-store'}),
   projectId,
  ),
 });
 const readCopy=projectStaffingReadCopy(query.error,english);
 const data=canReadProject&&!scopedCapacity&&query.isSuccess?query.data:undefined;
 const skills=canReadResources?data?.skills:null;
 const selected=search.getAll('resource_skill');
 const skillId=selected.length===1?staffingRecordId(context.resource_skill):null;
 const matchingSkills=view==='skills'&&skillId?skills?.catalog.filter(row=>row.id===skillId)??[]:[];
 const skill=matchingSkills.length===1?matchingSkills[0]:null;
 const staffingNeeds=skill&&data&&skills&&!query.isFetching
  ?projectSkillStaffingNeeds(organizationId,data.project.id,skill.id,skills.needs,skills.links,new URLSearchParams(search.toString())):null;
 const forecast=data?.assignments.filter(row=>['planned','confirmed','active'].includes(row.assignment_status)).slice().sort((a,b)=>a.start_date.localeCompare(b.start_date))[0];
 const defaultFrom=periodFromUrl?from:forecast?.start_date??'';
 const defaultTo=periodFromUrl?to:forecast?.end_date??'';
 const canExport=canReadResources&&data?.workload?.canExportWorkload===true;
 const workload=canReadResources?data?.workload?.workloadChart:undefined;
 const workloadWarning=canReadResources?data?.workloadWarning:'RESOURCE_READ_DENIED';
 return <P6ExportPolicyProvider value={{allowed:canExport,authorize:()=>requestProjectResourceExportAuthority(organizationId,projectId)}}>
 <P6PageShell composition={{
  header:<P6PageHeader
   actions={returnHref&&<Link className={goldenSecondaryButtonClassName} href={returnHref} prefetch={false}>{text('Revenir au projet','Return to project')}</Link>}
   title={scopedCapacity?text('Staffing du projet','Project staffing'):text('Ressources du projet','Project resources')}
   description={scopedCapacity?text('Charge affectée et besoin non couvert du projet.','Assigned workload and unfilled demand for this project.')
    :data?.project.code?text('Projection canonique RH','Canonical HR projection')+' · '+data.project.code:text('Capacité, charges et exigences de compétences du projet.','Project capacity, workload, and skill requirements.')}
   helpAction={<P6HeaderHelp title={text('Lire les ressources du projet','Reading project resources')}>
    <p>{scopedCapacity?text('Sélectionnez une période pour consulter les deux mesures autorisées de ce projet.','Select a period to view the two authorized measures for this project.')
     :text('Capacité Staffing affiche les totaux de la période choisie. Le graphique détaillé suit le projet par mois lorsque ses sources sont accessibles. Comparez les évaluations aux niveaux attendus dans Compétences requises.','Staffing capacity shows totals for the selected period. The detailed chart tracks the project by month when its sources are accessible. Use Required skills to compare assessments with required levels.')}</p>
   </P6HeaderHelp>}/>,
  selector:<><BusinessWorkflowNav/>{canReadResources&&<P6WorkflowSelector label={text('Projection Ressources du projet','Project resource view')} presentation="segmented" value={view}
   onChange={resource_projection=>setContext({resource_projection,...(resource_projection==='capacity'?{resource_skill:''}:{})})}
   items={[{key:'capacity',label:text('Capacité et charges','Capacity and workload')},{key:'skills',label:text('Compétences requises','Required skills')}]}/>}</>,
 }}>
  {loading||switching?<P6Loading/>:!canReadProject?<P6EmptyState title={text('Accès Projet non confirmé','Project access not confirmed')}/>
   :scopedCapacity?<ProjectStaffingCapacityTotals key={[organizationId,projectId,defaultFrom,defaultTo].join(':')}
    organizationId={organizationId} projectId={projectId} initialStart={defaultFrom} initialEnd={defaultTo} english={english} projectWorkloadOnly
    onPeriodChange={(capacity_from,capacity_to)=>setCapacityPeriod({capacity_from,capacity_to})}/>
   :query.isPending?<P6Loading/>
   :query.error?<P6EmptyState title={readCopy.title} description={readCopy.description} action={<P6Button onClick={()=>void query.refetch()}>{readCopy.retry}</P6Button>}/>
   :data&&<>{view==='capacity'?<>
    {canReadResources&&<ProjectStaffingCapacityTotals key={[organizationId,projectId,defaultFrom,defaultTo].join(':')} organizationId={organizationId} projectId={projectId}
     initialStart={defaultFrom} initialEnd={defaultTo} english={english}
     onPeriodChange={(capacity_from,capacity_to)=>setCapacityPeriod({capacity_from,capacity_to})}
     showPeriodChart={workloadWarning==='RESOURCE_CAPACITY_ABSENCES_UNAVAILABLE'&&!workload}/>}
    <ProjectResourceWorkloadChart
     projection={workload}
     canExport={canExport}
     source={projectResourceSourceState({
      selected:true,loading:false,failed:false,
      warning:workloadWarning,available:!!workload,
      separatePeriodTotals:canReadResources&&staffingCapacityPeriod(defaultFrom,defaultTo),
     },english)}
    />
   </>:!skills?<P6EmptyState title={text('Compétences indisponibles','Skills unavailable')}
    description={!canReadResources
     ?text('Les droits courants ne permettent pas de consulter les compétences de ce projet.','Your current permissions do not allow access to this project’s skills.')
     :data.skillsWarning==='RESOURCE_SKILLS_COVERAGE_UNAVAILABLE'
     ?text('La couverture de la comparaison dépasse les limites du registre ou a changé pendant la lecture. Les besoins et affectations restent consultables.','The comparison exceeds the supported coverage or changed during the read. Needs and assignments remain available.')
     :text('Les exigences ou évaluations canoniques ne peuvent pas être confirmées pour ce projet.','Canonical requirements or assessments cannot be verified for this project.')}
    action={canReadResources&&<P6Button loading={query.isFetching} onClick={()=>void query.refetch()}>{readCopy.retry}</P6Button>}/>
   :!skills.needs.length?<P6EmptyState title={text('Aucun besoin Staffing ouvert sur ce projet','No open staffing need for this project')}/>
   :<ResourceCapabilitiesProvider value={{canRead:true,canWrite:false,canExport}}>
    <ResourceSkillMatrix fixedProject={{id:data.project.id,label:data.project.code}}
     initialDimension={nexaFounderScope(active?.id,isFounder&&canOpenDemo)&&data.project.id===nexaStaffingProject?'gap':'current'} catalog={skills.catalog} assessments={skills.assessments}
     people={skills.people} needs={skills.needs} links={skills.links} onSkill={resource_skill=>setContext({resource_projection:'skills',resource_skill})}/>
   </ResourceCapabilitiesProvider>}</>}
  {view==='skills'&&selected.length>0&&!skill&&skills&&!query.isFetching&&<P6EmptyState title={text('Compétence indisponible dans ce projet','Skill unavailable in this project')}
   action={<P6Button onClick={()=>setContext({resource_skill:''})}>{text('Effacer la sélection','Clear selection')}</P6Button>}/>}
  {skill&&<P6Drawer title={text('Compétence canonique','Canonical skill')} onClose={()=>setContext({resource_skill:''})}
   actions={staffingNeeds&&<Link href={staffingNeeds.href} prefetch={false} className={goldenSecondaryButtonClassName}>
    {text('Voir les besoins Staffing pour cette compétence','View staffing needs for this skill')}
   </Link>}>
    <p>{skill.name}</p>
    {staffingNeeds&&<p className="mt-2 text-sm">{text('Niveau requis par les besoins ouverts','Required level for open needs')} · <strong>{staffingNeeds.requiredLevel===null?text('Non calculable','Unavailable'):'N'+staffingNeeds.requiredLevel}</strong></p>}
    <p className="mt-2 text-sm">{text('Les évaluations et leur validation sont gérées dans le domaine Ressources.','Assessments and validation are managed in Resources.')}</p>
   </P6Drawer>}
 </P6PageShell></P6ExportPolicyProvider>;
}
