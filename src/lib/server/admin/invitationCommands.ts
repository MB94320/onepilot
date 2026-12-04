import "server-only";
import {adminTenantInvitationReceipt,type AdminTenantInvitationAction} from "@/lib/admin/adminInvitationCommandReceipt";
import type {createClient} from "@/lib/supabase/server";
type Database=Awaited<ReturnType<typeof createClient>>;

export async function administerTenantInvitation(
 db:Database,tenantId:string,action:AdminTenantInvitationAction,targetId:string,reason:string,payload:Record<string,unknown>,
){
 if(reason.trim().length<12)return {error:"VALIDATION_ERROR"} as const;
 const invitationId=targetId.toLowerCase();
 const result=await db.rpc("p6_admin_invitation_command" as never,{
  p_tenant:tenantId,p_action:action,p_target:invitationId,p_reason:reason,p_payload:payload,
 } as never);
 if(result.error)return {rpcError:result.error} as const;
 const receipt=adminTenantInvitationReceipt(result.data,tenantId,invitationId);
 if(!receipt)return {error:"MUTATION_VERIFICATION_PENDING"} as const;
 if(action==="create_invitation"){
  const expectedModules=Array.isArray(payload.module_keys)?[...new Set(payload.module_keys)].sort():null;
  const expiryMatches=typeof payload.ends_at==="string"
   ? typeof receipt.ends_at==="string"&&Date.parse(receipt.ends_at)===Date.parse(payload.ends_at)
   : receipt.ends_at==null;
  if(receipt.status!=="pending"||receipt.revoked_at!==null||receipt.sent_at!==null||receipt.intended_role!==payload.role||
    !expiryMatches||!expectedModules||JSON.stringify(receipt.module_keys)!==JSON.stringify(expectedModules))
   return {error:"MUTATION_VERIFICATION_PENDING"} as const;
 }else if(receipt.status!=="revoked"||receipt.revoked_at===null){
  return {error:"MUTATION_VERIFICATION_PENDING"} as const;
 }
 const resultRead=await db.rpc("p6_admin_invitation_read" as never,{p_tenant:tenantId,p_target:invitationId} as never);
 const verified=adminTenantInvitationReceipt(resultRead.data,tenantId,invitationId);
 if(resultRead.error||!verified||JSON.stringify(verified)!==JSON.stringify(receipt))return {error:"MUTATION_VERIFICATION_PENDING"} as const;
 return {receipt} as const;
}
