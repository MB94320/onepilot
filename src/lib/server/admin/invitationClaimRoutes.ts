import "server-only";
import {NextResponse} from "next/server";
import {cookies} from "next/headers";
import {sameOriginBusinessRequest} from "@/lib/business/requestSecurity";
import {AdminDenied} from "@/lib/admin/adminContext";
import {invitationClaimRecord,invitationClaimToken,normalizeInvitationClaimId,parseInvitationClaimStatus} from "@/lib/admin/adminInvitationClaim";
import {getAdminContext} from "./context";
import {createClient} from "@/lib/supabase/server";
import {ovhDemoInvitationAdmissionOrigin} from "@/lib/auth/ovhDemoDeployment";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";

const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
const denials={
 MFA_REQUIRED:403,SESSION_REQUIRED:403,ROLE_DENIED:403,TENANT_DENIED:403,ENTITLEMENT_DENIED:403,
 INVITATION_IDENTITY_UNVERIFIED:403,INVITATION_PROOF_DENIED:403,INVITATION_PARTIAL_PROFILE_UNSUPPORTED:403,
 INVITATION_PRE_AUTH_DISABLED:403,INVITATION_PRE_AUTH_SCOPE_DENIED:403,
 NOT_FOUND:404,CONFLICT:409,VALIDATION_ERROR:400,SEAT_LIMIT_EXCEEDED:409,
} as const;
const error=(code:string,status:number)=>NextResponse.json({error:code},{headers,status});
function fromRpc(value:{code?:string;message:string}){
 if(value.code==="PGRST202")return error("CLAIM_UNAVAILABLE",503);
 return Object.hasOwn(denials,value.message)
  ?error(value.message,denials[value.message as keyof typeof denials]):error("CLAIM_UNAVAILABLE",503);
}
async function requestObject(request:Request){
 const body=await request.text();
 if(body.length>4096)return null;
 try{return invitationClaimRecord(JSON.parse(body));}catch{return null;}
}
async function resolveTenant(reference:string){
 if((await cookies()).has(ROLE_SIMULATION_COOKIE))throw new AdminDenied("ROLE_DENIED",403);
 const context=await getAdminContext("tenant",reference);
 if(!context.activeTenantId||context.authoritySource==="platform_superadmin")throw new AdminDenied("TENANT_DENIED",403);
 return {tenant:context.activeTenantId,owner:context.authoritySource==="tenant_owner"};
}
function configuredAdmissionOrigin(request:Request){
 return ovhDemoInvitationAdmissionOrigin(process.env,request.headers.get("host"));
}
function failed(cause:unknown){
 return cause instanceof AdminDenied?error(cause.code,cause.status):error("CLAIM_UNAVAILABLE",503);
}

export async function readAdminInvitationClaim(request:Request,reference:string){
 if(request.headers.get("sec-fetch-site")==="cross-site")return error("FORBIDDEN",403);
 const selected=new URL(request.url).searchParams.getAll("invitation");
 const invitation=selected.length===1?normalizeInvitationClaimId(selected[0]):null;
 if(!invitation)return error("VALIDATION_ERROR",400);
 try{
  const {tenant,owner}=await resolveTenant(reference);
  const db=await createClient();
  const response=await db.rpc("p6_admin_invitation_claim_status" as never,{p_tenant:tenant,p_invitation:invitation} as never);
  if(response.error)return fromRpc(response.error);
  const status=parseInvitationClaimStatus(response.data,tenant,invitation);
  if(!status)return error("CLAIM_UNAVAILABLE",503);
  const available=owner&&status.state==="unprepared"&&Boolean(configuredAdmissionOrigin(request));
  return NextResponse.json({...status,...(available?{pre_auth_available:true}:{})},{headers});
 }catch(cause){return failed(cause);}
}

export async function editAdminInvitationClaim(request:Request,reference:string){
 if(!sameOriginBusinessRequest(request))return error("FORBIDDEN",403);
 try{
  const body=await requestObject(request);
  if(!body||Object.keys(body).some(key=>!["action","invitationId","userId","reason"].includes(key)))return error("VALIDATION_ERROR",400);
  const invitation=normalizeInvitationClaimId(body.invitationId);
  const user=normalizeInvitationClaimId(body.userId);
  const prepare=body.action==="prepare",issue=body.action==="issue_pre_auth";
  if(!invitation||typeof body.reason!=="string"||body.reason.trim().length<12||body.reason.length>2000||
    (prepare?!user:(!issue&&body.action!=="activate")||body.userId!==undefined))return error("VALIDATION_ERROR",400);
  const {tenant,owner}=await resolveTenant(reference);
  if(issue){
   const origin=configuredAdmissionOrigin(request);
   if(!origin)return error("INVITATION_PRE_AUTH_DISABLED",403);
   if(!owner||request.headers.get("origin")!==origin||request.headers.get("sec-fetch-site")!=="same-origin")
    return error("ROLE_DENIED",403);
   const db=await createClient();
   const response=await db.rpc("p6_admin_invitation_pre_auth_issue" as never,{
    p_tenant:tenant,p_invitation:invitation,p_reason:body.reason.trim(),
   } as never);
   if(response.error)return fromRpc(response.error);
   const receipt=invitationClaimRecord(response.data);
   if(receipt?.organization_id!==tenant||receipt.invitation_id!==invitation||
    typeof receipt.code!=="string"||!invitationClaimToken.test(receipt.code)||
    typeof receipt.expires_at!=="string"||!Number.isFinite(Date.parse(receipt.expires_at)))
    return error("VERIFICATION_PENDING",409);
   return NextResponse.json({
    organization_id:tenant,invitation_id:invitation,expires_at:receipt.expires_at,code:receipt.code,
   },{headers});
  }
  const db=await createClient();
  const rpc=prepare?"p6_admin_invitation_claim_prepare":"p6_admin_invitation_claim_activate";
  const args={p_tenant:tenant,p_invitation:invitation,p_reason:body.reason.trim(),...(prepare?{p_user:user}:{})};
  const response=await db.rpc(rpc as never,args as never);
  if(response.error)return fromRpc(response.error);
  const result=invitationClaimRecord(response.data);
  const state=prepare?"awaiting_verification":"activated";
  if(!result||result.organization_id!==tenant||result.invitation_id!==invitation||result.state!==state)
   return error("VERIFICATION_PENDING",409);
  if(prepare){
   const status=parseInvitationClaimStatus(result,tenant,invitation);
   if(!status||result.user_id!==user||typeof result.token!=="string"||!invitationClaimToken.test(result.token))
    return error("VERIFICATION_PENDING",409);
   return NextResponse.json({...status,token:result.token},{headers});
  }
  const read=await db.rpc("p6_admin_invitation_claim_status" as never,{p_tenant:tenant,p_invitation:invitation} as never);
  const status=parseInvitationClaimStatus(read.data,tenant,invitation);
  if(read.error||status?.state!==state)return error("VERIFICATION_PENDING",409);
  return NextResponse.json(status,{headers});
 }catch(cause){return failed(cause);}
}

export async function verifyRecipientInvitationClaim(request:Request){
 if(!sameOriginBusinessRequest(request))return error("FORBIDDEN",403);
 try{
  if((await cookies()).has(ROLE_SIMULATION_COOKIE))return error("ROLE_DENIED",403);
  const body=await requestObject(request);
  if(!body||Object.keys(body).some(key=>!["organizationId","invitationId","token"].includes(key)))return error("VALIDATION_ERROR",400);
  const tenant=normalizeInvitationClaimId(body.organizationId);
  const invitation=normalizeInvitationClaimId(body.invitationId);
  if(!tenant||!invitation||typeof body.token!=="string"||!invitationClaimToken.test(body.token))return error("VALIDATION_ERROR",400);
  const db=await createClient();
  const auth=await db.auth.getUser();
  if(auth.error||!auth.data.user)return error("SESSION_REQUIRED",401);
  const result=await db.rpc("p6_admin_invitation_claim_verify" as never,{p_tenant:tenant,p_invitation:invitation,p_token:body.token} as never);
  if(result.error)return fromRpc(result.error);
  const receipt=invitationClaimRecord(result.data);
  if(!receipt||receipt.organization_id!==tenant||receipt.invitation_id!==invitation||
    receipt.user_id!==auth.data.user.id||receipt.state!=="verified")return error("VERIFICATION_PENDING",409);
  return NextResponse.json({state:"verified"},{headers});
 }catch(cause){return failed(cause);}
}

export async function readRecipientInvitationAccountReference(request: Request) {
 const fetchSite = request.headers.get("sec-fetch-site");
 if (fetchSite && fetchSite !== "same-origin") return error("FORBIDDEN", 403);
 try {
  if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) return error("ROLE_DENIED", 403);
  const db = await createClient();
  const auth = await db.auth.getUser();
  const user = auth.data.user;
  if (auth.error || !user) return error("SESSION_REQUIRED", 401);
  const assurance = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || assurance.data?.currentLevel !== "aal2") return error("MFA_REQUIRED", 403);
  const userId = normalizeInvitationClaimId(user.id);
  if (!userId || !user.email || !user.email_confirmed_at) return error("INVITATION_IDENTITY_UNVERIFIED", 403);
  return NextResponse.json({userId}, {headers});
 } catch (cause) {
  return failed(cause);
 }
}
