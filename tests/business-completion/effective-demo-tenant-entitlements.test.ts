import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { requiresVerifiedDemoTenantContext, restrictDemoTenantEntitlements } from "../../src/lib/server/auth/effectiveTenantEntitlements.ts";

const env = {P6ONE_DEMO_EFFECTIVE_ENTITLEMENTS: "1", NODE_ENV: "production",
  NEXT_PUBLIC_P6ONE_DEMO_ORIGIN: "https://p6one-qa.test:8443",
  NEXT_PUBLIC_SUPABASE_URL: "https://rstazhtzkfftspusooqc.supabase.co"};
const host = "p6one-qa.test:8443";
const tenant = {id: "d3600000-0000-4000-8003-000000000000", slug: "orion-freelance"};
const member = {organization_id: tenant.id, role: "admin", status: "active"};
const attestation = {organizationId: tenant.id, role: "tenant_admin",
  authoritySource: "verified_tenant_membership", allowedModules: ["finance","pilotage","ai"]};

test("the verified-context filter is initially inactive and isolated to the exact DEMO deployment", () => {
  assert.equal(requiresVerifiedDemoTenantContext(env,host,true,tenant),true);
  assert.equal(requiresVerifiedDemoTenantContext({...env,P6ONE_DEMO_EFFECTIVE_ENTITLEMENTS:undefined},host,true,tenant),false);
  assert.equal(requiresVerifiedDemoTenantContext(env,host,false,tenant),false);
  assert.equal(requiresVerifiedDemoTenantContext(env,host,true,{...tenant,id:"unknown"}),false);
  assert.equal(requiresVerifiedDemoTenantContext(env,host,true,{...tenant,slug:null}),false);
  assert.equal(requiresVerifiedDemoTenantContext(env,"different.example",true,tenant),false);
  assert.equal(requiresVerifiedDemoTenantContext({...env,VERCEL:"1"},host,true,tenant),false);
  assert.equal(requiresVerifiedDemoTenantContext({...env,NEXT_PUBLIC_SUPABASE_URL:"https://another.supabase.co"},host,true,tenant),false);
});

test("verified entitlements only narrow existing READ decisions", () => {
  assert.deepEqual(restrictDemoTenantEntitlements(["quality","commerce","finance"],attestation,tenant.id,member),
    {canAdmin:true,allowedModules:["finance"]});
  assert.deepEqual(restrictDemoTenantEntitlements([],attestation,tenant.id,member),{canAdmin:true,allowedModules:[]});
  assert.deepEqual(restrictDemoTenantEntitlements(["finance"],null,tenant.id,member),{canAdmin:false,allowedModules:[]});
});

test("wrong tenant, role drift, inactive membership and malformed replies refuse the projection", () => {
  for (const payload of [undefined, {...attestation,authoritySource:"platform_founder"}, {...attestation,organizationId:"other"},
    {...attestation,role:"tenant_owner"}, {...attestation,allowedModules:[{module:"finance"}]}]) {
    assert.equal(restrictDemoTenantEntitlements(["finance"],payload,tenant.id,member),null);
  }
  assert.equal(restrictDemoTenantEntitlements(["finance"],attestation,tenant.id,{...member,status:"suspended"}),null);
  assert.equal(restrictDemoTenantEntitlements(["finance"],attestation,tenant.id,{...member,organization_id:"other"}),null);
  const context = readFileSync("src/lib/server/auth/uiContext.ts","utf8");
  assert.ok(context.includes('if (attestation.error) throw new UiContextUnavailable("tenant-entitlements")'));
  assert.ok(context.includes("restrictDemoTenantEntitlements(allowedModules, attestation.data, active.id, member)"));
});
