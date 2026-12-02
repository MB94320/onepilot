import { redirect } from "next/navigation";
import { P6ModuleDenied } from "@/components/p6/P6ModuleDenied";
import { OrganizationAuthorizationError, requireOrganizationAccess } from "@/lib/server/authorization/requireOrganizationAccess";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";
import { createClient } from "@/lib/supabase/server";

export default async function AccessSharingSecurityLayout({ children, params }: { children: React.ReactNode; params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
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
  const assurance = await createClient().then(db => db.auth.mfa.getAuthenticatorAssuranceLevel()).catch(() => null);
  if (!assurance || assurance.error || !assurance.data) return <P6ModuleDenied orgId={orgId} reason="unavailable" />;
  if (assurance.data.currentLevel !== "aal2") return <P6ModuleDenied orgId={orgId} reason="assurance" />;
  return children;
}
