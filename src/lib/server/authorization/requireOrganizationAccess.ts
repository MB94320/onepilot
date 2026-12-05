import "server-only";

import { cookies, headers } from "next/headers";
import { canonicalInvitationModuleVeto, canonicalOrganizationDecision, canonicalTenantModule, canonicalTenantTarget } from "./canonicalTenantTarget";
import type { AdminMembership } from "@/lib/admin/adminContext";
import { founderDemoTenantPermission, founderDemoTenantResolution, isCanonicalFounderDemoTenant } from "@/lib/server/auth/effectiveTenantEntitlements";
import { createClient } from "@/lib/supabase/server";
import {
  createOrganizationAccessGuard,
  isExecutiveOrganizationRole,
  type AuthorizationAuditEvent,
  type OrganizationAccessRequest,
  type PlatformAccessGrant,
} from "./requireOrganizationAccessCore";
import { commerceDetailResourceBelongs } from "./commerceDetailResource";

export const ROLE_SIMULATION_COOKIE = "onepilot_role_simulation";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type LooseRow = Record<string, unknown>;
const stringValue = (value: unknown) => typeof value === "string" ? value : null;
const stringArray = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const grantFields = ["module_key", "submodule_keys", "access_level", "permission_matrix", "can_export", "can_share",
  "status", "starts_at", "ends_at", "archived_at"];
const optionalLegacyGrantFields = ["effect", "action_keys", "suspended_at"];

function toGrant(row: LooseRow): PlatformAccessGrant {
  return {
    effect: stringValue(row.effect) ?? "allow",
    moduleKey: stringValue(row.module_key) ?? "",
    submoduleKeys: stringArray(row.submodule_keys),
    actionKeys: stringArray(row.action_keys),
    accessLevel: stringValue(row.access_level),
    permissionMatrix: row.permission_matrix && typeof row.permission_matrix === "object" && !Array.isArray(row.permission_matrix)
      ? row.permission_matrix as Record<string, unknown> : null,
    canExport: row.can_export === true,
    canShare: row.can_share === true,
    status: stringValue(row.status),
    startsAt: stringValue(row.starts_at),
    endsAt: stringValue(row.ends_at),
    suspendedAt: stringValue(row.suspended_at),
    archivedAt: stringValue(row.archived_at),
  };
}

function emitServerAudit(event: AuthorizationAuditEvent): Promise<void> {
  const line = JSON.stringify({ event: "organization_authorization", ...event });
  if (event.decision === "allow") console.info(line);
  else console.warn(line);
  return Promise.resolve();
}

export async function requireOrganizationAccess(request: OrganizationAccessRequest) {
  const supabase = await createClient();
  const cookieStore = await cookies();
  const simulationToken = cookieStore.get(ROLE_SIMULATION_COOKIE)?.value;
  let tenant: {id: string; slug: string | null} | null = null;
  let membership: AdminMembership | null = null;
  const guard = createOrganizationAccessGuard({
    async getVerifiedUser() {
      const { data, error } = await supabase.auth.getUser();
      return error || !data.user ? null : { id: data.user.id };
    },
    async resolveOrganizationId(reference) {
      const query = supabase.from("organizations").select("id,slug");
      const { data, error } = UUID_PATTERN.test(reference)
        ? await query.eq("id", reference).maybeSingle()
        : await query.eq("slug", reference).maybeSingle();
      if (error) throw error;
      tenant = data;
      return data?.id ?? null;
    },
    async getMembership(organizationId, userId) {
      const { data, error } = await supabase.from("organization_members").select("organization_id,user_id,role,status,starts_at,ends_at,suspended_at,revoked_at")
        .eq("organization_id", organizationId).eq("user_id", userId).maybeSingle();
      if (error) throw error;
      membership = data;
      if (!data) return null;
      const row = data as LooseRow;
      return {
        role: stringValue(row.role) ?? "",
        status: stringValue(row.status) ?? "active",
        startsAt: stringValue(row.starts_at), endsAt: stringValue(row.ends_at),
        suspendedAt: stringValue(row.suspended_at), revokedAt: stringValue(row.revoked_at),
      };
    },
    async getPlatformSuperadmin() {
      const { data, error } = await supabase.rpc("is_platform_superadmin");
      return error || data !== true ? null : { status: "active" };
    },

    async getInvitationModuleVeto(organizationId, request) {
      if (!tenant || tenant.id !== organizationId) throw new Error("CANONICAL_TENANT_MISMATCH");
      const { data, error } = await supabase.rpc("p6one_authorization_decision" as never, {
        p_organization_id: organizationId, p_module_key: canonicalTenantModule(request), p_permission_key: "READ",
        p_scope_key: "tenant", p_scope_id: null,
      } as never);
      if (error) throw error;
      const veto = canonicalInvitationModuleVeto(data);
      if (veto === null) throw new Error("CANONICAL_TENANT_DECISION_UNAVAILABLE");
      return veto;
    },

    async getCanonicalTenantDecision(organizationId, request) {
      if (!tenant || tenant.id !== organizationId || cookieStore.has(ROLE_SIMULATION_COOKIE)) return false;
      const executive = isExecutiveOrganizationRole(membership?.role);
      if (!executive && !isCanonicalFounderDemoTenant(process.env, (await headers()).get("host"), true, tenant)) return false;
      const scope = canonicalTenantTarget(request);
      if (!scope) return false;
      const role = await supabase.rpc("current_organization_role", {target_organization_id: organizationId});
      if (role.error) throw role.error;
      if (executive) {
        if (role.data !== membership?.role) return false;
      } else {
        const resolution = founderDemoTenantResolution(role.data, organizationId, membership);
        if (resolution === "unavailable") throw new Error("CANONICAL_TENANT_ROLE_UNAVAILABLE");
        if (resolution === "denied") return false;
      }
      const result = await supabase.rpc("p6one_authorization_decision" as never, {
        p_organization_id: organizationId, p_module_key: scope.module, p_permission_key: scope.permission,
        p_scope_key: scope.scope, p_scope_id: scope.objectId,
      } as never);
      if (result.error) throw result.error;
      const decision = executive ? canonicalOrganizationDecision(result.data)?.allowed ?? null : founderDemoTenantPermission(result.data);
      if (decision === null) throw new Error("CANONICAL_TENANT_DECISION_UNAVAILABLE");
      return decision;
    },
    async getFinanceOverviewDelegation(organizationId) {
      if (!tenant || tenant.id !== organizationId || membership?.role !== "finance_director"
        || cookieStore.has(ROLE_SIMULATION_COOKIE)) return "none";
      const result = await supabase.rpc("p6one_authorization_decision" as never, {
        p_organization_id: organizationId, p_module_key: "finance", p_permission_key: "READ",
        p_scope_key: "finance.overview", p_scope_id: organizationId,
      } as never);
      if (result.error) throw result.error;
      const decision = canonicalOrganizationDecision(result.data);
      if (!decision) throw new Error("CANONICAL_TENANT_DECISION_UNAVAILABLE");
      if (decision.allowed && decision.source === "exact_delegation") return "allow";
      if (!decision.allowed && (decision.source === "explicit_deny" || decision.source === "consumer_guard")) return "deny";
      return "none";
    },
    async getGrants(organizationId, userId) {
      const { data: employee } = await supabase.from("hr_employees").select("id")
        .eq("organization_id", organizationId).eq("user_id", userId).maybeSingle();
      const identityFilter = employee?.id
        ? `user_id.eq.${userId},employee_id.eq.${employee.id}` : `user_id.eq.${userId}`;
      const optional = [...optionalLegacyGrantFields];
      for (;;) {
        const { data, error } = await supabase.from("platform_access_grants").select([...grantFields, ...optional].join(","))
          .eq("organization_id", organizationId).or(identityFilter);
        if (!error) {
          const rows: unknown = data ?? [];
          if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== "object" || Array.isArray(row))) {
            throw new Error("INVALID_PLATFORM_GRANTS_PROJECTION");
          }
          return rows.map(row => toGrant(row as LooseRow));
        }
        const absent = error.code === "42703" ? optional.findIndex(field =>
          error.message === `column platform_access_grants.${field} does not exist`) : -1;
        if (absent < 0) throw error;
        optional.splice(absent, 1);
      }
    },
    async getCanonicalProjectRead(organizationId, projectId) {
      const result = await supabase.rpc("p6one_authorize" as never, {
        p_organization_id: organizationId, p_module_key: "projects", p_permission_key: "READ",
        p_scope_key: "project", p_scope_id: projectId,
      } as never);
      if (result.error) throw result.error;
      return result.data === true;
    },
    async resourceBelongsToOrganization(input) {
      return commerceDetailResourceBelongs(input.type, async (table, documentType) => {
        let query = supabase.from(table).select("id")
          .eq("id", input.id).eq("organization_id", input.organizationId);
        if (documentType) query = query.eq("document_type", documentType);
        const { data, error } = await query.maybeSingle();
        if (error) throw error;
        return Boolean(data);
      });
    },
    audit: emitServerAudit,
  });
  let simulation: { organizationId: string; role: string; sessionId: string } | null = null;
  if (simulationToken) {
    const { data, error } = await supabase.rpc(
      "resolve_platform_role_simulation" as never,
      { session_token: simulationToken } as never,
    );
    const row = (Array.isArray(data) ? data[0] : data) as unknown as {
      organization_id?: string;
      simulated_role?: string;
      session_id?: string;
    } | null;
    if (!error && row?.organization_id && row.simulated_role && row.session_id) {
      simulation = { organizationId: row.organization_id, role: row.simulated_role, sessionId: row.session_id };
    }
  }
  return guard(request, { simulation });
}

export type { AuthorizationDecision, OrganizationAccessRequest, OrganizationAction, OrganizationModule, OrganizationRole } from "./requireOrganizationAccessCore";
export { OrganizationAuthorizationError } from "./requireOrganizationAccessCore";
