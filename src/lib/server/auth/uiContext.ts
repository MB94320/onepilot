import "server-only";
import { headers } from "next/headers";
import { founderDemoTenantPermission, founderDemoTenantResolution, isCanonicalFounderDemoTenant } from "./effectiveTenantEntitlements";
import { isAuthBackendUnavailable, UiContextUnavailable } from "./uiContextErrors";
import { createClient } from "@/lib/supabase/server";
import { scopedWorkspaceRoutes } from "@/lib/business/scopedWorkspaceRoutes";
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

  const member=active?memberships.find(m=>m.organization_id===active.id)??null:null;
  if (active && isFounder && isCanonicalFounderDemoTenant(process.env, (await headers()).get("host"), isFounder, active)) {
    const role = await db.rpc("current_organization_role", {target_organization_id: active.id});
    if (role.error) throw new UiContextUnavailable("tenant-entitlements");
    const resolution = founderDemoTenantResolution(role.data, active.id, member);
    if (resolution === "unavailable") throw new UiContextUnavailable("tenant-entitlements");
    if (resolution === "denied") return {isFounder, tenants, canAdmin: false, allowedModules: [] as string[]};
    const decide = async (module: string, permission: "READ" | "ADMIN") => {
      const response = await db.rpc("p6one_authorization_decision" as never, {
        p_organization_id: active.id, p_module_key: module, p_permission_key: permission,
        p_scope_key: "tenant", p_scope_id: null,
      } as never);
      if (response.error) throw new UiContextUnavailable("tenant-entitlements");
      const decision = founderDemoTenantPermission(response.data);
      if (decision === null) throw new UiContextUnavailable("tenant-entitlements");
      return decision;
    };
    const [permissions, canAdmin] = await Promise.all([
      Promise.all(modules.map(module => decide(module, "READ"))),
      decide("admin", "ADMIN"),
    ]);
    return {isFounder, tenants, canAdmin, allowedModules: modules.filter((_, index) => permissions[index])};
  }
  // Fixed independent decisions, not per-row requests. Actual routes still enforce server guards.
  const decisions = active ? await Promise.all(modules.map(async module => {
    const decision = await db.rpc("p6one_authorize" as never, {p_organization_id:active.id,p_module_key:module,p_permission_key:"READ"} as never);
    if (decision.error || typeof decision.data !== 'boolean') throw new UiContextUnavailable('module-authorization');
    return decision.data === true ? module : null;
  })) : [];
  const allowedModules=decisions.filter((module): module is string => module !== null);
  let canAdmin=isFounder&&!active;
  if(active&&member&&adminRole(member.role)&&activeAdminMembership(member)){
    const decision=await db.rpc("p6one_authorize" as never,{p_organization_id:active.id,p_module_key:"admin",p_permission_key:"ADMIN"} as never);
    if (decision.error || typeof decision.data !== 'boolean') throw new UiContextUnavailable('admin-authorization');
    canAdmin=decision.data===true;
  }
  let canReadSkillAssessments=false;
  if(active&&member?.role==='hr_responsible'&&!allowedModules.includes('resources')){
    const scope=scopedWorkspaceRoutes.skills;
    const permission=await db.rpc('p6one_authorize' as never,{p_organization_id:active.id,p_module_key:scope.module,
      p_permission_key:scope.permission,p_scope_key:scope.scope,p_scope_id:active.id} as never);
    canReadSkillAssessments=!permission.error&&permission.data===true;
  }
  return { isFounder, tenants, canAdmin, allowedModules, canReadSkillAssessments };
}
