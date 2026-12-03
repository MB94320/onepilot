import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {membershipHistoryLimit,parseMembershipHistory,parseMembershipHistoryCursor} from "../../src/lib/admin/adminMembershipHistory.ts";

const organizationId="20000000-0000-4000-8000-000000000001";
const userId="20000000-0000-4000-8000-000000000002";
const event={
 id:"20000000-0000-4000-8000-000000000003",organization_id:organizationId,target_id:userId,
 target_type:"membership",result:"success",action_key:"admin.suspend_membership",occurred_at:"2026-12-03T11:24:00.000Z",
 metadata:{reason:"do not expose"}
};

test("membership audit projection fails closed and omits unrelated audit metadata",()=>{
 assert.deepEqual(parseMembershipHistory([event],organizationId,userId),{
  rows:[{id:event.id,action:event.action_key,occurredAt:event.occurred_at}],limited:false
 });
 assert.deepEqual(parseMembershipHistory([],organizationId,userId),{rows:[],limited:false});
 for(const row of [{organization_id:userId},{target_id:organizationId},{target_type:"account"},
  {result:"failure"},{action_key:"admin.access_delegation.create"},{occurred_at:"invalid"}])
  assert.equal(parseMembershipHistory([{...event,...row}],organizationId,userId),null);
 assert.equal(parseMembershipHistory([event,event],organizationId,userId),null);
 const limited=Array.from({length:membershipHistoryLimit+1},(_,i)=>({...event,id:"30000000-0000-4000-8000-"+String(i).padStart(12,"0")}));
 const page=parseMembershipHistory(limited,organizationId,userId);
 assert.equal(page?.limited,true);
 assert.equal(page?.rows.length,membershipHistoryLimit);
});

test("history endpoint verifies tenant membership and limits audit scope before reading",()=>{
 const route=readFileSync("src/app/api/organizations/[orgId]/admin/membership-history/route.ts","utf8");
 assert.match(route,/getAdminContext\("tenant",orgId\)/);
 assert.match(route,/ROLE_SIMULATION_COOKIE/);
 assert.match(route,/private, no-store/);
 const source=readFileSync("src/lib/server/admin/readModel.ts","utf8");
 assert.match(source,/requireAdminSection\(context,"audit"\)/);
 assert.match(source,/db\.rpc\("p6_admin_membership_history" as never,\{p_tenant:tenant,p_target:userId\}/);
 assert.match(source,/receipt\?\.organization_id!==tenant\|\|receipt\.user_id!==userId/);
 assert.doesNotMatch(source,/service_role|createAdminClient|from\("canonical_audit_events"/);
});

test("history pagination preserves exact bigint keys and timestamp microseconds",()=>{
 const id="9223372036854775807";
 const at="2026-12-03T11:24:00.000123Z";
 assert.deepEqual(parseMembershipHistoryCursor(id,at),{id,occurredAt:at});
 assert.equal(parseMembershipHistoryCursor("9223372036854775808",at),null);
 assert.equal(parseMembershipHistoryCursor(id,"2026-12-03"),null);
 assert.equal(parseMembershipHistory([{...event,id:Number.MAX_SAFE_INTEGER+1}],organizationId,userId),null);
 assert.equal(parseMembershipHistory([{...event,id:12}],organizationId,userId)?.rows[0].id,"12");
 assert.equal(parseMembershipHistory([{...event,id}],organizationId,userId)?.rows[0].id,id);
});
