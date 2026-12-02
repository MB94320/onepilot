import type { OrganizationAccessRequest } from "./requireOrganizationAccessCore.ts";

/** Exact mapping from the legacy route vocabulary to the canonical contract. */
export function canonicalTenantTarget(request: OrganizationAccessRequest) {
  const permission = {
    view: "READ", create: "WRITE", edit: "WRITE", archive: "WRITE", validate: "VALIDATE",
    export: "EXPORT", admin: "ADMIN", share: "SHARE", reject: null, cancel: null,
  }[request.action];
  if (!permission) return null;

  const moduleKey = request.module === "hr" ? "resources"
    : request.module === "workspace" && request.submodule === "administration" ? "admin"
      : request.module;
  if (moduleKey === "workspace") return null;
  const resource = request.resource;
  if (!resource) {
    if (request.submodule === "tenant") return null;
    return {module: moduleKey, permission, scope: request.submodule || "tenant", objectId: null};
  }
  if (resource.type === "project" && moduleKey === "projects" && request.submodule === "portefeuille projets") {
    return {module: moduleKey, permission, scope: request.submodule, objectId: resource.id};
  }
  if (resource.type === "order" && moduleKey === "commerce" && request.submodule === "commandes") {
    return {module: moduleKey, permission, scope: request.submodule, objectId: resource.id};
  }
  if (resource.type === "presale_offer" && moduleKey === "commerce" && request.submodule === "avant-vente") {
    return {module: moduleKey, permission, scope: request.submodule, objectId: resource.id};
  }
  return null;
}
