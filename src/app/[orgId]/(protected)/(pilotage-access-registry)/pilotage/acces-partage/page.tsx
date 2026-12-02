import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import PlatformAccessPage from "@/components/access/PlatformAccessPage";
import { P6ModuleDenied } from "@/components/p6/P6ModuleDenied";
import {
  OrganizationAuthorizationError, requireOrganizationAccess, ROLE_SIMULATION_COOKIE,
} from "@/lib/server/authorization/requireOrganizationAccess";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";
import { getUiContext } from "@/lib/server/auth/uiContext";
import { createClient } from "@/lib/supabase/server";

export default async function AccessSharingPage({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  let context: Awaited<ReturnType<typeof getUiContext>>;
  try {
    context = await getUiContext(orgId);
  } catch (error) {
    if (error instanceof Error && error.message === "TENANT_DENIED") redirect("/access-denied?code=TENANT_DENIED");
    return <P6ModuleDenied orgId={orgId} reason="unavailable" />;
  }
  if (!context) redirect("/login");
  const tenant = context.tenants.find(value => value.id === orgId || value.slug === orgId);
  if (!tenant) redirect("/access-denied?code=TENANT_DENIED");

  const db = await createClient();
  const assurance = await db.auth.mfa.getAuthenticatorAssuranceLevel().catch(() => null);
  if (!assurance || assurance.error || !assurance.data) return <P6ModuleDenied orgId={orgId} reason="unavailable" />;
  if (assurance.data.currentLevel !== "aal2") return <P6ModuleDenied orgId={orgId} reason="assurance" />;

  if (context.allowedModules.includes("pilotage")) {
    try {
      await requireOrganizationAccess({ orgId, ...PILOT_ROUTE_POLICIES.accessRegistry });
    } catch (error) {
      if (!(error instanceof OrganizationAuthorizationError) || error.status === 503) {
        return <P6ModuleDenied orgId={orgId} reason="unavailable" />;
      }
      if (error.code === "NO_SESSION") redirect("/login");
      if (error.code === "ORGANIZATION_NOT_FOUND") redirect("/access-denied?code=TENANT_DENIED");
      return <P6ModuleDenied orgId={orgId} reason={error.code === "ROLE_PREVIEW_NOT_AUTHORITY" ? "role-preview" : "missing-right"} />;
    }
    return <PlatformAccessPage params={params} />;
  }

  if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) return <P6ModuleDenied orgId={orgId} reason="role-preview" />;
  const delegated = await db.rpc("p6_pilotage_access_registry_delegated" as never, {
    p_organization_id: tenant.id,
  } as never).then(value => value, () => null);
  if (!delegated || delegated.error || typeof delegated.data !== "boolean") {
    return <P6ModuleDenied orgId={orgId} reason="unavailable" />;
  }
  if (!delegated.data) return <P6ModuleDenied orgId={orgId} reason="missing-right" />;
  return <PlatformAccessPage params={params} delegated />;
}
