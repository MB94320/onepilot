import ProjectManagementPage from "@/components/projects/ProjectManagementPage";
import {DelegatedProjectWbs} from "@/components/projects/DelegatedProjectWbs";
import {P6ModuleBoundary} from "@/components/p6/P6ModuleBoundary";
import {delegatedPlanningRequest} from "@/lib/projects/planningWorkspaceNavigation";
import {getGoldenCapabilities} from "@/lib/server/authorization/goldenCapabilities";
import {readDelegatedPlanning} from "@/lib/server/projects/delegatedPlanning";

export default async function ProjectGanttPage({params,searchParams}: {
 params:Promise<{orgId:string}>;
 searchParams:Promise<Record<string,string|string[]|undefined>>;
}){
 const [{orgId},query]=await Promise.all([params,searchParams]);
 const request=delegatedPlanningRequest(query);
 if(request.kind==="invalid")return <DelegatedProjectWbs result={{status:"denied"}}/>;
 if(request.kind==="delegated"){
  const result=await readDelegatedPlanning(orgId,request.projectId);
  return <DelegatedProjectWbs result={result} view={request.view}/>;
 }
 return <P6ModuleBoundary params={params} moduleKey="projects">
  <StandardPlanning params={params} orgId={orgId}/>
 </P6ModuleBoundary>;
}

async function StandardPlanning({params,orgId}:{params:Promise<{orgId:string}>;orgId:string}){
 const capabilities=await getGoldenCapabilities(orgId);
 return <ProjectManagementPage params={params} mode="gantt" {...capabilities}/>;
}
