import assert from "node:assert/strict";
import {createHmac,randomBytes} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import ts from "typescript";
import type * as Recipe from "../../src/lib/server/admin/providerSubscriptionRecipe.ts";

const source=readFileSync(new URL("../../src/lib/server/admin/providerSubscriptionRecipe.ts",import.meta.url),"utf8");
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}});
const recipeExports={} as typeof Recipe;
const nativeRequire=createRequire(import.meta.url);
new Function("require","exports",outputText)((name:string)=>name==="server-only"?{}:nativeRequire(name),recipeExports);
const {ingestProviderSubscriptionRecipe}=recipeExports;

const organizationId=process.env.P6ONE_PROVIDER_RECIPE_TENANT??"d3600000-0000-4000-8010-000000000008";
const subscriptionId=process.env.P6ONE_PROVIDER_RECIPE_SUBSCRIPTION??"41000000-0000-4000-8000-000000000018";
const previousPlan="40000000-0000-4000-8000-000000000018";
const nextPlan="40000000-0000-4000-8000-000000000013";
const signingKey=Buffer.from(randomBytes(32).toString("hex"),"utf8");
const now=Math.floor(Date.now()/1000);
const channelBase={
 signingKey,providerAccountId:"acct_p6one_fixture_constellation",providerCustomerId:"cus_p6one_fixture_constellation",
 providerContractId:"sub_p6one_fixture_constellation",organizationId,subscriptionId,
 prices:{
  price_p6one_fixture_month:{planVersionId:previousPlan,cycle:"monthly"},
  price_p6one_fixture_year:{planVersionId:nextPlan,cycle:"annual"},
 } as const,
};
const priceItem=(id:string,interval:string)=>({data:[{quantity:1,price:{id,recurring:{interval}}}]});
const fixture=()=>({
 object:"event",id:"evt_p6one_fixture_change",type:"customer.subscription.updated",created:now-120,livemode:false,
 account:channelBase.providerAccountId,
 data:{
  object:{object:"subscription",livemode:false,id:channelBase.providerContractId,customer:channelBase.providerCustomerId,
   items:priceItem("price_p6one_fixture_year","year")},
  previous_attributes:{items:priceItem("price_p6one_fixture_month","month")},
 },
});
const encode=(value:unknown)=>Buffer.from(JSON.stringify(value),"utf8");
const header=(raw:Uint8Array,timestamp=now,key=signingKey)=>
 "t="+timestamp+",v1="+createHmac("sha256",key).update(timestamp+".").update(raw).digest("hex");
const receipt={organization_id:organizationId,subscription_id:subscriptionId,applied:true};

test("the signed fixture sends the canonical plan/cycle transition only to the private command",async()=>{
 const raw=encode(fixture());
 const calls:Recipe.VerifiedProviderSubscriptionChange[]=[];
 const result=await ingestProviderSubscriptionRecipe(raw,header(raw),{...channelBase,apply:async change=>{
  calls.push(change);
  return receipt;
 }},now);
 assert.deepEqual(result,{status:"accepted",applied:true});
 assert.deepEqual(calls,[{
  organizationId,subscriptionId,providerContractId:channelBase.providerContractId,providerEventId:"evt_p6one_fixture_change",
  occurredAt:new Date((now-120)*1000).toISOString(),
  previousPlanVersionId:previousPlan,previousCycle:"monthly",nextPlanVersionId:nextPlan,nextCycle:"annual",
 }]);
 // The disposable harness receives the raw fixture and an ephemeral Vault equivalent.
 if(process.env.P6ONE_PROVIDER_RECIPE_OUTPUT)
  writeFileSync(process.env.P6ONE_PROVIDER_RECIPE_OUTPUT,JSON.stringify({
   change:calls[0],raw:raw.toString("utf8"),signature:header(raw),
   config:{
    ...calls[0],signingKey:signingKey.toString("utf8"),
    providerAccountId:channelBase.providerAccountId,providerCustomerId:channelBase.providerCustomerId,
    previousPriceId:"price_p6one_fixture_month",nextPriceId:"price_p6one_fixture_year",
    validFrom:new Date((now-180)*1000).toISOString(),validUntil:new Date((now+900)*1000).toISOString(),
   },
  })+"\n",{flag:"wx"});
});

test("signature failures, changed bytes and stale or future timestamps never reach the command",async()=>{
 const raw=encode(fixture());
 const channel={...channelBase,apply:async()=>assert.fail("invalid signature reached the command")};
 for(const [body,signature] of [
  [raw,header(raw,now,randomBytes(32))],
  [Buffer.concat([raw,Buffer.from(" ")]),header(raw)],
  [raw,header(raw,now-301)],
  [raw,header(raw,now+301)],
  [raw,header(raw)+",t="+now],
  [raw,""],
 ] as const){
  assert.deepEqual(await ingestProviderSubscriptionRecipe(body,signature,channel,now),{status:"invalid_signature"});
 }
});

test("live payloads, unrelated accounts and unrecognized contract or price never reach the command",async()=>{
 const channel={...channelBase,apply:async()=>assert.fail("invalid contract reached the command")};
 const original=fixture();
 for(const [value,status] of [
  [{...original,livemode:true},"invalid_event"],
  [{...original,account:"acct_p6one_fixture_other"},"unmatched_contract"],
  [{...original,data:{...original.data,object:{...original.data.object,id:"sub_p6one_fixture_other"}}},"unmatched_contract"],
  [{...original,data:{...original.data,object:{...original.data.object,customer:"cus_p6one_fixture_other"}}},"unmatched_contract"],
  [{...original,data:{...original.data,object:{...original.data.object,items:priceItem("price_p6one_fixture_unknown","year")}}},"invalid_change"],
  [{...original,data:{...original.data,object:{...original.data.object,items:priceItem("price_p6one_fixture_year","month")}}},"invalid_change"],
 ] as const){
  const raw=encode(value);
  assert.deepEqual(await ingestProviderSubscriptionRecipe(raw,header(raw),channel,now),{status});
 }
});

test("a receipt must match the linked contract and reports idempotence separately",async()=>{
 const raw=encode(fixture());
 const signed=header(raw);
 assert.deepEqual(await ingestProviderSubscriptionRecipe(raw,signed,
  {...channelBase,apply:async()=>({...receipt,subscription_id:organizationId})},now),{status:"unverified_receipt"});
 assert.deepEqual(await ingestProviderSubscriptionRecipe(raw,signed,
  {...channelBase,apply:async()=>({...receipt,applied:false})},now),{status:"accepted",applied:false});
});
