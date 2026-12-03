import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { projectAdminPlatformRuntimeConfiguration } from "../../src/lib/admin/adminPlatformRuntimeConfiguration.ts";

const privateHost="p6one-qa.test:8443";
const demo={
 NODE_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://rstazhtzkfftspusooqc.supabase.co",
 NEXT_PUBLIC_P6ONE_DEMO_ORIGIN:"https://p6one-qa.test:8443",P6ONE_MFA_RECOVERY_ENABLED:"0",
 P6ONE_DEMO_RECOVERY_GATE:"backend-guard-v1",
};

test("the OVH DEMO configuration reports its isolated boundary and MFA session guard",()=>{
 assert.deepEqual(projectAdminPlatformRuntimeConfiguration(demo,privateHost),{
  demo:"instance",recovery:"demo_guard",delaySeconds:null,
 });
 assert.equal(projectAdminPlatformRuntimeConfiguration(demo,"unknown.example").demo,"unmatched");
});

test("inconsistent configuration is reported as unverified, without exposing credentials or backend URLs",()=>{
 const value=projectAdminPlatformRuntimeConfiguration({...demo,SUPABASE_SERVICE_ROLE_KEY:"secret-fixture-marker"},privateHost);
 assert.deepEqual(value,{demo:"instance",recovery:"invalid",delaySeconds:null});
 assert.doesNotMatch(JSON.stringify(value),/secret-fixture-marker|supabase\.co/);
});

test("local QA uses the delay from the actual recovery policy and distinguishes an unconfigured environment",()=>{
 assert.deepEqual(projectAdminPlatformRuntimeConfiguration(
  {NODE_ENV:"test",NEXT_PUBLIC_SUPABASE_URL:"http://localhost:56430"},"localhost:3000"),{
  demo:"unmatched",recovery:"qa_policy",delaySeconds:300,
 });
 assert.deepEqual(projectAdminPlatformRuntimeConfiguration({NODE_ENV:"development"},null),{
  demo:"unmatched",recovery:"not_configured",delaySeconds:null,
 });
});

test("configuration is mounted only on the existing platform settings route and requires verified AAL2",()=>{
 const route=readFileSync("src/components/admin/AdminRoute.tsx","utf8");
 const server=readFileSync("src/lib/server/admin/platformRuntimeConfiguration.ts","utf8");
 assert.match(route,/context\.scope==="platform"&&authorizedSection==="settings"/);
 assert.match(server,/context\.scope!=="platform"\|\|context\.activeTenantId!==null\|\|context\.authoritySource!=="platform_superadmin"/);
 assert.match(server,/cookies\(\)\)\.has\(ROLE_SIMULATION_COOKIE\)/);
 assert.match(server,/assurance\.data\?\.currentLevel!=="aal2"/);
 assert.doesNotMatch(server,/recoveryAdmin\(|recoveryControl\(|\.rpc\(/);
});
