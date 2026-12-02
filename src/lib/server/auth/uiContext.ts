import "server-only";
import { headers } from "next/headers";
import { requiresVerifiedDemoTenantContext, restrictDemoTenantEntitlements } from "./effectiveTenantEntitlements";
import { isAuthBackendUnavailable, UiContextUnavailable } from "./uiContextErrors";
import { createClient } from "@/lib/supabase/server";
import { visibleTenants } from "@/lib/p6-ui/contracts";
import { adminRole, activeAdminMembership } from "@/lib/admin/adminContext";

/** Presentation context only. Server guards and existing LOT 1 RLS remain authoritative. */
export async function getUiContext(reference?: string) {
  const db = await createClient();
  const { data: { user }, error: authError } = await db.auth.getUser().catch(() => { throw new UiContextUnavailable('auth'); });
  if (authError && isAuthBackendUnavailable(authError)) throw new UiContextUnavailable('auth');
  if (authError || !user) return null;
  const founder = await db.rpc("is_platform_superadmin");
  if (founder.error || typeof founder.data !== 'boolean') throw new UiContextUnavailable('founder');
  const isFounder = founder.data === true;
  const membership = await db.from("organization_members").select("organization_id,role,status,starts_at,ends_at,suspended_at,revoked_at").eq("user_id", user.id);
  if (membership.error || membership.data === null) throw new UiContextUnavailable('membership');
  const memberships = membership.data ?? [];
  if (!isFounder && !memberships.length) return { isFounder: false, tenants: [], allowedModules: [] as string[] };
  let query = db.from("organizations").select("id,name,slug,type,owner_user_id").order("name");
  if (!isFounder) query = query.in("id", memberships.map(m => m.organization_id));
  const organizations = await query;
  if (organizations.error || organizations.data === null) throw new UiContextUnavailable('organizations');
  const tenants = visibleTenants(organizations.data ?? [], memberships, isFounder);
  const active = reference ? tenants.find(t => t.id === reference || t.slug === reference) : null;
  if (reference && !active) throw new Error("TENANT_DENIED");
  const modules = ["pilotage","commerce","projects","resources","quality","finance","documents","ai"];
  // Fixed independent decisions, not per-row requests. Actual routes still enforce server guards.
  const decisions = active ? await Promise.all(modules.map(async module => {
    const decision = await db.rpc("p6one_authorize" as never, {p_organization_id:active.id,p_module_key:module,p_permission_key:"READ"} as never);
    if (decision.error || typeof decision.data !== 'boolean') throw new UiContextUnavailable('module-authorization');
    return decision.data === true ? module : null;
  })) : [];
  const member=active?memberships.find(m=>m.organization_id===active.id)??null:null;
  const allowedModules=decisions.filter((module): module is string => module !== null);
  if (active && process.env.P6ONE_DEMO_EFFECTIVE_ENTITLEMENTS === "1" && isFounder &&
      requiresVerifiedDemoTenantContext(process.env, (await headers()).get("host"), isFounder, active)) {
    const attestation = await db.rpc("p6one_demo_founder_tenant_context" as never, {p_tenant: active.id} as never);
    if (attestation.error) throw new UiContextUnavailable("tenant-entitlements");
    const restricted = restrictDemoTenantEntitlements(allowedModules, attestation.data, active.id, member);
    if (restricted === null) throw new UiContextUnavailable("tenant-entitlements");
    return {isFounder, tenants, ...restricted};
  }
  let canAdmin=isFounder;
  if(!isFounder&&active&&member&&adminRole(member.role)&&activeAdminMembership(member)){
    const decision=await db.rpc("p6one_authorize" as never,{p_organization_id:active.id,p_module_key:"admin",p_permission_key:"ADMIN"} as never);
    if (decision.error || typeof decision.data !== 'boolean') throw new UiContextUnavailable('admin-authorization');
    canAdmin=decision.data===true;
  }
  return { isFounder, tenants, canAdmin, allowedModules };
}
