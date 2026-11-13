import GoldenProjectReference from "@/components/golden/GoldenProjectPage";
import { guardOrganizationRoute } from "@/lib/server/authorization/guardOrganizationRoute";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";
import { getGoldenCapabilities } from "@/lib/server/authorization/goldenCapabilities";

export default async function GoldenPageReference({ params }: Readonly<{ params: Promise<{ orgId: string }> }>) {
  const { orgId } = await params;
  await guardOrganizationRoute({ orgId, ...PILOT_ROUTE_POLICIES.projectDetail });
  const capabilities = await getGoldenCapabilities(orgId);
  return <GoldenProjectReference params={params} reference {...capabilities} />;
}
