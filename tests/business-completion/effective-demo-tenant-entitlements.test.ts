import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  founderDemoTenantPermission, founderDemoTenantResolution, isCanonicalFounderDemoTenant,
} from "../../src/lib/server/auth/effectiveTenantEntitlements.ts";

const env = {NODE_ENV: "production",
  NEXT_PUBLIC_P6ONE_DEMO_ORIGIN: "https://p6one-qa.test:8443",
  NEXT_PUBLIC_SUPABASE_URL: "https://rstazhtzkfftspusooqc.supabase.co"};
const host = "p6one-qa.test:8443";
const tenant = {id: "d3600000-0000-4000-8003-000000000000", slug: "orion-freelance"};
const member = {organization_id: tenant.id, role: "admin", status: "active"};

test("the canonical Founder tenant path is isolated to exact DEMO identities and deployment", () => {
  assert.equal(isCanonicalFounderDemoTenant(env,host,true,tenant),true);
  const publicEnv = {...env, NEXT_PUBLIC_P6ONE_DEMO_ORIGIN: 'https://demo.p6one.com'};
  assert.equal(isCanonicalFounderDemoTenant(publicEnv, 'demo.p6one.com', true, tenant), true);
  assert.equal(isCanonicalFounderDemoTenant(publicEnv, host, true, tenant), true);
  assert.equal(isCanonicalFounderDemoTenant(env, 'demo.p6one.com', true, tenant), false);
  assert.equal(isCanonicalFounderDemoTenant(publicEnv, 'app.p6one.com', true, tenant), false);
  assert.equal(isCanonicalFounderDemoTenant(publicEnv, 'demo.p6one.com.evil.example', true, tenant), false);
  assert.equal(isCanonicalFounderDemoTenant(env,host,false,tenant),false);
  assert.equal(isCanonicalFounderDemoTenant(env,host,true,{...tenant,id:"unknown"}),false);
  assert.equal(isCanonicalFounderDemoTenant(env,host,true,{...tenant,slug:null}),false);
  assert.equal(isCanonicalFounderDemoTenant(env,"different.example",true,tenant),false);
  assert.equal(isCanonicalFounderDemoTenant({...env,VERCEL:"1"},host,true,tenant),false);
  assert.equal(isCanonicalFounderDemoTenant({...env,NEXT_PUBLIC_SUPABASE_URL:"https://another.supabase.co"},host,true,tenant),false);
});

test("tenant authority requires an active matching business role", () => {
  assert.equal(founderDemoTenantResolution("platform_founder",tenant.id,member),"denied");
  assert.equal(founderDemoTenantResolution(null,tenant.id,member),"denied");
  assert.equal(founderDemoTenantResolution("tenant_admin",tenant.id,member),"tenant");
  assert.equal(founderDemoTenantResolution("tenant_owner",tenant.id,{...member,role:"owner"}),"tenant");
  assert.equal(founderDemoTenantResolution("tenant_admin",tenant.id,null),"denied");
  assert.equal(founderDemoTenantResolution("tenant_admin",tenant.id,{...member,status:"suspended"}),"denied");
  assert.equal(founderDemoTenantResolution("tenant_admin",tenant.id,{...member,ends_at:"2020-01-01T00:00:00Z"}),"denied");
  assert.equal(founderDemoTenantResolution("tenant_owner",tenant.id,member),"denied");
  assert.equal(founderDemoTenantResolution("tenant_admin",tenant.id,{...member,organization_id:"other"}),"denied");
  assert.equal(founderDemoTenantResolution(undefined,tenant.id,member),"unavailable");
});

test("tenant membership by itself gives no module, and a platform allow does not prove a tenant right", () => {
  assert.equal(founderDemoTenantPermission({allowed:true,source:"founder_demo_tenant"}),true);
  assert.equal(founderDemoTenantPermission({allowed:true,source:"platform_founder"}),false);
  assert.equal(founderDemoTenantPermission({allowed:true,source:"role"}),false);
  assert.equal(founderDemoTenantPermission({allowed:false,source:"explicit_deny"}),false);
  assert.equal(founderDemoTenantPermission({allowed:false,source:"founder_demo_tenant"}),false);
  assert.equal(founderDemoTenantPermission({allowed:true}),null);
  const context = readFileSync("src/lib/server/auth/uiContext.ts","utf8");
  assert.ok(context.includes('db.rpc("p6one_authorization_decision"'));
  assert.ok(context.includes('p_scope_key: "tenant", p_scope_id: null'));
  assert.ok(context.includes('modules.map(module => decide(module, "READ"))'));
  assert.ok(context.includes('decide("admin", "ADMIN")'));
  assert.ok(!context.includes("P6ONE_DEMO_EFFECTIVE_ENTITLEMENTS"));
  assert.ok(!context.includes("p6one_demo_founder_tenant_context"));
});

test("the shell does not infer a tenant administration capability from the platform role", () => {
  const context = readFileSync("src/lib/server/auth/uiContext.ts","utf8");
  assert.match(context,/let canAdmin=isFounder&&!active;/);
  assert.match(context,/if\(active&&member&&adminRole\(member\.role\)&&activeAdminMembership\(member\)\)/);
  assert.match(context,/p_organization_id:active\.id,p_module_key:"admin",p_permission_key:"ADMIN"/);
  assert.match(context,/canAdmin=decision\.data===true/);
});
