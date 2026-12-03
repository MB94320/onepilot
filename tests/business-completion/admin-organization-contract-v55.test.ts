import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {projectOrganizationContract} from "../../src/lib/admin/adminOrganizationContract.ts";

const org="20000000-0000-4000-8000-000000000001";
const subscription="20000000-0000-4000-8000-000000000002";
const start="2026-12-01T10:00:00.000Z";
const row={id:subscription,organization_id:org,is_current:true,status:"active",billing_cycle:"manual",
 starts_at:start,renews_at:null,ends_at:null,cancel_at_period_end:false,plan_version_id:"plan-2",
 platform_plan_versions:{id:"plan-2",version:2,platform_plans:{name:"P6ONE Demo"}},
 provider_customer_id:"private",entitlements:"out of scope",
};

test("platform organization detail projects only current contract metadata",()=>{
 assert.deepEqual(projectOrganizationContract([row],org),{state:"available",contract:{
  status:"active",cycle:"manual",start,renewal:null,end:null,ending:false,plan:{name:"P6ONE Demo",version:2},
 }});
 assert.deepEqual(projectOrganizationContract([],org),{state:"empty"});
 assert.equal(projectOrganizationContract([row,row],org),null);
 assert.equal(projectOrganizationContract([{...row,organization_id:subscription}],org),null);
 assert.equal(projectOrganizationContract([{...row,is_current:false}],org),null);
 assert.equal(projectOrganizationContract([{...row,status:"unknown"}],org),null);
 assert.deepEqual(projectOrganizationContract([{...row,plan_version_id:"mismatch"}],org),{state:"available",contract:{
  status:"active",cycle:"manual",start,renewal:null,end:null,ending:false,plan:null,
 }});
});

test("platform organization projection has an exact gate and does not enter the tenant",()=>{
 const source=readFileSync("src/app/api/platform/admin/organization-contract/route.ts","utf8");
 assert.match(source,/getAdminContext\("platform"\)/);
 assert.match(source,/context\.authoritySource!=="platform_superadmin"/);
 assert.match(source,/assurance\.data\?\.currentLevel!=="aal2"/);
 assert.match(source,/ROLE_SIMULATION_COOKIE/);
 assert.match(source,/\.eq\("organization_id",organization\)\.eq\("is_current",true\)\.limit\(2\)/);
 assert.doesNotMatch(source,/service_role|createAdminClient|\.insert\(|\.update\(|\.rpc\(/);
});
