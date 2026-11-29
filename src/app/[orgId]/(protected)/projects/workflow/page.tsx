import {P6AssignedLaunchReview} from '@/components/p6/P6AssignedLaunchReview';
import {commerceRecordId} from '@/lib/business/commerceContinuity';
import {redirect} from 'next/navigation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {P6BusinessWorkspace} from '@/components/p6/P6BusinessWorkspace';
import {P6ModuleDenied} from '@/components/p6/P6ModuleDenied';

async function decideProjectWorkflowExport(organizationId:string){
 try{
  const db=await createClient();
  const decision=await db.rpc('p6one_authorize' as never,{
   p_organization_id:organizationId,p_module_key:'projects',p_permission_key:'EXPORT',
  } as never);
  return !decision.error&&decision.data===true;
 }catch{return false;}
}

export default async function ProjectWorkflow({params,searchParams}:{params:Promise<{orgId:string}>;searchParams:Promise<{launchReviewId?:string|string[]}>}){
 const {orgId}=await params;
 const context=await getUiContext(orgId);
 if(!context)redirect('/login');
 const tenant=context.tenants.find(({id,slug})=>id===orgId||slug===orgId);
 if(!tenant||!context.allowedModules.includes('projects'))return <P6ModuleDenied orgId={orgId}/>;
 const {launchReviewId}=await searchParams;
 if(launchReviewId!==undefined){
  const reviewId=typeof launchReviewId==='string'?commerceRecordId(launchReviewId):null;
  if(!reviewId)return <P6AssignedLaunchReview orgId={orgId} failure="denied"/>;
  const db=await createClient();
  const {data,error}=await db.rpc('p6_project_launch_review' as never,{p_tenant:tenant.id,p_review:reviewId} as never);
  if(error)return <P6AssignedLaunchReview orgId={orgId} failure={error.code==='42501'?'denied':'unavailable'}/>;
  type Review=Extract<Parameters<typeof P6AssignedLaunchReview>[0],{review:unknown}>['review'];
  const review=data as unknown as Review|null;
  if(!review||review.id!==reviewId||review.kind!=='LAUNCH'||!Array.isArray(review.criteria)||!Array.isArray(review.answers))
   return <P6AssignedLaunchReview orgId={orgId} failure="unavailable"/>;
  return <P6AssignedLaunchReview key={reviewId} orgId={orgId} review={review}/>;
 }
 const organizationId=tenant.id;
 const canExport=await decideProjectWorkflowExport(organizationId);
 async function authorizeExport(){
  'use server';
  const fresh=await getUiContext(orgId);
  const active=fresh?.tenants.find(({id,slug})=>id===orgId||slug===orgId);
  if(active?.id!==organizationId||!fresh?.allowedModules.includes('projects')||!await decideProjectWorkflowExport(organizationId))throw Error('PROJECT_WORKFLOW_EXPORT_DENIED');
 }
 return <P6BusinessWorkspace orgId={orgId} module="projects" canExport={canExport} authorizeExport={authorizeExport}/>;
}
