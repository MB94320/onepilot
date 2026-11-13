import "server-only";
import { requireOrganizationAccess } from "./requireOrganizationAccess";
import { PILOT_ROUTE_POLICIES } from "./pilotRoutes";
import { requireProjectEditAccess } from "./projectEditAccess";
/** Optional UI capabilities fail closed; edit resolves the existing canonical WRITE. */
export async function getGoldenCapabilities(orgId: string) {
  async function allowed(action: "export" | "edit" | "archive") {
    try {
      if (action === "edit") { await requireProjectEditAccess(orgId); return true; }
      await requireOrganizationAccess({
        orgId,
        ...PILOT_ROUTE_POLICIES.projectDetail,
        action,
        // Export is a read-derived capability for the same trusted project
        // membership roles. Explicit deny still wins inside the server guard.
        // Archive remains grant-gated; edit was resolved above against canonical WRITE.
        authorizeMembershipRoles: action === "export",
        requireMembership: action !== "export",
      });
      return true;
    } catch { return false; }
  }
  const [canExport, canManage, canArchive] = await Promise.all([
    allowed("export"), allowed("edit"), allowed("archive"),
  ]);
  return { canExport, canManage, canArchive };
}
