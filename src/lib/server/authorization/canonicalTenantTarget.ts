import type { OrganizationAccessRequest } from "./requireOrganizationAccessCore.ts";

export function canonicalTenantModule({module,submodule}: Pick<OrganizationAccessRequest,"module"|"submodule">) {
  return module === "hr" ? "resources"
    : module === "workspace" && submodule === "administration" ? "admin"
      : module;
}

export function canonicalOrganizationDecision(value:unknown):{allowed:boolean;source:string}|null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const {allowed,code,source}=value as Record<string,unknown>;
  if (typeof allowed!=="boolean" || typeof source!=="string" || !source.trim() || typeof code!=="string"
    || (allowed ? code!=="ALLOW" : code==="ALLOW")) return null;
  return {allowed,source};
}

/** Decode the restriction only. A compatible response never grants a right. */
export function canonicalInvitationModuleVeto(value: unknown): boolean | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const {allowed, code, source} = value as Record<string, unknown>;
  if (typeof allowed !== "boolean" || typeof source !== "string" || !source.trim()) return null;
  if (source === "invitation_module_ceiling") return allowed === false && code === "GRANT_DENIED" ? true : null;
  if (allowed) return code === "ALLOW" ? false : null;
  if (code === "FORBIDDEN") return source === "identity" ? true : null;
  return code === "GRANT_DENIED" || code === "ENTITLEMENT_DENIED" || code === "ROLE_DENIED" || code === "TENANT_DENIED" ? false : null;
}

/** Exact mapping from the legacy route vocabulary to the canonical contract. */
export function canonicalTenantTarget(request: OrganizationAccessRequest) {
  const permission = {
    view: "READ", create: "WRITE", edit: "WRITE", archive: "WRITE", validate: "VALIDATE",
    export: "EXPORT", admin: "ADMIN", share: "SHARE", reject: null, cancel: null,
  }[request.action];
  if (!permission) return null;

  const moduleKey = canonicalTenantModule(request);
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
