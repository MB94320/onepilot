import QualityTargetWorkspace from '@/components/quality/QualityTargetWorkspace';
import {Suspense} from 'react';
import {P6Loading} from '@/components/p6/P6Primitives';
import {auditProjectOrigin} from '@/lib/projects/auditWorkspaceNavigation';
import {requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';
import {PILOT_ROUTE_POLICIES} from '@/lib/server/authorization/pilotRoutes';

export default async function AuditsPage({params,searchParams}:{params:Promise<{orgId:string}>;searchParams:Promise<{originProjectId?:string|string[];projectId?:string|string[]}>}){
 const [{orgId},search]=await Promise.all([params,searchParams]);
 const values=(value:string|string[]|undefined)=>typeof value==='string'?[value]:value??[];
 const projectId=auditProjectOrigin(values(search.originProjectId),values(search.projectId));
 let authorizedProjectId:string|null=null;
 if(projectId){
  try{
   await requireOrganizationAccess({orgId,...PILOT_ROUTE_POLICIES.projectDetail,resource:{type:'project',id:projectId}});
   authorizedProjectId=projectId;
  }catch{/* The optional return requires the same decision as the destination. */}
 }
 return <Suspense fallback={<P6Loading/>}><QualityTargetWorkspace params={params} authorizedProjectId={authorizedProjectId}/></Suspense>;
}
