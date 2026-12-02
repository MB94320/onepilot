import { adminRole, activeAdminMembership, type AdminMembership } from "../../admin/adminContext.ts";
import { isBoundDemoTenant, isOvhDemo } from "./founderDemoReference.ts";

export function requiresVerifiedDemoTenantContext(
  env: Readonly<Record<string, string | undefined>>,
  host: string | null,
  isFounder: boolean,
  tenant: {id: string; slug: string | null},
) {
  return env.P6ONE_DEMO_EFFECTIVE_ENTITLEMENTS === "1" && isFounder && isOvhDemo(env, host)
    && tenant.slug !== null && isBoundDemoTenant({id: tenant.id, slug: tenant.slug});
}

/** An extra restriction over existing module decisions. It cannot grant an action or a module. */
export function restrictDemoTenantEntitlements(
  currentModules: readonly string[], value: unknown, organizationId: string, membership: AdminMembership | null,
): {canAdmin: boolean; allowedModules: string[]} | null {
  if (value === null) return {canAdmin: false, allowedModules: []};
  if (
    !value || typeof value !== "object"
      || !("organizationId" in value) || value.organizationId !== organizationId
      || !("authoritySource" in value) || value.authoritySource !== "verified_tenant_membership"
      || !("role" in value) || (value.role !== "tenant_admin" && value.role !== "tenant_owner")
      || membership?.organization_id !== organizationId || !activeAdminMembership(membership)
      || adminRole(membership.role) !== value.role
      || !("allowedModules" in value) || !Array.isArray(value.allowedModules)
      || value.allowedModules.some(module => typeof module !== "string")
  ) return null;

  const verified = new Set(value.allowedModules);
  return {canAdmin: true, allowedModules: currentModules.filter(module => verified.has(module))};
}
