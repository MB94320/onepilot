import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { AdminDenied, activeAdminMembership, adminRole, resolveAdminContext, type AdminMembership, type AdminScope } from "@/lib/admin/adminContext";

export const getAdminContext = cache(async (scope: AdminScope, reference?: string) => {
  const db = await createClient();
  const {data:{user}, error:authError} = await db.auth.getUser();
  if (authError || !user) throw new AdminDenied("FORBIDDEN",401);
  const founder = await db.rpc("is_platform_superadmin");
  if (founder.error) throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  if (scope === "platform") return resolveAdminContext({scope, actorId:user.id, founder:founder.data === true, tenant:null, membership:null, entitled:false, entitlements:[],entitlementPlanVersionId:null});
  if (!reference) throw new AdminDenied("TENANT_DENIED");
  const query = db.from("organizations").select("id,name,slug");
  const org = await (/^[0-9a-f-]{36}$/i.test(reference) ? query.eq("id",reference) : query.eq("slug",reference)).maybeSingle();
  if (org.error || !org.data) throw new AdminDenied("TENANT_DENIED");
  const member = await db.from("organization_members").select("organization_id,role,status,starts_at,ends_at,suspended_at,revoked_at").eq("organization_id",org.data.id).eq("user_id",user.id).maybeSingle();
  if (member.error) throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  // Reject non-admins BEFORE reading restricted subscription/entitlement sources.
  if(founder.data !== true){
    if(!activeAdminMembership(member.data as AdminMembership | null))throw new AdminDenied("TENANT_DENIED");
    if(!adminRole(member.data?.role))throw new AdminDenied("ROLE_DENIED");
  }
  // LOT1 authority remains canonical; explicit role boundary cannot be bypassed by a grant.
  const permission = await db.rpc("p6one_authorize" as never,{p_organization_id:org.data.id,p_module_key:"admin",p_permission_key:"ADMIN"} as never);
  if (permission.error) throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  const subscription = await db.from("platform_subscriptions").select("plan_version_id").eq("organization_id",org.data.id).eq("is_current",true).maybeSingle();
  if (subscription.error) throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  const entitlement = subscription.data ? await db.from("canonical_plan_entitlements" as never).select("entitlement_key,enabled").eq("plan_version_id",subscription.data.plan_version_id) : {data:[],error:null};
  if (entitlement.error) throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  const keys = (entitlement.data as unknown as Array<{entitlement_key:string;enabled:boolean}> ?? []).filter(e=>e.enabled).map(e=>e.entitlement_key);
  return resolveAdminContext({scope, actorId:user.id, founder:founder.data === true, tenant:{id:org.data.id,name:org.data.name,reference:org.data.slug || org.data.id}, membership:member.data as AdminMembership | null, entitled:permission.data === true, entitlements:keys,entitlementPlanVersionId:subscription.data?.plan_version_id ?? null});
});
