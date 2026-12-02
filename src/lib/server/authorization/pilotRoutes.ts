import type { OrganizationAccessRequest } from "./requireOrganizationAccessCore";
type PilotPolicy = Omit<OrganizationAccessRequest, "orgId" | "resource">;

export const PILOT_ROUTE_POLICIES = {
  administration: { module: "workspace", submodule: "administration", action: "admin", allowedRoles: ["owner", "admin"], authorizeMembershipRoles: true },
  accessSharing: { module: "pilotage", submodule: "accès & partage", action: "share", allowedRoles: ["owner", "admin", "direction"], authorizeMembershipRoles: true },
  accessRegistry: {
    module: "pilotage", submodule: "accès & partage", action: "view", allowedRoles: ["owner", "admin", "direction"],
    authorizeMembershipRoles: true, requireMembership: true, allowPlatformSuperadmin: false,
    allowExternalGrantOnlyMembership: true, allowRoleSimulation: false,
  },
  presaleDetail: { module: "commerce", submodule: "avant-vente", action: "edit", allowedRoles: ["owner", "admin", "direction", "project_director", "project_manager"], authorizeMembershipRoles: true },
  orderDetail: { module: "commerce", submodule: "commandes", action: "edit", allowedRoles: ["owner", "admin", "direction", "project_director", "project_manager"], authorizeMembershipRoles: true },
  projectDetail: { module: "projects", submodule: "portefeuille projets", action: "view", allowedRoles: ["owner", "admin", "direction", "project_director", "project_manager", "manager"], authorizeMembershipRoles: true },
  hrRead: { module: "hr", submodule: "temps & activités", action: "view", allowedRoles: ["owner", "admin", "direction", "rh", "manager", "member", "reader"], authorizeMembershipRoles: true },
  hrMutation: { module: "hr", submodule: "ressources", action: "edit", allowedRoles: ["owner", "admin", "direction", "rh"], authorizeMembershipRoles: true },
  hrValidation: { module: "hr", submodule: "absences & congés", action: "validate", allowedRoles: ["owner", "admin", "direction", "rh", "manager"], authorizeMembershipRoles: true },
} as const satisfies Record<string, PilotPolicy>;
