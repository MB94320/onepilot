import ProjectManagementPage from "@/components/projects/ProjectManagementPage";
import {DelegatedProjectWbs} from "@/components/projects/DelegatedProjectWbs";
import {delegatedWbsRequest} from "@/lib/projects/planningWorkspaceNavigation";
import {getGoldenCapabilities} from "@/lib/server/authorization/goldenCapabilities";
import {readDelegatedPlanning} from "@/lib/server/projects/delegatedPlanning";

export default async function ProjectGanttPage({params,searchParams}: {
 params:Promise<{orgId:string}>;
 searchParams:Promise<Record<string,string|string[]|undefined>>;
}){
 const [{orgId},query]=await Promise.all([params,searchParams]);
 const request=delegatedWbsRequest(query);
 if(request.kind==="invalid")return <DelegatedProjectWbs result={{status:"denied"}}/>;
 if(request.kind==="delegated"){
  const result=await readDelegatedPlanning(orgId,request.projectId);
  return <DelegatedProjectWbs result={result}/>;
 }
 const capabilities=await getGoldenCapabilities(orgId);
 return <ProjectManagementPage params={params} mode="gantt" {...capabilities}/>;
}