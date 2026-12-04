import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as accessRegistry from "../../src/lib/pilotage/accessRegistryRead.ts";
import * as canonicalTarget from "../../src/lib/server/authorization/canonicalTenantTarget.ts";
import * as commerceResource from "../../src/lib/server/authorization/commerceDetailResource.ts";
import * as pilotRoutes from "../../src/lib/server/authorization/pilotRoutes.ts";
import * as authorization from "../../src/lib/server/authorization/requireOrganizationAccessCore.ts";

type Row = Record<string, unknown>;
const directory = "src/lib/server/authorization/";
const registryPath = "src/app/api/organizations/[orgId]/pilotage/access-registry/route.ts";
const projectReferencePath = "src/app/api/organizations/[orgId]/projects/[id]/staffing/route.ts";
const tenants = [
  { id: "00000000-0000-4000-8000-000000000001", slug: "fixture-orion" },
  { id: "00000000-0000-4000-8000-000000000002", slug: "fixture-nexa" },
];
const actors = [
  { id: "fixture-reader-orion", tenant: tenants[0] },
  { id: "fixture-reader-nexa", tenant: tenants[1] },
];
const projects = [
  { id: "00000000-0000-4000-8000-000000000011", organization_id: tenants[0].id },
  { id: "00000000-0000-4000-8000-000000000012", organization_id: tenants[1].id },
];
const unassignedProject = { id: "00000000-0000-4000-8000-000000000013", organization_id: tenants[0].id };
const registryScope = pilotRoutes.PILOT_ROUTE_POLICIES.accessRegistry.submodule;
const grant = (index: number, id: string, submoduleKeys: string[], effect = "allow") => ({
  id, organization_id: tenants[index].id, user_id: actors[index].id, module_key: "pilotage",
  submodule_keys: submoduleKeys, action_keys: ["view"], effect, access_level: "view", status: "active",
});
const tables: Record<string, Row[]> = {
  organizations: tenants,
  organization_members: actors.map(({ id, tenant }) => ({ organization_id: tenant.id, user_id: id, role: "reader", status: "active" })),
  hr_employees: [],
  platform_access_grants: [
    grant(0, "orion-registry-only", [registryScope]),
    { ...grant(1, "nexa-module-access", []), action_keys: ["view", "share"], can_share: true },
    grant(1, "nexa-objectives-denial", ["objectifs"], "deny"),
  ],
};

function compile(path: string) {
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  return new Function("require", "exports", "console", outputText) as (
    require: (specifier: string) => unknown, exports: object, console: Pick<Console, "info" | "warn">,
  ) => void;
}

const mountAuthorization = compile(directory + "requireOrganizationAccess.ts");
const mountGate = compile(directory + "pilotageRegistryAccess.ts");
const mountRegistry = compile(directory + "readPilotageAccessRegistry.ts");
const mountRoute = compile(registryPath);
const mountProjectRoute = compile(projectReferencePath);
const noCall = () => { throw new Error("Unexpected backend call"); };

function mountSession(actor: (typeof actors)[number], {
  aal = "aal2", role = "reader", personalAccess, projectRead = true, parentPilotage = !personalAccess,
  registryRule, invitationExcluded = false, canonicalRegistry = "allow", canonicalDenyScope = "pilotage.access_sharing",
}: {
  aal?: "aal1" | "aal2"; role?: "reader" | "manager" | "external";
  personalAccess?: "active" | "missing" | "revoked" | "denied"; projectRead?: boolean; parentPilotage?: boolean;
  registryRule?: "absent" | "deny"; invitationExcluded?: boolean;
  canonicalRegistry?: "allow" | "deny" | "scope" | "role" | "unavailable";
  canonicalDenyScope?: "tenant" | "accès & partage" | "pilotage.access_sharing";
} = {}) {
  const audits: authorization.AuthorizationAuditEvent[] = [];
  const reads: { table: string; filters: Record<string, string | null>; kind: string }[] = [];
  const rpcChecks: unknown[] = [];
  const console = { info: (entry: string) => audits.push(JSON.parse(entry)), warn: (entry: string) => audits.push(JSON.parse(entry)) };
  function from(table: string) {
    const data: Row[] = table === "project_projects" ? [...projects, unassignedProject]
      : table === "platform_access_grants" && registryRule === "absent" ? []
      : table === "platform_access_grants" && registryRule === "deny" ? [{ ...grant(0, "registry-denial", [registryScope], "deny") }]
      : tables[table];
    assert.ok(data, table);
    const filters: Record<string, string | null> = {};
    function read(kind: string) {
      reads.push({ table, filters: { ...filters }, kind });
      const rows = data.filter(row => Object.entries(filters).every(([key, value]) => (row[key] ?? null) === value));
      return table === "organization_members" ? rows.map(row => ({ ...row, role })) : rows;
    }
    const builder = {
      select: () => builder, order: () => builder, limit: () => builder,
      eq: (field: string, value: string) => { filters[field] = value; return builder; },
      is: (field: string, value: null) => { filters[field] = value; return builder; },
      maybeSingle: async () => ({ data: read("single")[0] ?? null, error: null }),
      or: async (filter: string) => {
        assert.equal(filter, "user_id.eq." + actor.id);
        filters.user_id = actor.id;
        return { data: read("grants"), error: null };
      },
      overrideTypes: async () => {
        const data = read("registry");
        return { data, error: null, count: data.length, status: 200 };
      },
    };
    return builder;
  }
  const client = {
    auth: {
      getUser: async () => ({ data: { user: { id: actor.id } }, error: null }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: aal }, error: null }) },
    },
    rpc: async (name: string, args?: unknown) => {
      if (name === "p6one_authorization_decision") {
        const moduleKey = (args as { p_module_key?: string })?.p_module_key;
        assert.ok(moduleKey === "projects" || moduleKey === "pilotage");
        if (moduleKey === "pilotage") rpcChecks.push({ name, args });
        const { p_scope_key: scopeKey, p_scope_id: scopeId } = args as { p_scope_key: string; p_scope_id: string | null };
        if (scopeId !== null) {
          assert.ok(["tenant", "accès & partage", "pilotage.access_sharing"].includes(scopeKey));
          assert.deepEqual(args, { p_organization_id: actor.tenant.id, p_module_key: "pilotage",
            p_permission_key: "READ", p_scope_key: scopeKey, p_scope_id: actor.tenant.id });
          if (invitationExcluded) return { data: { allowed: false, code: "GRANT_DENIED", source: "invitation_module_ceiling" }, error: null };
          if (canonicalRegistry === "unavailable") return { data: null, error: { code: "PGRST202" } };
          if (canonicalRegistry === "deny" && scopeKey === canonicalDenyScope)
            return { data: { allowed: false, code: "GRANT_DENIED", source: "explicit_deny" }, error: null };
          if (canonicalRegistry === "role") return { data: { allowed: false, code: "ROLE_DENIED", source: "role" }, error: null };
          if (canonicalRegistry === "scope") return { data: { allowed: false, code: "GRANT_DENIED", source: "scope" }, error: null };
          return { data: { allowed: true, code: "ALLOW", source: "grant" }, error: null };
        }
        assert.deepEqual(args, { p_organization_id: actor.tenant.id, p_module_key: moduleKey,
          p_permission_key: "READ", p_scope_key: "tenant", p_scope_id: null });
        return { data: invitationExcluded
          ? { allowed: false, code: "GRANT_DENIED", source: "invitation_module_ceiling" }
          : { allowed: true, code: "ALLOW", source: "primary_role" }, error: null };
      }
      if (personalAccess && name === "p6_pilotage_access_registry_self_service") {
        const checked = rpcChecks.some(check => (check as { name?: string }).name === name);
        const limit = checked ? accessRegistry.pilotageOwnRegistryLimit : 0;
        rpcChecks.push({ name, args });
        assert.deepEqual(args, { p_tenant: actor.tenant.id, p_limit: limit });
        if (personalAccess === "missing") return { data: null, error: { code: "PGRST202" }, status: 404 };
        if (personalAccess === "denied" || (personalAccess === "revoked" && limit > 0))
          return { data: null, error: { code: "42501", message: "ACCESS_REGISTRY_DENIED" }, status: 403 };
        const metadata = { id: actor.id + "-personal", status: "active", effect: "allow", starts_at: "2026-01-01T00:00:00Z", ends_at: null, archived_at: null };
        return { data: { organization_id: actor.tenant.id, scope: "own_pilotage_access", rules: limit ? [metadata] : [], complete: limit > 0 }, error: null, status: 200 };
      }
      if ((role === "manager" || role === "external") && name === "p6one_authorize") {
        rpcChecks.push(args);
        const project = projects.find(candidate => candidate.organization_id === actor.tenant.id);
        const requestedProject = (args as { p_scope_id?: string })?.p_scope_id;
        const owned = requestedProject === project?.id;
        assert.deepEqual(args, {
          p_organization_id: actor.tenant.id, p_module_key: "projects", p_permission_key: "READ",
          p_scope_key: "project", p_scope_id: owned ? project?.id : unassignedProject.id,
        });
        return { data: owned && projectRead, error: null };
      }
      assert.equal(name, "is_platform_superadmin");
      return { data: false, error: null };
    },
    from,
  };
  const bindings: Record<string, unknown> = {
    "server-only": {},
    "next/headers": { cookies: async () => ({ get: () => undefined, has: () => false }) },
    "next/server": { NextResponse: Response },
    "@/lib/supabase/server": { createClient: async () => client },
    "@/lib/pilotage/accessRegistryRead": accessRegistry,
    "@/lib/server/auth/uiContext": { getUiContext: async () => ({ tenants: [actor.tenant], allowedModules: parentPilotage ? ["pilotage"] : [], canAdmin: false }) },
    "@/lib/server/auth/founderDemoReference": { isBoundDemoTenant: () => false },
    "@/lib/server/auth/effectiveTenantEntitlements": { isCanonicalFounderDemoTenant: noCall },
    "@/lib/server/authorization/pilotRoutes": pilotRoutes,
    "@/lib/server/authorization/projectEditAccess": {},
    "@/lib/business/requestSecurity": {},
    "@/lib/projects/staffingContract": {},
    "@/lib/server/projects/resourceProjection": {},
    "@/lib/projects/projectResourceScope": {},
    "@/lib/server/projects/resourceSkillsProjection": {},
    "@/lib/projects/staffingCapacityTotals": {},
    "@/lib/hr/resourcePagedCollection": {},
    "./canonicalTenantTarget": canonicalTarget,
    "./commerceDetailResource": commerceResource,
    "./requireOrganizationAccessCore": authorization,
  };
  function load<T>(loader: typeof mountAuthorization) {
    const exported = {};
    loader(specifier => {
      assert.ok(Object.hasOwn(bindings, specifier), specifier);
      return bindings[specifier];
    }, exported, console);
    return exported as T;
  }
  const guard = load<Pick<typeof import("../../src/lib/server/authorization/requireOrganizationAccess"), "requireOrganizationAccess" | "OrganizationAuthorizationError"> & { ROLE_SIMULATION_COOKIE: string }>(mountAuthorization);
  bindings["@/lib/server/authorization/requireOrganizationAccess"] = guard;
  bindings["./pilotageRegistryAccess"] = load(mountGate);
  bindings["@/lib/server/authorization/readPilotageAccessRegistry"] = load(mountRegistry);
  const route = load<{ GET: (request: Request, context: { params: Promise<{orgId: string}> }) => Promise<Response> }>(mountRoute);
  const staffingRoute = load<typeof import("../../src/app/api/organizations/[orgId]/projects/[id]/staffing/route")>(mountProjectRoute);
  return {
    ...guard, audits, reads, rpcChecks,
    read: (orgId = actor.tenant.slug) => route.GET(
      new Request(`https://fixture.invalid/api/organizations/${orgId}/pilotage/access-registry`),
      { params: Promise.resolve({ orgId }) },
    ),
    readProjectReference: (id: string, orgId = actor.tenant.slug) => staffingRoute.GET(
      new Request(`https://fixture.invalid/api/organizations/${orgId}/projects/${id}/staffing?view=project-reference`),
      { params: Promise.resolve({ orgId, id }) },
    ),
  };
}

test("the Pilotage GET applies fresh AAL2 and exact registry READ to each tenant before reading rows", async () => {
  for (const [index, actor] of actors.entries()) {
    const session = mountSession(actor);
    const response = await session.read();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const result = await response.json() as { organizationId: string; rows: Row[] };
    assert.equal(result.organizationId, actor.tenant.id);
    assert.equal(result.rows.length, index + 1);
    assert.ok(result.rows.every(row => row.organization_id === actor.tenant.id));
    assert.deepEqual(session.reads.filter(read => read.table === "platform_access_grants"), [
      { table: "platform_access_grants", kind: "grants", filters: { organization_id: actor.tenant.id, user_id: actor.id } },
      { table: "platform_access_grants", kind: "registry", filters: { organization_id: actor.tenant.id } },
    ]);
    assert.equal(session.audits[0].submodule, registryScope);
    const readCount = session.reads.length;
    assert.equal((await session.read(tenants[1 - index].slug)).status, 403);
    assert.equal(session.reads.length, readCount);
  }
  const weakSession = mountSession(actors[0], { aal: "aal1" });
  assert.equal((await weakSession.read()).status, 403);
  assert.deepEqual(weakSession.reads, []);
});

test("the Pilotage GET rechecks personal scope in the RPC and keeps tenant and MFA boundaries", async () => {
  for (const [index, actor] of actors.entries()) {
    const session = mountSession(actor, { personalAccess: "active" });
    const response = await session.read();
    assert.equal(response.status, 200);
    const page = await response.json() as accessRegistry.AccessRegistryPage;
    assert.equal(page.organizationId, actor.tenant.id);
    assert.equal(page.scope, "own_pilotage_access");
    assert.equal(page.rows[0].id, actor.id + "-personal");
    assert.equal(page.rows[0].external_email, null);
    assert.deepEqual(page.identities, {});
    assert.equal(await session.read(tenants[1 - index].slug).then(result => result.status), 403);
    assert.equal(session.rpcChecks.length, 3);
    assert.deepEqual(session.reads, []);
  }
  for (const [options, status, rpcCount] of [
    [{ aal: "aal1", personalAccess: "active" }, 403, 0],
    [{ personalAccess: "revoked" }, 403, 3],
    [{ personalAccess: "missing" }, 503, 2],
  ] as const) {
    const session = mountSession(actors[0], options);
    assert.equal(await session.read().then(response => response.status), status);
    assert.equal(session.rpcChecks.length, rpcCount);
    assert.deepEqual(session.reads, []);
  }
});

test("a canonical refusal of the exact registry scope blocks both the standard and personal routes", async () => {
  for (const options of [{}, { personalAccess: "active", parentPilotage: false },
    { personalAccess: "active", parentPilotage: true, role: "manager", registryRule: "absent" }] as const) {
    const confirmed = mountSession(actors[0], { ...options, canonicalRegistry: "deny" });
    assert.equal((await confirmed.read()).status, 403);
    assert.equal(confirmed.reads.some(read => read.kind === "registry"), false);
    assert.equal(confirmed.rpcChecks.some(check => (check as { name?: string }).name === "p6_pilotage_access_registry_self_service"), false);
  }
  for (const canonicalDenyScope of ["tenant", "accès & partage"] as const) {
    const denied = mountSession(actors[0], { canonicalRegistry: "deny", canonicalDenyScope });
    assert.equal((await denied.read()).status, 403);
    assert.equal(denied.reads.some(read => read.kind === "registry"), false);
    assert.equal(denied.rpcChecks.some(check => (check as { name?: string }).name === "p6_pilotage_access_registry_self_service"), false);
  }
  const noCanonicalGrant = mountSession(actors[0], { canonicalRegistry: "scope" });
  assert.equal((await noCanonicalGrant.read()).status, 200);
  assert.equal(noCanonicalGrant.reads.some(read => read.kind === "registry"), true);

  const roleBeforeRules = mountSession(actors[0], { personalAccess: "active", parentPilotage: true, canonicalRegistry: "role" });
  const personal = await roleBeforeRules.read();
  assert.equal(personal.status, 200);
  assert.equal((await personal.json() as { scope: string }).scope, "own_pilotage_access");
  assert.equal(roleBeforeRules.reads.some(read => read.kind === "registry"), false);
  const hiddenDenial = mountSession(actors[0], { personalAccess: "denied", parentPilotage: true, canonicalRegistry: "role" });
  assert.equal((await hiddenDenial.read()).status, 403);
  assert.equal(hiddenDenial.reads.some(read => read.kind === "registry"), false);

  const unavailable = mountSession(actors[0], { canonicalRegistry: "unavailable" });
  assert.equal((await unavailable.read()).status, 503);
  assert.equal(unavailable.reads.some(read => read.kind === "registry"), false);
});

test("the Pilotage GET gives an internal manager only their personal rows unless explicitly denied", async () => {
  const options = { role: "manager", personalAccess: "active", parentPilotage: true } as const;
  const session = mountSession(actors[0], { ...options, registryRule: "absent" });
  const response = await session.read();
  assert.equal(response.status, 200);
  const result = await response.json() as accessRegistry.AccessRegistryPage;
  assert.equal(result.scope, "own_pilotage_access");
  assert.deepEqual(result.rows.map(row => row.id), [actors[0].id + "-personal"]);
  assert.deepEqual(result.identities, {});
  assert.equal((await session.read(tenants[1].slug)).status, 403);
  assert.equal(session.reads.some(read => read.kind === "registry"), false);

  for (const blocked of [
    { ...options, registryRule: "deny" },
    { ...options, registryRule: "absent", invitationExcluded: true },
    { ...options, registryRule: "absent", aal: "aal1" },
  ] as const) {
    const denied = mountSession(actors[0], blocked);
    assert.equal((await denied.read()).status, 403);
    assert.equal(denied.rpcChecks.some(check => (check as { name?: string }).name === "p6_pilotage_access_registry_self_service"), false);
    assert.equal(denied.reads.some(read => read.kind === "registry"), false);
  }
});

// The registry endpoint always supplies a named scope. Exercise module-wide
// requests directly at the existing adapter without adding an HTTP entry point.
test("the server adapter retains exact tenant and explicit deny for module-wide requests", async () => {
  const scope = { module: "pilotage", submodule: null, action: "view", requireMembership: true } as const;
  const exactOnly = mountSession(actors[0]);
  const moduleReader = mountSession(actors[1]);
  const rejects = (code: authorization.AuthorizationReason) => ({ code, status: 403 });

  assert.equal((await exactOnly.requireOrganizationAccess({ ...scope, orgId: tenants[0].slug, submodule: registryScope })).decisionSource, "grant");
  await assert.rejects(exactOnly.requireOrganizationAccess({ ...scope, orgId: tenants[0].slug }), rejects("GRANT_DENIED"));
  await assert.rejects(exactOnly.requireOrganizationAccess({ ...scope, orgId: tenants[0].slug, submodule: "objectifs" }), rejects("GRANT_DENIED"));
  await assert.rejects(exactOnly.requireOrganizationAccess({ ...scope, orgId: tenants[1].slug }), rejects("NO_MEMBERSHIP"));
  assert.equal((await moduleReader.requireOrganizationAccess({ ...scope, orgId: tenants[1].slug, submodule: registryScope })).decisionSource, "grant");
  assert.equal((await moduleReader.requireOrganizationAccess({ ...scope, orgId: tenants[1].slug, action: "share" })).decisionSource, "grant");
  await assert.rejects(moduleReader.requireOrganizationAccess({ ...scope, orgId: tenants[1].slug }), rejects("EXPLICIT_DENY"));
  assert.equal(moduleReader.audits.at(-1)?.submodule, null);
});

test("the project reference GET returns only the object authorized in the actor's current tenant", async () => {
  for (const [index, actor] of actors.entries()) {
    const session = mountSession(actor, { role: "manager" });
    const ownProject = projects[index];
    const crossProject = projects[1 - index];
    const result = await session.readProjectReference(ownProject.id);
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { project: ownProject });
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    assert.equal(session.audits.at(-1)?.submodule, pilotRoutes.PILOT_ROUTE_POLICIES.projectDetail.submodule);
    assert.equal(session.audits.at(-1)?.resourceId, ownProject.id);
    assert.equal(session.rpcChecks.length, 1);
    assert.deepEqual(session.reads.at(-1)?.filters, { organization_id: actor.tenant.id, id: ownProject.id, archived_at: null });

    const otherObject = await session.readProjectReference(crossProject.id);
    assert.equal(otherObject.status, 404);
    const otherTenant = await session.readProjectReference(crossProject.id, tenants[1 - index].slug);
    assert.equal(otherTenant.status, 403);
    for (const response of [otherObject, otherTenant]) assert.equal("project" in await response.json(), false);
    assert.equal(session.rpcChecks.length, 1);
  }
  const session = mountSession(actors[0], { role: "manager" });
  const refused = await session.readProjectReference(unassignedProject.id);
  assert.equal(refused.status, 403);
  assert.deepEqual((await refused.json()).error, "GRANT_DENIED");
  assert.equal(session.rpcChecks.length, 1);
  assert.deepEqual(session.reads.filter(read => read.table === "project_projects").map(read => read.filters), [
    { organization_id: actors[0].tenant.id, id: unassignedProject.id },
  ]);
});

test("an external project recipient uses exact canonical READ for the AAL2 reference only", async () => {
  const actor = actors[0];
  const project = projects[0];
  const session = mountSession(actor, { role: "external" });
  const response = await session.readProjectReference(project.id);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { project });
  assert.equal((await session.readProjectReference(unassignedProject.id)).status, 403);
  assert.equal((await session.readProjectReference(projects[1].id)).status, 404);
  assert.equal((await session.readProjectReference(projects[1].id, tenants[1].slug)).status, 403);
  await assert.rejects(session.requireOrganizationAccess({ orgId: actor.tenant.slug,
    ...pilotRoutes.PILOT_ROUTE_POLICIES.projectDetail, allowExternalGrantOnlyMembership: true,
  }), { code: "GRANT_DENIED" });
  for (const options of [{ aal: "aal1" }, { projectRead: false }] as const) {
    const denied = mountSession(actor, { role: "external", ...options });
    const result = await denied.readProjectReference(project.id);
    assert.equal(result.status, 403);
    assert.equal("project" in await result.json(), false);
    assert.ok(!denied.reads.some(read => read.table === "project_projects" && Object.hasOwn(read.filters, "archived_at")));
  }
});
