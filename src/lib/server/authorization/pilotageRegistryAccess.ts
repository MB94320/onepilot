import "server-only";

import { cookies } from "next/headers";
import {
  OrganizationAuthorizationError, requireOrganizationAccess, ROLE_SIMULATION_COOKIE,
} from "@/lib/server/authorization/requireOrganizationAccess";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";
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

    if (hasPilotageRead) {
      await requireOrganizationAccess({ orgId: organizationId, ...PILOT_ROUTE_POLICIES.accessRegistry });
      return "standard";
    }

    if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) return "role-preview";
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
