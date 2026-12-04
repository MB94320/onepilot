import "server-only";

import { cookies } from "next/headers";
import {
  OrganizationAuthorizationError, requireOrganizationAccess, ROLE_SIMULATION_COOKIE,
} from "@/lib/server/authorization/requireOrganizationAccess";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";
import { canonicalInvitationModuleVeto } from "./canonicalTenantTarget";
import { AccessRegistryReadError, readPilotageOwnRegistry } from "@/lib/pilotage/accessRegistryRead";
import { createClient } from "@/lib/supabase/server";

type PilotageRegistryAccess =
  | "standard" | "delegated" | "assurance" | "role-preview" | "missing-right" | "unavailable" | "no-session" | "tenant-denied";

/** Navigation is advisory. The page calls the same guard afresh before reading the register. */
export async function pilotageRegistryAccess({
  organizationId, hasPilotageRead,
}: {
  organizationId: string; hasPilotageRead: boolean;
}): Promise<PilotageRegistryAccess> {
  try {
    const db = await createClient();
    const assurance = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance.error || !assurance.data) return "unavailable";
    if (assurance.data.currentLevel !== "aal2") return "assurance";
    if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) return "role-preview";

    let standard = false;
    if (hasPilotageRead) {
      try {
        await requireOrganizationAccess({ orgId: organizationId, ...PILOT_ROUTE_POLICIES.accessRegistry });
        standard = true;
      } catch (error) {
        if (!(error instanceof OrganizationAuthorizationError) ||
            (error.code !== "ROLE_DENIED" && error.code !== "GRANT_DENIED")) throw error;
      }
    }

    // The tenant lookup needs this ID as well to include both unbound and
    // organization-bound denials. The personal RPC checks all three itself.
    const scopes = standard ? ["tenant", PILOT_ROUTE_POLICIES.accessRegistry.submodule, "pilotage.access_sharing"]
      : ["pilotage.access_sharing"];
    const results = await Promise.all(scopes.map(scope => db.rpc("p6one_authorization_decision" as never, {
      p_organization_id: organizationId, p_module_key: "pilotage", p_permission_key: "READ",
      p_scope_key: scope, p_scope_id: organizationId,
    } as never)));
    let standardCovered = true;
    for (const { data, error: decisionError } of results) {
      const veto = canonicalInvitationModuleVeto(data);
      if (decisionError || veto === null) return "unavailable";
      if (veto) return "missing-right";
      const decision = data as { allowed: boolean; code: string; source: string };
      if (decision.source === "explicit_deny") {
        return !decision.allowed && decision.code === "GRANT_DENIED" ? "missing-right" : "unavailable";
      }
      if (!(decision.allowed || (decision.code === "GRANT_DENIED" && decision.source === "scope"))) {
        standardCovered = false;
      }
    }
    // The ordinary resolver checks rules before reporting a missing grant.
    // The standard Founder guard already checks denials through the registered
    // route alias. An early ROLE_DENIED cannot establish either of these facts.
    // The self-service guard checks denials independently of the role.
    if (standard && standardCovered) return "standard";

    // The deployed self-service RPC uses zero to check authority without reading rows.
    const delegated = await db.rpc("p6_pilotage_access_registry_self_service" as never, {
      p_tenant: organizationId, p_limit: 0,
    } as never);
    readPilotageOwnRegistry(delegated, organizationId, 0);
    return "delegated";
  } catch (error) {
    if (error instanceof AccessRegistryReadError) {
      return error.reason === "permission" ? "missing-right" : error.reason === "session" ? "no-session" : "unavailable";
    }
    if (!(error instanceof OrganizationAuthorizationError) || error.status === 503) return "unavailable";
    if (error.code === "NO_SESSION") return "no-session";
    if (error.code === "ORGANIZATION_NOT_FOUND") return "tenant-denied";
    return error.code === "ROLE_PREVIEW_NOT_AUTHORITY" ? "role-preview" : "missing-right";
  }
}
