import { P6ExportPolicyProvider } from "@/components/p6/P6ExportPolicy";
import ProjectManagementPage from "@/components/projects/ProjectManagementPage";
import { getGoldenCapabilities, requireGoldenProjectExport } from "@/lib/server/authorization/goldenCapabilities";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";
import { requireOrganizationAccess } from "@/lib/server/authorization/requireOrganizationAccess";
import { getUiContext } from "@/lib/server/auth/uiContext";

async function requireSameOrganization(orgId: string, organizationId: string | undefined) {
  const fresh = await getUiContext(orgId);
  const tenant = fresh?.tenants.find(({ id, slug }) => id === orgId || slug === orgId);
  if (!organizationId || tenant?.id !== organizationId || !fresh?.allowedModules.includes("projects")) {
    throw new Error("PROJECT_PERFORMANCE_AUTHORITY_DENIED");
  }
  return organizationId;
}

export default async function ProjectPerformancePage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;
  const capabilities = await getGoldenCapabilities(orgId);
  const context = await getUiContext(orgId);
  const organizationId = context?.tenants.find(({ id, slug }) => id === orgId || slug === orgId)?.id;
  async function authorizeExport() {
    "use server";
    await requireGoldenProjectExport(await requireSameOrganization(orgId, organizationId));
  }
  async function authorizeCopy() {
    "use server";
    await requireOrganizationAccess({ orgId: await requireSameOrganization(orgId, organizationId), ...PILOT_ROUTE_POLICIES.projectDetail });
  }
  const canExport = Boolean(organizationId && capabilities.canExport);
  return (
    <P6ExportPolicyProvider value={{ allowed: canExport, authorize: authorizeExport, copy: { allowed: Boolean(organizationId), authorize: authorizeCopy } }}>
      <ProjectManagementPage params={params} mode="performance" {...capabilities} canExport={canExport} />
    </P6ExportPolicyProvider>
  );
}
