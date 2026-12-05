import { canonicalOrganizationDecision } from "../../src/lib/server/authorization/canonicalTenantTarget.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { PILOT_ROUTE_POLICIES } from "../../src/lib/server/authorization/pilotRoutes.ts";
import { canonicalInvitationModuleVeto, canonicalTenantModule, canonicalTenantTarget } from "../../src/lib/server/authorization/canonicalTenantTarget.ts";
import {
  createOrganizationAccessGuard,
  OrganizationAuthorizationError,
  type AuthorizationPort,
  type AuthorizationReason,
  type PlatformAccessGrant,
} from "../../src/lib/server/authorization/requireOrganizationAccessCore.ts";

const NOW = new Date("2026-08-27T10:00:00.000Z");
const baseGrant: PlatformAccessGrant = {
  effect: "allow", moduleKey: "projects", submoduleKeys: ["planning"], actionKeys: ["view"], status: "active",
  accessLevel: "view",
  startsAt: "2026-01-01T00:00:00.000Z", endsAt: "2027-01-01T00:00:00.000Z",
};
const baseRequest = { orgId: "tenant-a", module: "projects", submodule: "planning", action: "view" } as const;

function makePort(overrides: Partial<AuthorizationPort> = {}) {
  const audits: Parameters<AuthorizationPort["audit"]>[0][] = [];
  const port: AuthorizationPort = {
    getInvitationModuleVeto: async () => false,
    getVerifiedUser: async () => ({ id: "user-a" }),
    resolveOrganizationId: async (reference) => reference === "tenant-a" ? "org-a" : reference === "tenant-b" ? "org-b" : null,
    getMembership: async (organizationId) => organizationId === "org-a" ? { role: "manager", status: "active" } : null,
    getPlatformSuperadmin: async () => null,
    getGrants: async () => [baseGrant],
    resourceBelongsToOrganization: async ({ organizationId, id }) => organizationId === "org-a" && id === "resource-a",
    audit: async (event) => { audits.push(event); },
    now: () => NOW,
    ...overrides,
  };
  return { port, audits };
}

async function expectError(promise: Promise<unknown>, code: AuthorizationReason, status: number) {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof OrganizationAuthorizationError);
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    return true;
  });
}

test("refuse sans session", async () => {
  const { port } = makePort({ getVerifiedUser: async () => null });
  await expectError(createOrganizationAccessGuard(port)(baseRequest), "NO_SESSION", 401);
});

test("refuse une organisation inconnue", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, orgId: "missing" }), "ORGANIZATION_NOT_FOUND", 404);
});

test("refuse un membership absent et le cross-tenant A vers B", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, orgId: "tenant-b" }), "NO_MEMBERSHIP", 403);
});

test("autorise un membership actif avec allow explicite", async () => {
  const { port, audits } = makePort();
  const decision = await createOrganizationAccessGuard(port)(baseRequest);
  assert.equal(decision.organizationId, "org-a");
  assert.equal(decision.decisionSource, "grant");
  assert.equal(audits.at(-1)?.decision, "allow");
});

test("le veto du périmètre d’invitation précède autorisation par rôle et habilitation directe", async () => {
  const checks: Array<Parameters<AuthorizationPort["getInvitationModuleVeto"]>> = [];
  const { port, audits } = makePort({
    getInvitationModuleVeto: async (...args) => { checks.push(args); return args[1].module === "finance"; },
    getGrants: async () => [baseGrant, { ...baseGrant, moduleKey: "finance" }],
  });
  const access = createOrganizationAccessGuard(port);
  const request = { ...baseRequest, module: "finance" as const };
  await expectError(access(request), "GRANT_DENIED", 403);
  await expectError(access({ ...request, allowedRoles: ["manager"], authorizeMembershipRoles: true }), "GRANT_DENIED", 403);
  assert.equal((await access(baseRequest)).decisionSource, "grant");
  await expectError(access({ ...request, orgId: "tenant-b" }), "NO_MEMBERSHIP", 403);
  await expectError(access({ ...request, resource: { type: "project", id: "resource-b" } }), "RESOURCE_TENANT_MISMATCH", 404);
  assert.deepEqual(checks, [
    ["org-a", { module: "finance", submodule: "planning" }],
    ["org-a", { module: "finance", submodule: "planning" }],
    ["org-a", { module: "projects", submodule: "planning" }],
  ]);
  assert.equal(audits[0].reason, "GRANT_DENIED");
});

test("un contrôle du plafond indisponible bloque l’autorisation malgré une habilitation directe", async () => {
  const { port, audits } = makePort({ getInvitationModuleVeto: async () => { throw new Error("CANONICAL_TENANT_DECISION_UNAVAILABLE"); } });
  const access = createOrganizationAccessGuard(port);
  await expectError(access(baseRequest), "AUTHORIZATION_BACKEND_ERROR", 503);
  assert.deepEqual(audits.map(({decision,reason}) => [decision,reason]), [["deny","AUTHORIZATION_BACKEND_ERROR"]]);
});

test("les décisions canoniques exactes ne déclenchent pas une seconde lecture du plafond", async () => {
  const calls: string[] = [];
  const { port } = makePort({
    getGrants: async () => [],
    getInvitationModuleVeto: async () => { calls.push("duplicate"); throw new Error("UNEXPECTED_VETO_READ"); },
  });
  const founder = createOrganizationAccessGuard({ ...port,
    getMembership: async () => ({ role: "admin", status: "active" }),
    getPlatformSuperadmin: async () => ({ status: "active" }),
    getCanonicalTenantDecision: async (_organization, request) => { calls.push(request.module); return request.module === "projects"; },
  });
  assert.equal((await founder(baseRequest)).decisionSource, "canonical_tenant");
  await expectError(founder({ ...baseRequest, module: "finance" }), "GRANT_DENIED", 403);
  const project = createOrganizationAccessGuard({ ...port,
    getCanonicalProjectRead: async (_organization, id) => { calls.push(id); return true; },
  });
  assert.equal((await project({ ...baseRequest, submodule: "portefeuille projets", resource: { type: "project", id: "resource-a" } })).decisionSource, "canonical_tenant");
  await expectError(project(baseRequest), "GRANT_DENIED", 403);
  assert.deepEqual(calls, ["projects", "finance", "resource-a"]);
});

test("l’aperçu d’un rôle conserve le veto attaché à l’acteur réel dans le tenant", async () => {
  const { port } = makePort({
    getPlatformSuperadmin: async () => ({ status: "active" }),
    getInvitationModuleVeto: async () => true,
  });
  const access = createOrganizationAccessGuard(port);
  await expectError(access({ ...baseRequest, allowedRoles: ["owner"], authorizeMembershipRoles: true }, {
    simulation: { organizationId: "org-a", role: "owner", sessionId: "preview-a" },
  }), "GRANT_DENIED", 403);
});

test("le contrat canonique détecte le veto sans exposer de détail d’adhésion", () => {
  assert.equal(canonicalTenantModule({module: "hr", submodule: "temps & activités"}), "resources");
  assert.equal(canonicalTenantModule({module: "workspace", submodule: "administration"}), "admin");
  assert.equal(canonicalTenantModule({module: "workspace", submodule: "support"}), "workspace");
  assert.equal(canonicalInvitationModuleVeto({allowed: false, code: "GRANT_DENIED", source: "invitation_module_ceiling"}), true);
  assert.equal(canonicalInvitationModuleVeto({allowed: false, code: "ROLE_DENIED", source: "role"}), false);
  assert.equal(canonicalInvitationModuleVeto({allowed: false, code: "GRANT_DENIED", source: "explicit_deny"}), false);
  assert.equal(canonicalInvitationModuleVeto({allowed: true, code: "ALLOW", source: "additional_project_role"}), false);
  assert.equal(canonicalInvitationModuleVeto({allowed: false, code: "FORBIDDEN", source: "identity"}), true);
  assert.equal(canonicalInvitationModuleVeto({allowed: true, code: "ALLOW", source: "invitation_module_ceiling"}), null);
  assert.equal(canonicalInvitationModuleVeto({allowed: false, code: "ERROR", source: "invalid"}), null);
  assert.equal(canonicalInvitationModuleVeto(null), null);
});

test("refuse un membership suspendu", async () => {
  const { port } = makePort({ getMembership: async () => ({ role: "manager", status: "suspended" }) });
  await expectError(createOrganizationAccessGuard(port)(baseRequest), "MEMBERSHIP_INACTIVE", 403);
});

test("un Founder vérifié avec le rôle tenant external peut lire un projet dans son organisation", async () => {
  const { port } = makePort({
    getMembership: async () => ({ role: "external", status: "active" }),
    getPlatformSuperadmin: async () => ({ status: "active" }),
  });
  const guard = createOrganizationAccessGuard(port);
  const overview = { orgId: baseRequest.orgId, ...PILOT_ROUTE_POLICIES.projectDetail };
  const request = { ...overview, resource: { type: "project", id: "resource-a" } } as const;
  assert.equal((await guard(request)).decisionSource, "platform_superadmin");
  assert.equal((await guard(overview)).role, null);
  await expectError(guard(baseRequest), "INVALID_ROLE", 403);
  await expectError(guard({ ...request, orgId: "tenant-b" }), "RESOURCE_TENANT_MISMATCH", 404);
  await expectError(guard({ ...request, action: "edit" }), "INVALID_ROLE", 403);
  await expectError(guard({ ...request, action: "export" }), "INVALID_ROLE", 403);
  await expectError(guard({ ...request, requireMembership: true }), "INVALID_ROLE", 403);
  await expectError(guard(request, { simulation: { organizationId: "org-a", role: "manager", sessionId: "simulation-a" } }), "INVALID_ROLE", 403);
  await expectError(createOrganizationAccessGuard({ ...port, getPlatformSuperadmin: async () => null })(request), "INVALID_ROLE", 403);
});

test("le Cockpit vérifie la politique Projet pour manager, chef de projet et lecteur", async () => {
  const request = {
    orgId: "tenant-a",
    ...PILOT_ROUTE_POLICIES.projectDetail,
    resource: { type: "project", id: "resource-a" },
  } as const;
  for (const role of ["manager", "project_manager"]) {
    const { port } = makePort({ getMembership: async () => ({ role, status: "active" }), getGrants: async () => [] });
    assert.equal((await createOrganizationAccessGuard(port)(request)).decisionSource, "membership_role");
  }
  const { port } = makePort({ getMembership: async () => ({ role: "reader", status: "active" }), getGrants: async () => [] });
  await expectError(createOrganizationAccessGuard(port)(request), "GRANT_DENIED", 403);
  const granted = createOrganizationAccessGuard({
    ...port,
    getGrants: async () => [{ ...baseGrant, submoduleKeys: [request.submodule] }],
  });
  assert.equal((await granted(request)).decisionSource, "grant");
  await expectError(granted({ ...request, resource: { type: "project", id: "resource-b" } }), "RESOURCE_TENANT_MISMATCH", 404);
});

test("refuse un rôle insuffisant", async () => {
  const { port } = makePort({ getMembership: async () => ({ role: "member", status: "active" }) });
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, allowedRoles: ["owner", "admin"] }), "ROLE_DENIED", 403);
});

test("refuse un module interdit", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, module: "finance" }), "GRANT_DENIED", 403);
});

test("refuse un sous-module interdit", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, submodule: "performance" }), "GRANT_DENIED", 403);
});

test("refuse une action interdite", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, action: "edit" }), "GRANT_DENIED", 403);
});

test("refuse un grant expiré", async () => {
  const { port } = makePort({ getGrants: async () => [{ ...baseGrant, endsAt: "2026-01-01T00:00:00.000Z" }] });
  await expectError(createOrganizationAccessGuard(port)(baseRequest), "GRANT_EXPIRED", 403);
});

test("le deny explicite gagne sur allow", async () => {
  const { port } = makePort({ getGrants: async () => [baseGrant, { ...baseGrant, effect: "deny" }] });
  await expectError(createOrganizationAccessGuard(port)(baseRequest), "EXPLICIT_DENY", 403);
});

test("permission_matrix réduit un action_key global sans créer de sur-droit", async () => {
  const { port } = makePort({ getGrants: async () => [{
    ...baseGrant,
    actionKeys: ["view", "edit"],
    accessLevel: "edit",
    permissionMatrix: { planning: "view" },
  }] });
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, action: "edit" }), "GRANT_DENIED", 403);
});

test("refuse export sans droit explicite", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, action: "export" }), "GRANT_DENIED", 403);
});

test("refuse share sans droit explicite", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, action: "share" }), "GRANT_DENIED", 403);
});

test("autorise un superadmin de registre actif et audite le bypass", async () => {
  const { port, audits } = makePort({
    getMembership: async () => null,
    getPlatformSuperadmin: async () => ({ status: "active", startsAt: "2026-01-01T00:00:00.000Z", endsAt: "2027-01-01T00:00:00.000Z" }),
    getGrants: async () => [],
  });
  const decision = await createOrganizationAccessGuard(port)(baseRequest);
  assert.equal(decision.platformSuperadmin, true);
  assert.equal(audits.at(-1)?.reason, "PLATFORM_SUPERADMIN");
});

test("refuse un superadmin suspendu ou expiré", async () => {
  const { port } = makePort({
    getMembership: async () => null,
    getPlatformSuperadmin: async () => ({ status: "suspended", endsAt: "2026-01-01T00:00:00.000Z" }),
  });
  await expectError(createOrganizationAccessGuard(port)(baseRequest), "SUPERADMIN_INACTIVE", 403);
});

test("refuse un UUID métier direct appartenant à un autre tenant", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, resource: { type: "project", id: "resource-b" } }), "RESOURCE_TENANT_MISMATCH", 404);
});

test("échoue fermé si l’audit est indisponible", async () => {
  const { port } = makePort({ audit: async () => { throw new Error("audit unavailable"); } });
  await expectError(createOrganizationAccessGuard(port)(baseRequest), "AUDIT_UNAVAILABLE", 503);
});

test("documents: READ grant is not EXPORT, export grant is scoped and explicit deny wins",async()=>{
 const grant:PlatformAccessGrant={...baseGrant,moduleKey:'documents',submoduleKeys:['catalogue'],actionKeys:['view'],accessLevel:'view',canExport:false};
 const read={orgId:'tenant-a',module:'documents',submodule:'catalogue',action:'view'} as const;
 const {port,audits}=makePort({getGrants:async()=>[grant]});
 assert.equal((await createOrganizationAccessGuard(port)(read)).decisionSource,'grant');
 await expectError(createOrganizationAccessGuard(port)({...read,action:'export',authorizeMembershipRoles:false}),'GRANT_DENIED',403);
 const exportGrant={...grant,actionKeys:['export'],canExport:true};
 port.getGrants=async()=>[exportGrant];
 assert.equal((await createOrganizationAccessGuard(port)({...read,action:'export',authorizeMembershipRoles:false})).decisionSource,'grant');
 await expectError(createOrganizationAccessGuard(port)({...read,submodule:'confidentiel',action:'export'}),'GRANT_DENIED',403);
 port.getGrants=async()=>[exportGrant,{...exportGrant,effect:'deny'}];
 await expectError(createOrganizationAccessGuard(port)({...read,action:'export'}),'EXPLICIT_DENY',403);
 assert.equal(audits.at(-1)?.decision,'deny');
});

test("Finance Pulse DEMO permet seulement la lecture du Founder external vérifié", async () => {
  const {port,audits}=makePort({
    getMembership:async()=>({role:"external",status:"active"}),
    getPlatformSuperadmin:async()=>({status:"active"}),
  });
  const guard=createOrganizationAccessGuard(port);
  const read={orgId:"tenant-a",module:"finance",submodule:"finance.overview",action:"view",
    allowDemoExternalFounderFinanceRead:true} as const;
  assert.equal((await guard(read)).decisionSource,"platform_superadmin");
  assert.equal(audits.at(-1)?.decision,"allow");
  await expectError(guard({...read,allowDemoExternalFounderFinanceRead:false}),"INVALID_ROLE",403);
  await expectError(guard({...read,action:"export"}),"INVALID_ROLE",403);
  await expectError(guard({...read,action:"edit"}),"INVALID_ROLE",403);
  await expectError(guard({...read,submodule:"finance.expenses"}),"INVALID_ROLE",403);
  await expectError(guard(read,{simulation:{organizationId:"org-a",role:"manager",sessionId:"s"}}),"INVALID_ROLE",403);
  await expectError(createOrganizationAccessGuard({...port,getPlatformSuperadmin:async()=>null})(read),"INVALID_ROLE",403);
});

test("le registre Pilotage ne transforme ni Founder ni aperçu en droits métier", async () => {
  const request = { orgId: "tenant-a", ...PILOT_ROUTE_POLICIES.accessRegistry } as const;
  const grant = { ...baseGrant, moduleKey: "pilotage", submoduleKeys: [request.submodule] };
  const { port } = makePort({
    getMembership: async (id) => id === "org-a" ? { role: "external", status: "active" } : null,
    getPlatformSuperadmin: async () => ({ status: "active" }),
    getGrants: async () => [],
  });
  const denied = createOrganizationAccessGuard(port);
  await expectError(denied(request), "GRANT_DENIED", 403);
  const delegated = createOrganizationAccessGuard({ ...port, getGrants: async () => [grant] });
  assert.equal((await delegated(request)).decisionSource, "grant");
  await expectError(delegated({ ...request, orgId: "tenant-b" }), "NO_MEMBERSHIP", 403);
  await expectError(delegated(request, {
    simulation: { organizationId: "org-a", role: "owner", sessionId: "preview" },
  }), "ROLE_PREVIEW_NOT_AUTHORITY", 403);
  const sharingAsMember = createOrganizationAccessGuard({
    ...port,
    getMembership: async () => ({ role: "member", status: "active" }),
    getPlatformSuperadmin: async () => null,
    getGrants: async () => [grant],
  });
  await expectError(sharingAsMember({ orgId: "tenant-a", ...PILOT_ROUTE_POLICIES.accessSharing }), "GRANT_DENIED", 403);
});

test("les droits Pilotage réels et les refus explicites restent indépendants des rôles et actions", async () => {
  const request = { orgId: "tenant-a", ...PILOT_ROUTE_POLICIES.accessRegistry } as const;
  const grant = { ...baseGrant, moduleKey: "pilotage", submoduleKeys: [request.submodule] };
  const { port } = makePort({
    getMembership: async () => ({ role: "owner", status: "active" }),
    getGrants: async () => [],
  });
  assert.equal((await createOrganizationAccessGuard(port)(request)).decisionSource, "membership_role");
  const blocked = createOrganizationAccessGuard({ ...port, getGrants: async () => [{ ...grant, effect: "deny" }] });
  await expectError(blocked(request), "EXPLICIT_DENY", 403);
  const reader = { ...port, getMembership: async () => ({ role: "reader", status: "active" }) };
  const expired = createOrganizationAccessGuard({
    ...reader, getGrants: async () => [{ ...grant, endsAt: "2026-01-01T00:00:00.000Z" }],
  });
  await expectError(expired(request), "GRANT_EXPIRED", 403);
  const unrelated = createOrganizationAccessGuard({
    ...reader, getGrants: async () => [{ ...grant, submoduleKeys: ["objectifs"] }],
  });
  await expectError(unrelated(request), "GRANT_DENIED", 403);
});

test("Accès & partage applique le refus du sous-module au droit de lecture hérité", async () => {
  const request = { orgId: "tenant-a", ...PILOT_ROUTE_POLICIES.accessRegistry } as const;
  const moduleRead = { ...baseGrant, moduleKey: request.module, submoduleKeys: [] };
  const restrictRegistry = { ...moduleRead, effect: "deny", submoduleKeys: [request.submodule] } satisfies PlatformAccessGrant;
  let grants: PlatformAccessGrant[] = [moduleRead];
  const { port, audits } = makePort({
    getMembership: async (id) => id === "org-a" ? { role: "reader", status: "active" } : null,
    getGrants: async () => grants,
  });
  const authorize = createOrganizationAccessGuard(port);

  assert.equal((await authorize(request)).decisionSource, "grant");
  grants.push(restrictRegistry);
  await expectError(authorize(request), "EXPLICIT_DENY", 403);
  assert.deepEqual(audits.map(({ submodule, decision, reason }) => ({ submodule, decision, reason })), [
    { submodule: request.submodule, decision: "allow", reason: "ALLOWED" },
    { submodule: request.submodule, decision: "deny", reason: "EXPLICIT_DENY" },
  ]);

  grants = [{ ...moduleRead, submoduleKeys: [request.submodule] }];
  assert.equal((await authorize(request)).decisionSource, "grant");
  await expectError(authorize({ ...request, submodule: "objectifs" }), "GRANT_DENIED", 403);
  await expectError(authorize({ ...request, ...PILOT_ROUTE_POLICIES.accessSharing }), "GRANT_DENIED", 403);
  await expectError(authorize({ ...request, orgId: "tenant-b" }), "NO_MEMBERSHIP", 403);
});

test("le droit d’export documentaire du module conserve le refus explicite sur un périmètre confidentiel", async () => {
  const exportRequest = { orgId: "tenant-a", module: "documents", submodule: "catalogue", action: "export", authorizeMembershipRoles: false } as const;
  const exportGrant = { ...baseGrant, moduleKey: exportRequest.module, submoduleKeys: [], actionKeys: ["export"], canExport: true };
  const confidentialExport = { ...exportGrant, effect: "deny", submoduleKeys: ["confidentiel"] } satisfies PlatformAccessGrant;
  const { port, audits } = makePort({ getGrants: async () => [exportGrant, confidentialExport] });
  const authorize = createOrganizationAccessGuard(port);

  assert.equal((await authorize(exportRequest)).decisionSource, "grant");
  await expectError(authorize({ ...exportRequest, submodule: "confidentiel" }), "EXPLICIT_DENY", 403);
  assert.equal(audits.at(-1)?.submodule, "confidentiel");
});

test("les droits de deux adhésions actives restent séparés au niveau du sous-module", async () => {
  const { port, audits } = makePort({
    getMembership: async () => ({ role: "member", status: "active" }),
    getGrants: async (id) => id === "org-a"
      ? [{ ...baseGrant, submoduleKeys: [] }, { ...baseGrant, effect: "deny", submoduleKeys: ["performance"] }]
      : [{ ...baseGrant, submoduleKeys: ["performance"] }],
  });
  const authorize = createOrganizationAccessGuard(port);
  assert.equal((await authorize(baseRequest)).organizationId, "org-a");
  await expectError(authorize({ ...baseRequest, submodule: "performance" }), "EXPLICIT_DENY", 403);
  await expectError(authorize({ ...baseRequest, orgId: "tenant-b" }), "GRANT_DENIED", 403);
  assert.equal((await authorize({ ...baseRequest, orgId: "tenant-b", submodule: "performance" })).organizationId, "org-b");
  assert.deepEqual(audits.map(({ organizationId, decision }) => [organizationId, decision]), [
    ["org-a", "allow"], ["org-a", "deny"], ["org-b", "deny"], ["org-b", "allow"],
  ]);
});

test("Finance tenant grants come from the exact canonical decision and keep local vetoes", async () => {
  const request = {orgId:"tenant-a", module:"finance", submodule:"finance.margins", action:"edit",
    requireMembership:true, allowPlatformSuperadmin:false} as const;
  const inputs: unknown[] = [];
  const {port,audits} = makePort({
    getMembership:async () => ({role:"admin",status:"active"}),
    getPlatformSuperadmin:async () => ({status:"active"}),
    getCanonicalTenantDecision:async (...args) => {inputs.push(args); return true;},
    getGrants:async () => [],
  });
  const result = await createOrganizationAccessGuard(port)(request);
  assert.deepEqual(inputs,[["org-a",request]]);
  assert.equal(result.decisionSource,"canonical_tenant");
  assert.equal(audits.at(-1)?.platformSuperadmin,false);
  await expectError(createOrganizationAccessGuard({...port,getCanonicalTenantDecision:async()=>false})(request),"GRANT_DENIED",403);
  await expectError(createOrganizationAccessGuard({...port,getCanonicalTenantDecision:async()=>null})(request),"GRANT_DENIED",403);
  await expectError(createOrganizationAccessGuard({...port,getCanonicalTenantDecision:async()=>{throw Error("unavailable");}})(request),"AUTHORIZATION_BACKEND_ERROR",503);
  await expectError(createOrganizationAccessGuard({...port,getMembership:async()=>null})(request),"NO_MEMBERSHIP",403);
  await expectError(createOrganizationAccessGuard({...port,getMembership:async()=>({role:"admin",status:"suspended"})})(request),"MEMBERSHIP_INACTIVE",403);
  await expectError(createOrganizationAccessGuard({...port,getGrants:async()=>[{
    effect:"deny",moduleKey:"finance",submoduleKeys:["finance.margins"],actionKeys:["edit"],accessLevel:"edit",
  }]})(request),"EXPLICIT_DENY",403);
  await expectError(createOrganizationAccessGuard(port)({...request,allowedRoles:["owner"]}),"ROLE_DENIED",403);
  await expectError(createOrganizationAccessGuard({...port,getCanonicalTenantDecision:async()=>null})(
    {...request,allowPlatformSuperadmin:true}),"GRANT_DENIED",403);
});


test("modern canonical veto is terminal across modules and role simulation", async () => {
  const request = { ...baseRequest, action: "view" } as const;
  const {port} = makePort({
    getMembership:async id => id==="org-a" ? ({role:"admin",status:"active"}) : null,
    getPlatformSuperadmin:async () => ({status:"active"}),
    getCanonicalTenantDecision:async () => false,
  });
  const guard = createOrganizationAccessGuard(port);
  await expectError(guard(request),"GRANT_DENIED",403);
  await expectError(guard({...request,orgId:"tenant-b"}),"NO_MEMBERSHIP",403);
  await expectError(guard({...request,authorizeMembershipRoles:true,allowedRoles:["admin"]},
    {simulation:{organizationId:"org-a",role:"admin",sessionId:"sim"}}),"ROLE_PREVIEW_NOT_AUTHORITY",403);
  await expectError(guard({...request,resource:{type:"project",id:"resource-b"}}),"RESOURCE_TENANT_MISMATCH",404);
  assert.equal((await guard({...request,requirePlatformSuperadmin:true})).decisionSource,"platform_superadmin");
});

test("canonical target passes the exact submodule or validated object instead of inheriting module scope", () => {
  assert.deepEqual(canonicalTenantTarget({orgId:"tenant-a",...PILOT_ROUTE_POLICIES.administration}),
    {module:"admin",permission:"ADMIN",scope:"administration",objectId:null});
  assert.deepEqual(canonicalTenantTarget({orgId:"tenant-a",...PILOT_ROUTE_POLICIES.hrRead}),
    {module:"resources",permission:"READ",scope:"temps & activités",objectId:null});
  assert.deepEqual(canonicalTenantTarget({orgId:"tenant-a",...PILOT_ROUTE_POLICIES.projectDetail,
    resource:{type:"project",id:"project-id"}}),{module:"projects",permission:"READ",scope:"portefeuille projets",objectId:"project-id"});
  assert.deepEqual(canonicalTenantTarget({orgId:"tenant-a",...PILOT_ROUTE_POLICIES.orderDetail,
    resource:{type:"order",id:"order-id"}}),{module:"commerce",permission:"WRITE",scope:"commandes",objectId:"order-id"});
  assert.deepEqual(canonicalTenantTarget({orgId:"tenant-a",...PILOT_ROUTE_POLICIES.presaleDetail,
    resource:{type:"presale_offer",id:"quote-id"}}),{module:"commerce",permission:"WRITE",scope:"avant-vente",objectId:"quote-id"});
  assert.deepEqual(canonicalTenantTarget({...baseRequest,submodule:"unregistered"}),
    {module:"projects",permission:"READ",scope:"unregistered",objectId:null});
  assert.equal(canonicalTenantTarget({...baseRequest,submodule:"tenant"}),null);
  assert.equal(canonicalTenantTarget({...baseRequest,action:"reject"}),null);
  assert.equal(canonicalTenantTarget({...baseRequest,resource:{type:"project",id:"project-id"}}),null);
});

test("actual canonical Project READ admits assigned members only on the exact view", async () => {
  const request = {
    orgId: "tenant-a",
    ...PILOT_ROUTE_POLICIES.projectDetail,
    resource: { type: "project", id: "resource-a" },
  } as const;
  const checks: [string, string][] = [];
  const { port } = makePort({
    getMembership: async org => org === "org-a" ? { role: "member", status: "active" } : null,
    getGrants: async () => [],
    getCanonicalProjectRead: async (org, project) => {
      checks.push([org, project]);
      return true;
    },
  });
  const guard = createOrganizationAccessGuard(port);
  assert.equal((await guard(request)).decisionSource, "canonical_tenant");
  await expectError(guard({ ...request, orgId: "tenant-b" }), "NO_MEMBERSHIP", 403);
  await expectError(guard({ ...request, resource: { type: "project", id: "foreign" } }), "RESOURCE_TENANT_MISMATCH", 404);
  await expectError(guard({ ...request, action: "edit" }), "GRANT_DENIED", 403);
  await expectError(guard({ ...request, resource: undefined }), "GRANT_DENIED", 403);
  const denyGuard = createOrganizationAccessGuard({
    ...port,
    getGrants: async () => [{ ...baseGrant, submoduleKeys: [request.submodule], effect: "deny" }],
  });
  await expectError(denyGuard(request), "EXPLICIT_DENY", 403);
  assert.deepEqual(checks, [["org-a", "resource-a"]]);
});

test("an executive role requires the canonical decision and the same exact legacy submodule grant", async () => {
  const request = {orgId:"tenant-a", module:"finance", submodule:"finance.overview", action:"view", authorizeMembershipRoles:false} as const;
  const grant = {...baseGrant,moduleKey:"finance",submoduleKeys:["finance.overview"]};
  const {port} = makePort({
    getMembership:async tenant => tenant==="org-a" ? {role:"finance_director",status:"active"} : null,
    getCanonicalTenantDecision:async (tenant,action) => tenant==="org-a" && action.module==="finance" && action.action==="view",
    getInvitationModuleVeto:async () => { throw Error("The canonical check already applies the invitation ceiling"); },
    getGrants:async () => [grant],
  });
  const result=await createOrganizationAccessGuard(port)(request);
  assert.equal(result.role,"finance_director");
  assert.equal(result.decisionSource,"grant");
  await expectError(createOrganizationAccessGuard(port)({...request,orgId:"tenant-b"}),"NO_MEMBERSHIP",403);
  await expectError(createOrganizationAccessGuard({...port,getGrants:async()=>[]})(request),"GRANT_DENIED",403);
  await expectError(createOrganizationAccessGuard({...port,getCanonicalTenantDecision:async()=>false})(request),"GRANT_DENIED",403);
  await expectError(createOrganizationAccessGuard({...port,getGrants:async()=>[grant,{...grant,effect:"deny"}]})(request),"EXPLICIT_DENY",403);
  await expectError(createOrganizationAccessGuard(port)({...request,action:"edit"}),"GRANT_DENIED",403);
  await expectError(createOrganizationAccessGuard({...port,getPlatformSuperadmin:async()=>({status:"active"})})(request,{
    simulation:{organizationId:"org-a",role:"finance_director",sessionId:"sim"},
  }),"INVALID_ROLE",403);
});


test("the DAF delegation authorizes only Vue financière READ while preserving independent vetoes", async () => {
  const request = {orgId:"tenant-a", module:"finance", submodule:"finance.overview", action:"view", authorizeMembershipRoles:false} as const;
  const {port} = makePort({
    getMembership:async tenant => tenant==="org-a" ? {role:"finance_director",status:"active"} : null,
    getCanonicalTenantDecision:async (tenant, scope) => tenant==="org-a" && scope.submodule===null,
    getGrants:async () => [],
    getFinanceOverviewDelegation:async tenant => tenant==="org-a" ? "allow" : "none",
  });
  assert.equal((await createOrganizationAccessGuard(port)(request)).decisionSource,"canonical_tenant");
  for (const change of [{action:"export" as const},{action:"edit" as const},{submodule:"finance.billing"}]) {
    await expectError(createOrganizationAccessGuard(port)({...request,...change}),"GRANT_DENIED",403);
  }
  await expectError(createOrganizationAccessGuard(port)({...request,orgId:"tenant-b"}),"NO_MEMBERSHIP",403);
  await expectError(createOrganizationAccessGuard({...port,getFinanceOverviewDelegation:async()=>"none"})(request),"GRANT_DENIED",403);
  await expectError(createOrganizationAccessGuard({...port,getFinanceOverviewDelegation:async()=>"deny"})(request),"EXPLICIT_DENY",403);
  await expectError(createOrganizationAccessGuard({...port,getCanonicalTenantDecision:async()=>false})(request),"GRANT_DENIED",403);
  await expectError(createOrganizationAccessGuard({...port,getGrants:async()=>[
    {...baseGrant,moduleKey:"finance",submoduleKeys:["finance.overview"],effect:"deny"},
  ]})(request),"EXPLICIT_DENY",403);
});

test("canonical executive grants accept role and exact delegation sources without treating invalid decisions as allows",()=>{
 assert.deepEqual(canonicalOrganizationDecision({allowed:true,code:"ALLOW",source:"role"}),{allowed:true,source:"role"});
 assert.deepEqual(canonicalOrganizationDecision({allowed:true,code:"ALLOW",source:"exact_delegation"}),{allowed:true,source:"exact_delegation"});
 assert.deepEqual(canonicalOrganizationDecision({allowed:false,code:"GRANT_DENIED",source:"explicit_deny"}),{allowed:false,source:"explicit_deny"});
 assert.equal(canonicalOrganizationDecision({allowed:true,code:"GRANT_DENIED",source:"role"}),null);
 assert.equal(canonicalOrganizationDecision({allowed:false,code:"ALLOW",source:"role"}),null);
});
