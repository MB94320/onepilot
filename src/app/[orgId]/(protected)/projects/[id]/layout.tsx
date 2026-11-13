import { guardOrganizationRoute } from "@/lib/server/authorization/guardOrganizationRoute";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";

export default async function ProjectDetailSecurityLayout({ children, params }: { children: React.ReactNode; params: Promise<{ orgId: string; id: string }> }) {
  const { orgId, id } = await params;
  await guardOrganizationRoute({ orgId, ...PILOT_ROUTE_POLICIES.projectDetail, resource: { type: "project", id } });
  return children;
}
