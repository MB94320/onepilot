import "server-only";
import { createClient } from "@/lib/supabase/server";
import { AdminDenied, requireAdminSection, type AdminContext, type AdminSection } from "@/lib/admin/adminContext";
import { readAdminModel } from "./readModelCore";
import type { PlatformOrganizationLookup } from "@/lib/admin/platformOrganizationLookup";
import { membershipHistoryUuid,parseMembershipHistoryCursor,type MembershipHistoryCursor,parseMembershipHistory } from "@/lib/admin/adminMembershipHistory";
export type { AdminRow } from "./readModelCore";

/** Only a resolved, verified server context selects the read scope. */
export async function readAdminSection(context: AdminContext, section: AdminSection, page = 0, organizationLookup?:PlatformOrganizationLookup) {
  requireAdminSection(context, section);
  const db = await createClient();
  return readAdminModel(db, context, section, page, organizationLookup);
}

/** A bounded projection of the canonical audit log for a single tenant membership. */
export async function readAdminMembershipHistory(context:AdminContext, userId:string,cursor?:MembershipHistoryCursor){
  requireAdminSection(context,"audit");
  const tenant=context.activeTenantId;
  if(context.scope!=="tenant"||!tenant||context.authoritySource==="platform_superadmin")throw new AdminDenied("TENANT_DENIED");
  if(!membershipHistoryUuid.test(userId))throw new AdminDenied("FORBIDDEN",400);

  const db=await createClient();
  const pageArgs={p_tenant:tenant,p_target:userId,p_before_at:cursor?.occurredAt??null,p_before_id:cursor?.id??null};
  let result=await db.rpc("p6_admin_membership_history_page_v2" as never,pageArgs as never);
  if(result.error?.code==="PGRST202"&&result.error.message.includes("p6_admin_membership_history_page_v2"))
    result=await db.rpc("p6_admin_membership_history_page" as never,pageArgs as never);
  const legacy=!cursor&&result.error?.code==="PGRST202"&&result.error.message.includes("p6_admin_membership_history_page");
  if(legacy)result=await db.rpc("p6_admin_membership_history" as never,{p_tenant:tenant,p_target:userId} as never);
  if(result.error){
    if(result.error.code==="42501")throw new AdminDenied("FORBIDDEN",403);
    if(result.error.code==="P0002")throw new AdminDenied("TENANT_DENIED",404);
    throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  }
  const receipt=result.data as {organization_id?:unknown;user_id?:unknown;rows?:unknown}|null;
  if(receipt?.organization_id!==tenant||receipt.user_id!==userId)throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  const history=parseMembershipHistory(receipt.rows,tenant,userId);
  if(!history)throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  const last=history.rows.at(-1);
  const nextCursor=history.limited&&!legacy&&last?parseMembershipHistoryCursor(last.id,last.occurredAt):null;
  if(history.limited&&!legacy&&!nextCursor)throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  return {organization_id:tenant,user_id:userId,...history,nextCursor};
}
