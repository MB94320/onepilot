import QualityTargetWorkspace from '@/components/quality/QualityTargetWorkspace';
import {Suspense} from 'react';
import {P6Loading} from '@/components/p6/P6Primitives';
import {auditProjectId} from '@/lib/projects/auditWorkspaceNavigation';
import {requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';
import {PILOT_ROUTE_POLICIES} from '@/lib/server/authorization/pilotRoutes';

export default async function AuditsPage({params,searchParams}:{params:Promise<{orgId:string}>;searchParams:Promise<{originProjectId?:string;projectId?:string}>}){
 const [{orgId},search]=await Promise.all([params,searchParams]);
 const projectId=auditProjectId(search.originProjectId??search.projectId);
 let authorizedProjectId:string|null=null;
 if(projectId){
  try{
   await requireOrganizationAccess({orgId,...PILOT_ROUTE_POLICIES.projectDetail,resource:{type:'project',id:projectId}});
   authorizedProjectId=projectId;
  }catch{/* The optional return requires the same decision as the destination. */}
 }
 return <Suspense fallback={<P6Loading/>}><QualityTargetWorkspace params={params} authorizedProjectId={authorizedProjectId}/></Suspense>;
}
