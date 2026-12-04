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
const tenants = [
  { id: "00000000-0000-4000-8000-000000000001", slug: "fixture-orion" },
  { id: "00000000-0000-4000-8000-000000000002", slug: "fixture-nexa" },
];
const actors = [
  { id: "fixture-reader-orion", tenant: tenants[0] },
  { id: "fixture-reader-nexa", tenant: tenants[1] },
];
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
const noCall = () => { throw new Error("Unexpected backend call"); };

function mountSession(actor: (typeof actors)[number], aal: "aal1" | "aal2" = "aal2") {
  const audits: authorization.AuthorizationAuditEvent[] = [];
  const reads: { table: string; filters: Record<string, string>; kind: string }[] = [];
  const console = { info: (entry: string) => audits.push(JSON.parse(entry)), warn: (entry: string) => audits.push(JSON.parse(entry)) };
  function from(table: string) {
    assert.ok(Object.hasOwn(tables, table), table);
    const filters: Record<string, string> = {};
    function read(kind: string) {
      reads.push({ table, filters: { ...filters }, kind });
      return tables[table].filter(row => Object.entries(filters).every(([key, value]) => row[key] === value));
    }
    const builder = {
      select: () => builder, order: () => builder, limit: () => builder,
      eq: (field: string, value: string) => { filters[field] = value; return builder; },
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
    rpc: async (name: string) => {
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
    "@/lib/server/auth/uiContext": { getUiContext: async () => ({ tenants: [actor.tenant], allowedModules: ["pilotage"], canAdmin: false }) },
    "@/lib/server/auth/founderDemoReference": { isBoundDemoTenant: () => false },
    "@/lib/server/auth/effectiveTenantEntitlements": { isCanonicalFounderDemoTenant: noCall },
    "@/lib/server/authorization/pilotRoutes": pilotRoutes,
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
  const guard = load<{ requireOrganizationAccess: (request: authorization.OrganizationAccessRequest) => Promise<authorization.AuthorizationDecision> }>(mountAuthorization);
  bindings["@/lib/server/authorization/requireOrganizationAccess"] = guard;
  bindings["./pilotageRegistryAccess"] = load(mountGate);
  bindings["@/lib/server/authorization/readPilotageAccessRegistry"] = load(mountRegistry);
  const route = load<{ GET: (request: Request, context: { params: Promise<{orgId: string}> }) => Promise<Response> }>(mountRoute);
  return {
    ...guard, audits, reads,
    read: (orgId = actor.tenant.slug) => route.GET(
      new Request(`https://fixture.invalid/api/organizations/${orgId}/pilotage/access-registry`),
      { params: Promise.resolve({ orgId }) },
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
  const weakSession = mountSession(actors[0], "aal1");
  assert.equal((await weakSession.read()).status, 403);
  assert.deepEqual(weakSession.reads, []);
});

// The registry endpoint always supplies a named scope. Exercise module-wide
// requests directly at the existing adapter without adding an HTTP entry point.
test("the server adapter retains exact tenant and explicit deny for module-wide requests", async () => {
  const scope = { module: "pilotage", submodule: null, action: "view", requireMembership: true } as const;
  const exactOnly = mountSession(actors[0]);
  const moduleReader = mountSession(actors[1]);
  const rejects = (code: authorization.AuthorizationReason) => ({ code, status: 403 });

  await assert.rejects(exactOnly.requireOrganizationAccess({ ...scope, orgId: tenants[0].slug, submodule: "objectifs" }), rejects("GRANT_DENIED"));
  await assert.rejects(exactOnly.requireOrganizationAccess({ ...scope, orgId: tenants[1].slug }), rejects("NO_MEMBERSHIP"));
  assert.equal((await moduleReader.requireOrganizationAccess({ ...scope, orgId: tenants[1].slug, submodule: registryScope })).decisionSource, "grant");
  assert.equal((await moduleReader.requireOrganizationAccess({ ...scope, orgId: tenants[1].slug, action: "share" })).decisionSource, "grant");
  await assert.rejects(moduleReader.requireOrganizationAccess({ ...scope, orgId: tenants[1].slug }), rejects("EXPLICIT_DENY"));
  assert.equal(moduleReader.audits.at(-1)?.submodule, null);
});
