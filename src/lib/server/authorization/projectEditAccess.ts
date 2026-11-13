import 'server-only';
import {createClient} from '@/lib/supabase/server';
import {OrganizationAuthorizationError,requireOrganizationAccess} from './requireOrganizationAccess';
import {PILOT_ROUTE_POLICIES} from './pilotRoutes';
import {resolveProjectEditAccess} from './projectEditAccessCore';

/** Existing JWT, membership, explicit deny, tenant ownership and canonical scope.
 * Never writes a grant, membership, entitlement, role or ACL.
 */
export async function requireProjectEditAccess(orgId:string,projectId?:string){
 try{return await resolveProjectEditAccess({orgId,...PILOT_ROUTE_POLICIES.projectDetail,action:'edit',resource:projectId?{type:'project',id:projectId}:undefined},{
  legacy:requireOrganizationAccess,
  isMissingLegacyGrant:error=>error instanceof OrganizationAuthorizationError&&error.code==='GRANT_DENIED',
  canonicalWrite:async(access)=>{
   const db=await createClient();
   const result=await db.rpc('p6one_authorize' as never,{p_organization_id:access.organizationId,p_module_key:'projects',p_permission_key:'WRITE',p_scope_key:projectId?'project':'tenant',p_scope_id:projectId??null} as never);
   if(result.error)throw new OrganizationAuthorizationError('AUTHORIZATION_BACKEND_ERROR',503);
   return result.data===true;
  },
 });}catch(error){
  if(error instanceof Error&&error.message==='CANONICAL_PROJECT_WRITE_DENIED')throw new OrganizationAuthorizationError('GRANT_DENIED',403);
  throw error;
 }
}
