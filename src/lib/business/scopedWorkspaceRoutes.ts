/** Exact destinations with an independent, server-enforced READ path. */
export const scopedWorkspaceRoutes = {
  skills: { module: "resources", path: "/rh/competences", scope: "resources.skills", permission: "READ" },
  planning: { module: "projects", path: "/projects/gantt", scope: "projects.planning", permission: "READ" },
  staffing: { module: "projects", path: "/projects/staffing", scope: "resources.staffing", permission: "READ" },
  absences: { module: "projects", path: "/projects/staffing", scope: "resources.absences", permission: "READ" },
  accessSharing: { module: "pilotage", path: "/pilotage/acces-partage", scope: "accès & partage", permission: "READ" },
  audit: { module: "admin", path: "/admin/audit", scope: "admin.audit", permission: "READ" },
} as const;
