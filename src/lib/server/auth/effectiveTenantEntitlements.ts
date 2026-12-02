import { adminRole, activeAdminMembership, type AdminMembership } from "../../admin/adminContext.ts";
import { isBoundDemoTenant, isOvhDemo } from "./founderDemoReference.ts";

export function isCanonicalFounderDemoTenant(
  env: Readonly<Record<string, string | undefined>>,
  host: string | null,
  isFounder: boolean,
  tenant: {id: string; slug: string | null},
) {
  return isFounder && isOvhDemo(env, host)
    && tenant.slug !== null && isBoundDemoTenant({id: tenant.id, slug: tenant.slug});
}

/** Distinguishes the V4.4 resolver from a denial within the canonical DEMO tenant boundary. */
export function founderDemoTenantResolution(role: unknown, organizationId: string, membership: AdminMembership | null) {
  if (role === "platform_founder") return "legacy";
  if (role === null) return "denied";
  if (role !== "tenant_admin" && role !== "tenant_owner") return "unavailable";
  if (membership?.organization_id !== organizationId || !activeAdminMembership(membership)
    || adminRole(membership.role) !== role) return "denied";
  return "tenant";
}

/** Only an affirmative tenant decision can contribute to the projection. */
export function founderDemoTenantPermission(value: unknown): boolean | null {
  if (!value || typeof value !== "object" || !("allowed" in value) || typeof value.allowed !== "boolean"
    || !("source" in value) || typeof value.source !== "string") return null;
  return value.allowed && value.source === "founder_demo_tenant";
}
