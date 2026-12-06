import "server-only";
import { NextResponse } from "next/server";
import { getAdminContext, getAdminDelegationOptions } from "./context";
import { AdminDenied, type AdminScope } from "@/lib/admin/adminContext";
import { parseAdminCommand } from "@/lib/admin/adminCommand";
import { canOfferAdminInvitationAction,isAdminTenantInvitationAction } from "@/lib/admin/adminInvitationCommandReceipt";
import { administerTenantInvitation } from "./invitationCommands";
import { isAdminAccessDelegationAction } from "@/lib/admin/adminAccessDelegation";
import { manageAdminAccess } from "./accessDelegation";
import { createClient } from "@/lib/supabase/server";
import { accountSubscriptionReceipt } from "@/lib/subscription/accountSubscriptionConfirmation";
const headers={"Cache-Control":"private, no-store"};
const errors:Record<string,string>={TENANT_DENIED:"Cette organisation n’est pas autorisée.",ROLE_DENIED:"Votre rôle ne permet pas cette action.",ENTITLEMENT_DENIED:"Cette action n’est pas autorisée par votre abonnement.",VALIDATION_ERROR:"Vérifiez la cible, le motif et les valeurs saisies.",NOT_FOUND:"La cible n’existe plus dans ce périmètre.",CONFLICT:"L’action entre en conflit avec l’état actuel. Actualisez puis vérifiez les données.",SEAT_LIMIT_EXCEEDED:"Aucun siège n’est disponible pour cette invitation.",MFA_REQUIRED:"La vérification en deux étapes est requise.",SESSION_REVOKED:"Votre session a été révoquée. Reconnectez-vous.",SESSION_REQUIRED:"Une session authentifiée est requise.",FORBIDDEN:"Accès refusé.",ADMIN_CUTOVER_REQUIRED:"Le contrat serveur LOT 3 n’est pas encore activé.",MUTATION_VERIFICATION_PENDING:"La mutation a été enregistrée, mais la seconde lecture n’est pas confirmée. Actualisez avant toute nouvelle action."};
function failure(code:string,status:number){return NextResponse.json({error:code,message:errors[code] ?? "L’action a été refusée ou le service est indisponible."},{status,headers});}
type RpcPayload={result:Record<string,unknown>};
async function verifyCommand(db:Awaited<ReturnType<typeof createClient>>,command:ReturnType<typeof parseAdminCommand>,payload:RpcPayload,scope:AdminScope){
 const result=payload.result;
 if(command.action === "change_plan"){
  const receipt=accountSubscriptionReceipt(result,"CHANGE_PLAN",command.targetId);
  if(!receipt||receipt.billingCycle!==command.payload.billing_cycle)return false;
  const read=await db.from("platform_subscriptions").select("id,organization_id,is_current,plan_version_id,billing_cycle,status")
   .eq("organization_id",command.tenantId).eq("id",receipt.subscriptionId).eq("is_current",true).maybeSingle();
  return !read.error && read.data?.id===receipt.subscriptionId && read.data.organization_id===command.tenantId && read.data.is_current===true &&
   read.data.plan_version_id===command.payload.plan_version_id && read.data.billing_cycle===receipt.billingCycle && read.data.status===receipt.status;
 }
 if(command.action==="suspend_membership" || command.action==="reactivate_membership"){
  const read=await db.from("organization_members").select("status,suspended_at")
   .eq("organization_id",command.tenantId).eq("user_id",command.targetId).maybeSingle();
  const suspended=command.action==="suspend_membership";
  return !read.error && read.data?.status===(suspended ? "suspended" : "active") &&
   (suspended ? Boolean(read.data.suspended_at) : read.data.suspended_at===null);
 }
 if(command.action==="revoke_membership"){
  if(result.organization_id!==command.tenantId||result.user_id!==command.targetId||result.status!=="revoked"||
     typeof result.revoked_at!=="string"||!Number.isFinite(Date.parse(result.revoked_at))||result.suspended_at!==null)return false;
  const read=await db.from("organization_members").select("status,revoked_at,suspended_at")
   .eq("organization_id",command.tenantId).eq("user_id",command.targetId).maybeSingle();
  return !read.error && read.data?.status==="revoked" && read.data.revoked_at===result.revoked_at &&
   read.data.suspended_at===null;
 }
 if(command.action==="archive_membership"){
  const {readMembershipArchive}=await import("@/lib/admin/adminMembershipArchive");
  const receipt=readMembershipArchive(result,command.tenantId,command.targetId);
  if(!receipt?.archivedAt)return false;
  const read=await db.rpc("p6_admin_membership_archive_status" as never,{p_tenant:command.tenantId,p_target:command.targetId} as never);
  const current=readMembershipArchive(read.data,command.tenantId,command.targetId);
  return !read.error&&current?.archivedAt===receipt.archivedAt&&current.revokedAt===receipt.revokedAt;
 }
 if(command.action==="set_membership_expiry"){
  const requested=typeof command.payload.ends_at==="string"?Date.parse(command.payload.ends_at):NaN;
  if(result.organization_id!==command.tenantId||result.user_id!==command.targetId||typeof result.ends_at!=="string"||
     !Number.isFinite(requested)||Date.parse(result.ends_at)!==requested)return false;
  const read=await db.from("organization_members").select("ends_at,status")
   .eq("organization_id",command.tenantId).eq("user_id",command.targetId).maybeSingle();
  return !read.error && read.data?.status==="active" && typeof read.data.ends_at==="string" &&
   Date.parse(read.data.ends_at)===requested;
 }
 if(command.action==="set_membership_role"){
  const read=await db.from("organization_members").select("role")
   .eq("organization_id",command.tenantId).eq("user_id",command.targetId).maybeSingle();
  return !read.error && read.data?.role===command.payload.role;
 }
 if(command.action==="set_membership_modules"){
  const read=await db.from("organization_members").select("module_keys")
   .eq("organization_id",command.tenantId).eq("user_id",command.targetId).maybeSingle();
  return !read.error && Boolean(read.data) && JSON.stringify([...(read.data?.module_keys ?? [])].sort())===
   JSON.stringify([...(command.payload.module_keys as string[])].sort());
 }
 if(command.action === "modify_profile"){
  const read=await db.rpc("p6_admin_people" as never,{p_scope:scope,p_tenant:scope === "tenant" ? command.tenantId : null,p_offset:0} as never);
  const people=read.data as unknown as {rows?:Array<{id:string;full_name:string}>}|null;
  return !read.error && people?.rows?.some(person=>person.id===command.targetId && person.full_name===command.payload.full_name)===true;
 }
 if(command.action === "create_project_grant"){
  const read=await db.from("canonical_access_grants").select("id,organization_id,user_id,scope_id,effect,revoked_at").eq("id",String(result.grant_id)).eq("organization_id",command.tenantId).maybeSingle();
  return !read.error && read.data?.user_id===command.targetId && read.data?.scope_id===command.payload.project_id && read.data?.effect===command.payload.effect && !read.data?.revoked_at;
 }
 if(command.action === "revoke_project_grant"){
  const read=await db.from("canonical_access_grants").select("id,organization_id,revoked_at").eq("id",command.targetId).eq("organization_id",command.tenantId).maybeSingle();
  return !read.error && Boolean(read.data?.revoked_at);
 }
 if(["create_invitation","cancel_invitation"].includes(command.action)){
  const id=command.action === "create_invitation" ? String(result.invitation_id) : command.targetId;
  const read=await db.from("admin_user_invitations").select("id,organization_id,status,sent_at,revoked_at").eq("id",id).eq("organization_id",command.tenantId).maybeSingle();
  return !read.error && (command.action === "create_invitation" ? read.data?.status==="pending" && !read.data.sent_at && !read.data.revoked_at : read.data?.status==="revoked" && Boolean(read.data.revoked_at));
 }
 if(["attach_resource","detach_resource"].includes(command.action)){
  const read=await db.from("hr_employees").select("id,organization_id,user_id").eq("id",command.targetId).eq("organization_id",command.tenantId).maybeSingle();
  return !read.error && (command.action === "attach_resource" ? read.data?.user_id===command.payload.user_id : read.data?.user_id===null);
 }
 if(["create_privacy_request","cancel_privacy_request"].includes(command.action)){
  const id=command.action === "create_privacy_request" ? String(result.request_id) : command.targetId;
  const read=await db.from("account_privacy_requests").select("id,organization_id,user_id,request_type,status").eq("id",id).eq("organization_id",command.tenantId).maybeSingle();
  return !read.error && (command.action === "create_privacy_request" ? read.data?.user_id===command.targetId && read.data?.request_type===command.payload.request_type && read.data?.status==="submitted" : read.data?.status==="cancelled");
 }
 return false;
}
export async function handleAdminCommand(request:Request,scope:AdminScope,reference?:string){
 const origin=request.headers.get("origin");
 let sameOrigin=false;
 try{const parsed=new URL(origin ?? "");sameOrigin=parsed.origin===origin && ["http:","https:"].includes(parsed.protocol) && parsed.host===(request.headers.get("host") ?? new URL(request.url).host);}catch{}
 if(!sameOrigin || request.headers.get("sec-fetch-site")==="cross-site")return failure("FORBIDDEN",403);
 const text=await request.text();
 if(text.length>8192)return failure("VALIDATION_ERROR",400);
 try{
   const context=await getAdminContext(scope,reference);
   const command=parseAdminCommand(context,JSON.parse(text));

   if(scope==="tenant"&&isAdminTenantInvitationAction(command.action)){
    if(!canOfferAdminInvitationAction(context,command.action))return failure("ADMIN_CUTOVER_REQUIRED",503);
    const result=await administerTenantInvitation(await createClient(),command.tenantId,command.action,command.targetId,command.reason,command.payload);
    if(result.rpcError){
     if(result.rpcError.code==="PGRST202")return failure("ADMIN_CUTOVER_REQUIRED",503);
     const code=Object.keys(errors).find(key=>result.rpcError.message.includes(key))??"FORBIDDEN";
     return failure(code,code==="NOT_FOUND"?404:code==="CONFLICT"?409:["VALIDATION_ERROR","SEAT_LIMIT_EXCEEDED"].includes(code)?400:403);
    }
    if(!result.receipt)return failure(result.error,result.error==="MUTATION_VERIFICATION_PENDING"?409:400);
    return NextResponse.json({ok:true,verified:true,action:command.action,tenantId:command.tenantId,targetId:command.targetId,result:result.receipt},{headers});
   }
   if(isAdminAccessDelegationAction(command.action)){
    const options=await getAdminDelegationOptions(context);
    if(!options)return failure("ADMIN_CUTOVER_REQUIRED",503);
    const db=await createClient();
    const result=await manageAdminAccess(db,command.action,command.tenantId,command.targetId,command.reason,command.payload,options);
    if(result.rpcError){
     if(result.rpcError.code==="PGRST202")return failure("ADMIN_CUTOVER_REQUIRED",503);
     const code=Object.keys(errors).find(key=>result.rpcError.message.includes(key))??"FORBIDDEN";
     return failure(code,code==="VALIDATION_ERROR"?400:code==="CONFLICT"?409:code==="NOT_FOUND"?404:403);
    }
    if(!result.receipt)return failure(result.error,result.error==="MUTATION_VERIFICATION_PENDING"?409:403);
    return NextResponse.json({ok:true,verified:true,action:command.action,tenantId:command.tenantId,targetId:command.targetId,result:result.receipt},{headers});
   }
   if(command.action==="create_audit_delegation" || command.action==="revoke_audit_delegation"){
    if(context.canManageAuditDelegations!==true)return failure("ADMIN_CUTOVER_REQUIRED",503);
    const db=await createClient();
    const creating=command.action==="create_audit_delegation";
    const result=await db.rpc("p6_admin_audit_delegation" as never,{
      p_tenant:command.tenantId,p_action:creating?"create":"revoke",p_target:command.targetId,
      p_reason:command.reason,p_ends_at:command.payload.ends_at??null,
    } as never);
    if(result.error){
     if(result.error.code==="PGRST202")return failure("ADMIN_CUTOVER_REQUIRED",503);
     const code=Object.keys(errors).find(key=>result.error.message.includes(key))??"FORBIDDEN";
     return failure(code,code==="VALIDATION_ERROR"?400:code==="CONFLICT"?409:code==="NOT_FOUND"?404:403);
    }
    const receipt=result.data as unknown as {id?:string;organization_id?:string;user_id?:string;scope?:string;permission?:string;revoked_at?:string|null}|null;
    if(!receipt?.id || !receipt.user_id || receipt.organization_id!==command.tenantId ||
       receipt.scope!=="admin.audit" || receipt.permission!=="READ" ||
       (creating ? receipt.user_id!==command.targetId || receipt.revoked_at!==null : receipt.id!==command.targetId || !receipt.revoked_at))
      return failure("MUTATION_VERIFICATION_PENDING",409);

    const read=await db.rpc("p6_admin_audit_delegation_management" as never,{
     p_tenant:command.tenantId,p_grant:receipt.id,
    } as never);
    const verification=read.data as unknown as {organization_id?:string;rows?:{id:string;user_id:string;revoked_at:string|null}[]}|null;
    const grant=verification?.rows?.[0];
    if(read.error || verification?.organization_id!==receipt.organization_id || verification.rows?.length!==1
      || grant?.id!==receipt.id || grant.user_id!==receipt.user_id || grant.revoked_at!==receipt.revoked_at)
      return failure("MUTATION_VERIFICATION_PENDING",409);
    return NextResponse.json({ok:true,verified:true,action:command.action,tenantId:command.tenantId,targetId:command.targetId,result:receipt},{headers});
   }
   const resourceLink=command.action==="attach_resource"||command.action==="detach_resource";
   if (resourceLink && (scope!=="tenant" || context.canManageResourceLinks!==true))
    return failure("ADMIN_CUTOVER_REQUIRED",503);
   if (!resourceLink && command.action!=="archive_membership" && context.membershipLifecycleActions && !context.membershipLifecycleActions.some(action=>action===command.action))
    return failure("ADMIN_CUTOVER_REQUIRED",503);
   const db=await createClient();
   if(command.action==="change_plan"){
    const current=await db.from("platform_subscriptions").select("id,organization_id,is_current")
     .eq("organization_id",command.tenantId).eq("is_current",true).maybeSingle();
    if(current.error)return failure("SOURCE_OF_TRUTH_UNAVAILABLE",503);
    if(current.data?.id!==command.targetId||current.data.organization_id!==command.tenantId||current.data.is_current!==true)return failure("CONFLICT",409);
   }
   // JWT-bound database RPC: final AAL/session/role/tenant guard + mutation/audit atomicity.
   const result=await db.rpc("p6_admin_command" as never,{p_scope:scope,p_tenant:command.tenantId,p_action:command.action,p_target:command.targetId,p_reason:command.reason,p_payload:command.payload} as never);
   if(result.error){if(result.error.code==="PGRST202")return failure("ADMIN_CUTOVER_REQUIRED",503);const code=Object.keys(errors).find(key=>result.error.message.includes(key)) ?? "FORBIDDEN";return failure(code,code === "VALIDATION_ERROR" ? 400 : command.action==="archive_membership"&&code==="CONFLICT"?409:403);}
   const payload=result.data as unknown as RpcPayload;
   if(!payload?.result || !await verifyCommand(db,command,payload,scope))return failure("MUTATION_VERIFICATION_PENDING",409);
   return NextResponse.json({ok:true,verified:true,action:command.action,tenantId:command.tenantId,targetId:command.targetId,result:payload.result},{headers});
 }catch(error){if(error instanceof AdminDenied)return failure(error.code,error.status);if(error instanceof SyntaxError)return failure("VALIDATION_ERROR",400);if(error instanceof Error && errors[error.message])return failure(error.message,error.message === "VALIDATION_ERROR" ? 400 : 403);return failure("SOURCE_OF_TRUTH_UNAVAILABLE",503);}
}
