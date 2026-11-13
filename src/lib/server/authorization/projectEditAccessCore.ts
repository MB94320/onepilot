import type {AuthorizationDecision,OrganizationAccessRequest} from './requireOrganizationAccessCore';

type Port={
 legacy:(request:OrganizationAccessRequest)=>Promise<AuthorizationDecision>;
 canonicalWrite:(access:AuthorizationDecision,request:OrganizationAccessRequest)=>Promise<boolean>;
 isMissingLegacyGrant:(error:unknown)=>boolean;
};
/** Migration adapter, not a new permission: canonical WRITE must already exist.
 * An explicit/suspended/expired legacy denial is never converted to an allow.
 * Role simulation cannot borrow the real actor's canonical authorization.
 */
export async function resolveProjectEditAccess(request:OrganizationAccessRequest,port:Port){
 let legacyError:unknown;
 try{
  const access=await port.legacy({...request,action:'edit',authorizeMembershipRoles:false,requireMembership:true});
  if(await port.canonicalWrite(access,request))return access;
  throw new Error('CANONICAL_PROJECT_WRITE_DENIED');
 }catch(error){
  if(!port.isMissingLegacyGrant(error))throw error;
  legacyError=error;
 }
 const identity=await port.legacy({...request,action:'view',authorizeMembershipRoles:true,requireMembership:true});
 if(identity.simulatedRole||!await port.canonicalWrite(identity,request))throw legacyError;
 return port.legacy({...request,action:'edit',authorizeMembershipRoles:true,requireMembership:true});
}
