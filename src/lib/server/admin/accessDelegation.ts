import "server-only";
import {adminAccessDelegationGrantIds,adminAccessDelegationRule,adminBusinessObjectDelegationOffers,adminDelegationObjectId,adminTenantDelegationOffers,adminProjectDelegationOffers,isAdminBusinessObjectDelegationOption,isAdminBusinessObjectDelegationScope,isAdminTenantDelegationOption,isAdminTenantDelegationScope,sameDelegationOption,type AdminAccessDelegationAction,type AdminAccessDelegationOption,type AdminBusinessObjectDelegationScope,type AdminProjectDelegationScope,type AdminTenantDelegationScope} from "@/lib/admin/adminAccessDelegation";
import type {createClient} from "@/lib/supabase/server";
import {adminManagerTeamValidation,MANAGER_TEAM_VALIDATION_SCOPE} from "@/lib/admin/adminAccessDelegation";

type Database=Awaited<ReturnType<typeof createClient>>;
type GrantProjection={effect?:unknown};
function allowProjection(value:unknown){
 return value!==null&&typeof value==="object"&&(value as GrantProjection).effect==="allow";
}

export async function readAdminManagerTeamValidation(db:Database,tenantId:string,recipientId:string){
 const result=await db.rpc("p6_admin_access_delegation_options_for_object" as never,{
  p_tenant:tenantId,p_recipient:recipientId,p_scope:MANAGER_TEAM_VALIDATION_SCOPE,p_scope_id:null,
 } as never);
 if(result.error)return {ok:false,status:result.error.code==="42501"?403:503} as const;
 const validated=adminManagerTeamValidation(result.data,tenantId,recipientId);
 return validated===null?{ok:false,status:503} as const:{ok:true,validated} as const;
}

export async function readAdminProjectDelegationOffers(db:Database,tenantId:string,recipientId:string,projectId:string,scope:AdminProjectDelegationScope="project"){
 const projection=await db.rpc("p6_admin_access_delegation_options_for_object" as never,{
  p_tenant:tenantId,p_recipient:recipientId,p_scope:scope,p_scope_id:projectId,
 } as never);
 if(projection.error)return {ok:false,status:projection.error.code==="42501"?403:503} as const;
 const options=adminProjectDelegationOffers(projection.data,tenantId,recipientId,projectId,scope);
 if(!options)return {ok:false,status:503} as const;
 return {ok:true,options,checked_at:(projection.data as {checked_at:string}).checked_at} as const;
}

export async function readAdminTenantDelegationOffers(db:Database,tenantId:string,recipientId:string,scope:AdminTenantDelegationScope){
 const projection=await db.rpc("p6_admin_access_delegation_options_for_object" as never,{
  p_tenant:tenantId,p_recipient:recipientId,p_scope:scope,p_scope_id:tenantId,
 } as never);
 if(projection.error)return {ok:false,status:projection.error.code==="42501"?403:503} as const;
 const options=adminTenantDelegationOffers(projection.data,tenantId,recipientId,scope);
 if(!options)return {ok:false,status:503} as const;
 return {ok:true,options,checked_at:(projection.data as {checked_at:string}).checked_at} as const;
}
export async function readAdminBusinessObjectDelegationOffers(db:Database,tenantId:string,recipientId:string,scope:AdminBusinessObjectDelegationScope,objectId:string){
 const projection=await db.rpc("p6_admin_access_delegation_options_for_object" as never,{
  p_tenant:tenantId,p_recipient:recipientId,p_scope:scope,p_scope_id:objectId,
 } as never);
 if(projection.error)return {ok:false,status:projection.error.code==="42501"?403:503} as const;
 const options=adminBusinessObjectDelegationOffers(projection.data,tenantId,recipientId,objectId,scope);
 if(!options)return {ok:false,status:503} as const;
 return {ok:true,options,checked_at:(projection.data as {checked_at:string}).checked_at} as const;
}

export async function readManagedAdminAccess(db:Database,tenantId:string,recipientId:string){
 const managed=await db.rpc("p6_admin_access_delegation_managed" as never,{p_tenant:tenantId,p_recipient:recipientId} as never);
 if(managed.error)return {ok:false,status:managed.error.code==="42501"?403:503} as const;
 const ids=adminAccessDelegationGrantIds(managed.data,tenantId,recipientId);
 const projection=managed.data as {rows?:unknown[];can_shorten?:unknown;can_suspend?:unknown}|null;
 if(!ids||!Array.isArray(projection?.rows)||projection.rows.length!==ids.length)return {ok:false,status:503} as const;
 const idSet=new Set(ids);
 const rules=projection.rows.map(raw=>{
  const rule=adminAccessDelegationRule(raw,tenantId);
  return rule&&allowProjection(raw)&&rule.revoked_at===null&&rule.user_id===recipientId&&idSet.delete(rule.id)?rule:null;
 });
 if(rules.some(rule=>rule===null))return {ok:false,status:503} as const;
 return {ok:true,rules:rules.filter(rule=>rule!==null),canShorten:projection.can_shorten===true,
  canSuspend:projection.can_suspend===true} as const;
}

export async function manageAdminAccess(
 db:Database,action:AdminAccessDelegationAction,tenantId:string,target:string,reason:string,patch:Record<string,unknown>,
 options:readonly AdminAccessDelegationOption[],
){
 const creating=action==="create_access_delegation";
 const operation={
  create_access_delegation:"create",extend_access_delegation:"extend",shorten_access_delegation:"shorten",
  suspend_access_delegation:"suspend",reactivate_access_delegation:"reactivate",revoke_access_delegation:"revoke",
 }[action];
 const option={module_key:String(patch.module_key??""),permission_key:String(patch.permission_key??""),scope_key:String(patch.scope_key??"")};
 if(creating&&!options.some(candidate=>sameDelegationOption(candidate,option)))return {error:"ROLE_DENIED"} as const;
 const objectScope=isAdminBusinessObjectDelegationScope(option.scope_key)&&isAdminBusinessObjectDelegationOption(option)
  ? option.scope_key : null;
 const tenantScope=isAdminTenantDelegationScope(option.scope_key)&&isAdminTenantDelegationOption(option) ? option.scope_key : null;
 if(creating&&(tenantScope||objectScope)){
  if(!adminDelegationObjectId(patch.scope_id)||(!objectScope&&patch.scope_id!==tenantId))return {error:"ROLE_DENIED"} as const;
  const offered=objectScope ? await readAdminBusinessObjectDelegationOffers(db,tenantId,target,objectScope,patch.scope_id)
   : tenantScope ? await readAdminTenantDelegationOffers(db,tenantId,target,tenantScope) : null;
  if(!offered?.ok)return {error:"ROLE_DENIED"} as const;
  const maxEnd=offered.options.find(candidate=>sameDelegationOption(candidate,option))?.max_ends_at;
  const requestedEnd=Date.parse(String(patch.ends_at??""));
  if(!maxEnd||!Number.isFinite(requestedEnd)||requestedEnd<=Date.parse(offered.checked_at)||requestedEnd>Date.parse(maxEnd))
   return {error:"ROLE_DENIED"} as const;
 }
 let resumeUntil:string|null|undefined;
 if(operation==="reactivate"){
  const prior=await db.rpc("p6_admin_access_delegation_read" as never,{p_tenant:tenantId,p_grant:target} as never);
  const current=adminAccessDelegationRule(prior.data,tenantId);
  if(prior.error||!allowProjection(prior.data)||current?.id!==target||!current.suspension)return {error:"ROLE_DENIED"} as const;
  resumeUntil=current.suspension.original_ends_at;
 }
 const result=await db.rpc("p6_admin_access_delegation" as never,{
  p_tenant:tenantId,p_action:operation,p_target:target,p_reason:reason,
  p_module:patch.module_key??null,p_permission:patch.permission_key??null,p_scope:patch.scope_key??null,
  p_scope_id:patch.scope_id??null,p_starts_at:patch.starts_at??null,p_ends_at:patch.ends_at??null,
 } as never);
 if(result.error)return {rpcError:result.error} as const;
 const receipt=adminAccessDelegationRule(result.data,tenantId);
 const matchingReceipt=receipt&&(creating
  ?receipt.user_id===target&&receipt.scope_id===patch.scope_id&&sameDelegationOption(receipt,option)&&
   receipt.revoked_at===null&&(patch.starts_at==null||Date.parse(receipt.starts_at)===Date.parse(String(patch.starts_at)))&&
   (patch.ends_at==null?receipt.ends_at===null:Date.parse(receipt.ends_at??"")===Date.parse(String(patch.ends_at)))
  :receipt.id===target&&(operation==="revoke"?receipt.revoked_at!==null
   :receipt.revoked_at===null&&(operation==="suspend"?!!receipt.suspension
    :operation==="reactivate"?!receipt.suspension&&receipt.ends_at===resumeUntil
    :!receipt.suspension&&Date.parse(receipt.ends_at??"")===Date.parse(String(patch.ends_at)))));
 if(!receipt||!matchingReceipt)return {error:"MUTATION_VERIFICATION_PENDING"} as const;
 const selected=await db.rpc("p6_admin_access_delegation_read" as never,{p_tenant:tenantId,p_grant:receipt.id} as never);
 const read=adminAccessDelegationRule(selected.data,tenantId);
 if(selected.error||!allowProjection(selected.data)||!read||JSON.stringify(read)!==JSON.stringify(receipt))return {error:"MUTATION_VERIFICATION_PENDING"} as const;
 return {receipt} as const;
}
