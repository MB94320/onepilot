import { redirect } from "next/navigation";
import { P6ModuleDenied } from "@/components/p6/P6ModuleDenied";
import { P6EmptyState } from "@/components/p6/P6Primitives";
import { OrganizationAuthorizationError, requireOrganizationAccess } from "@/lib/server/authorization/requireOrganizationAccess";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";

export default async function ProjectDetailSecurityLayout({ children, params }: { children: React.ReactNode; params: Promise<{ orgId: string; id: string }> }) {
  const { orgId, id } = await params;
  try {
    await requireOrganizationAccess({ orgId, ...PILOT_ROUTE_POLICIES.projectDetail, resource: { type: "project", id } });
  } catch (error) {
    if (error instanceof OrganizationAuthorizationError) {
      if (error.code === "NO_SESSION") redirect("/login");
      if (error.status === 403 || error.status === 404) return <P6ModuleDenied orgId={orgId} />;
    }

    return <P6EmptyState title="Vérification des accès indisponible" description="Rechargez la page pour réessayer." />;
  }
  return children;
}
