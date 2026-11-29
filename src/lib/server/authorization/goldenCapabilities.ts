import "server-only";
import { requireOrganizationAccess } from "./requireOrganizationAccess";
import { PILOT_ROUTE_POLICIES } from "./pilotRoutes";
import { requireProjectEditAccess } from "./projectEditAccess";
/** Reevaluate the existing export decision at the point of use. */
export async function requireGoldenProjectExport(orgId: string) {
  await requireOrganizationAccess({
    orgId,
    ...PILOT_ROUTE_POLICIES.projectDetail,
    action: "export",
    authorizeMembershipRoles: true,
  });
}

/** Optional UI capabilities fail closed; edit resolves the existing canonical WRITE. */
export async function getGoldenCapabilities(orgId: string) {
  async function allowed(action: "export" | "edit" | "archive") {
    try {
      if (action === "export") await requireGoldenProjectExport(orgId);
      else if (action === "edit") await requireProjectEditAccess(orgId);
      else await requireOrganizationAccess({
        orgId,
        ...PILOT_ROUTE_POLICIES.projectDetail,
        action,
        authorizeMembershipRoles: false,
        requireMembership: true,
      });
      return true;
    } catch { return false; }
  }
  const [canExport, canManage, canArchive] = await Promise.all([
    allowed("export"), allowed("edit"), allowed("archive"),
  ]);
  return { canExport, canManage, canArchive };
}
