import { guardOrganizationRoute } from "@/lib/server/authorization/guardOrganizationRoute";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";

export default async function AccessSharingSecurityLayout({ children, params }: { children: React.ReactNode; params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  await guardOrganizationRoute({ orgId, ...PILOT_ROUTE_POLICIES.accessSharing });
  return children;
}
