import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchCanonicalSubscription } from "../../src/lib/subscription/canonicalSubscription.ts";

const tenant = "synthetic-tenant-a";
const version = { id:"subscribed-v2", plan_id:"plan-1", version:2, currency:"EUR", price_monthly:39.9, price_annual:399, entitlements:["module.projects"], benefits:["Subscribed version benefit"], quotas:{}, plan:{id:"plan-1",code:"business-360",name:"Business 360"} };
const row = { id:"subscription-1", organization_id:tenant, plan_version_id:version.id, billing_cycle:"monthly", status:"active", starts_at:"2026-10-01T00:00:00Z", renews_at:"2026-11-01T00:00:00Z", ends_at:null, source:"manual_admin", is_current:true, version };
function mock(payload:unknown, rows:unknown[] = [row], rpcError:string|null = null, selectError:string|null = null) {
 const calls:unknown[][]=[];
 const query = {select:(...args:unknown[])=>{calls.push(["select",...args]);return query;},eq:(...args:unknown[])=>{calls.push(["eq",...args]);return query;},limit:async(...args:unknown[])=>{calls.push(["limit",...args]);return {data:rows,error:selectError?{message:selectError}:null};}};
 const client = {rpc:async(...args:unknown[])=>{calls.push(["rpc",...args]);return {data:payload,error:rpcError?{message:rpcError}:null};},from:(name:string)=>{calls.push(["from",name]);return query;}} as unknown as SupabaseClient;
 return {client,calls};
}
test("legacy capacity absence reads the actual subscribed version through normal tenant RLS",async()=>{
 const {client,calls}=mock({organization_id:tenant,billing_status:"not_configured"});
 const result=await fetchCanonicalSubscription(client,tenant);
 assert.equal(result.status,"active");assert.equal(result.planVersionId,"subscribed-v2");assert.equal(result.planVersion,2);assert.equal(result.priceMonthly,39.9);
 assert.equal(result.seatsUsed,null);assert.deepEqual(result.entitlementSet,["module.projects"]);assert.deepEqual(result.benefits,["Subscribed version benefit"]);
 assert.deepEqual(calls.filter(c=>c[0]==="eq"),[["eq","organization_id",tenant],["eq","is_current",true]]);
 assert.deepEqual(calls.filter(c=>c[0]==="from"),[["from","platform_subscriptions"]]);
});
test("modern canonical summary does not replay a table read",async()=>{
 const {client,calls}=mock({organization_id:tenant,subscription_id:row.id,status:"active",plan_version_id:"subscribed-v2"});
 assert.equal((await fetchCanonicalSubscription(client,tenant)).subscriptionId,row.id);
 assert.equal(calls.length,1);
});
test("RPC permission refusal is propagated without a fallback",async()=>{
 const {client,calls}=mock(null,[row],"ACTIVE_MEMBERSHIP_REQUIRED");
 await assert.rejects(fetchCanonicalSubscription(client,tenant),/ACTIVE_MEMBERSHIP_REQUIRED/);assert.equal(calls.length,1);
});
test("cross-tenant RPC or RLS result is rejected",async()=>{
 const first=mock({organization_id:"other-tenant"});
 await assert.rejects(fetchCanonicalSubscription(first.client,tenant),/TENANT_DENIED/);assert.equal(first.calls.length,1);
 const second=mock({organization_id:tenant},[{...row,organization_id:"other-tenant"}]);
 await assert.rejects(fetchCanonicalSubscription(second.client,tenant),/TENANT_DENIED/);
});
test("a denied table read is never treated as an absent subscription",async()=>{
 const {client}=mock({organization_id:tenant},[],null,"permission denied");
 await assert.rejects(fetchCanonicalSubscription(client,tenant),/permission denied/);
});
test("ambiguous current subscriptions do not select the first row",async()=>{
 const {client}=mock({organization_id:tenant},[row,{...row,id:"another-subscription"}]);
 await assert.rejects(fetchCanonicalSubscription(client,tenant),/SUBSCRIPTION_CURRENT_AMBIGUOUS/);
});
test("missing or mismatching version is explicit, not a catalogue replacement",async()=>{
 for(const incomplete of [{...row,version:null},{...row,plan_version_id:"wrong-version"},{...row,version:{...version,plan:{...version.plan,id:"wrong-plan"}}}]) {
  const {client}=mock({organization_id:tenant},[incomplete]);
  await assert.rejects(fetchCanonicalSubscription(client,tenant),/SUBSCRIPTION_VERSION_UNAVAILABLE/);
 }
});
test("empty normal read stays unknown; an inconsistent active legacy summary fails",async()=>{
 const empty=mock({organization_id:tenant,billing_status:"not_configured"},[]);
 assert.equal((await fetchCanonicalSubscription(empty.client,tenant)).planCode,null);
 const inconsistent=mock({organization_id:tenant,plan_key:"pro",billing_status:"active"},[]);
 await assert.rejects(fetchCanonicalSubscription(inconsistent.client,tenant),/SUBSCRIPTION_SOURCE_INCONSISTENT/);
});
test("subscribed zero and historical dates stay exact; expired remains expired",async()=>{
 const {client}=mock({organization_id:tenant,seats_used:0},[{...row,status:"expired",ends_at:"2026-10-30T00:00:00Z",renews_at:null,version:{...version,price_monthly:0}}]);
 const result=await fetchCanonicalSubscription(client,tenant);
 assert.equal(result.status,"expired");assert.equal(result.priceMonthly,0);assert.equal(result.seatsUsed,0);assert.equal(result.currentPeriodEnd,"2026-10-30T00:00:00Z");
});
