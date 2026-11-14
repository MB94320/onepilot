import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {aiBudget,licenseAccounting,contractualAmount,quotaStage,quotaDecision,reserveQuota,renewQuota,routeAi,quotaMessage,contributionMargin,paymentCost,type QuotaState} from '../../src/lib/subscription/economics.ts';
import {executeGuardedAi,executeGuardedAiResult,type AiRepository,type BoundedAiProvider,type TrustedAiPolicy} from '../../src/lib/server/subscription/aiExecutionCore.ts';
const now=Date.parse('2026-10-02T00:00:00Z');
const state:QuotaState={tenantId:'A',userId:'userA',subscriptionId:'subA',periodId:'2026-10',startsAt:'2026-10-01T00:00:00.000Z',resetAt:'2026-11-01T00:00:00.000Z',allocation:100,consumed:0,reserved:0,providerCostMicros:0,reservedCostMicros:0,hardCapMicros:1592000,last7DaysUsage:0};
test('5% target and 8% maximum use actual CA HT; Solo never gets an AI budget',()=>{assert.deepEqual(aiBudget(1990,'pro'),{targetMicros:995000,hardCapMicros:1592000});assert.deepEqual(aiBudget(990,'solo'),{targetMicros:0,hardCapMicros:0});assert.throws(()=>aiBudget(-1,'pro'));});
test('licences 10/8/1/1 distinct from technical 50, contractual bill 50 x 39.90',()=>{assert.deepEqual(licenseAccounting(10,8,1,50),{licensed:10,used:8,reserved:1,available:1,technicalLimit:50,overCapacity:false});assert.equal(licenseAccounting(null,5,0,50).available,null);assert.equal(contractualAmount(3990,50),199500);assert.equal(licenseAccounting(1,1,0,1).available,0);});
test('all quota thresholds and pacing are deterministic',()=>{for(const [usage,tone]of [[59,'normal'],[60,'info'],[80,'warning'],[95,'critical'],[100,'blocked'],[101,'blocked']] as const)assert.equal(quotaStage(usage,100),tone);assert.equal(quotaDecision({...state,last7DaysUsage:31},{units:1,costCeilingMicros:1},now).pacing,true);assert.equal(quotaDecision({...state,last7DaysUsage:30},{units:1,costCeilingMicros:1},now).pacing,false);});
test('quota equality, upper estimate+tools and in-flight cost all deny before spending',()=>{assert.equal(quotaDecision({...state,consumed:100},{units:1,costCeilingMicros:1},now).code,'QUOTA_EXHAUSTED');assert.equal(quotaDecision({...state,providerCostMicros:state.hardCapMicros},{units:1,costCeilingMicros:1},now).code,'AI_BUDGET_EXHAUSTED');assert.equal(quotaDecision({...state,reservedCostMicros:state.hardCapMicros},{units:1,costCeilingMicros:1},now).allowed,false);assert.equal(quotaDecision(state,{units:1,costCeilingMicros:0},now).allowed,false);assert.equal(quotaDecision(state,{units:1,costCeilingMicros:1},now).allowed,true);});
test('renewal creates a new monthly period; old records are not reset in-place or erased',()=>{const at=Date.parse(state.resetAt);assert.equal(quotaDecision(state,{units:1,costCeilingMicros:1},at).code,'PERIOD_RESET_REQUIRED');const renewed=renewQuota({...state,consumed:100},{periodId:'2026-11',startsAt:state.resetAt,allocation:100,hardCapMicros:1592000},at);assert.equal(renewed.consumed,0);assert.equal(renewed.resetAt,'2026-12-01T00:00:00.000Z');assert.equal(state.periodId,'2026-10');assert.throws(()=>renewQuota(state,{periodId:'2026-11',startsAt:state.resetAt,allocation:100,hardCapMicros:1},now));assert.throws(()=>renewQuota({...state,reserved:1},{periodId:'2026-11',startsAt:state.resetAt,allocation:100,hardCapMicros:1},at));});
test('Luna default; Sol requires server-classified complex authority, pacing throttles non-essential',()=>{assert.equal(routeAi('pro',false,false,false),'luna');assert.equal(routeAi('pro',true,false,true),'sol');assert.equal(routeAi('business-360',true,true,false),'luna');assert.equal(routeAi('business-360',true,true,true),'sol');assert.throws(()=>routeAi('solo',true,false,true));assert.match(quotaMessage('pro',state.resetAt),/01\/11\/2026/);assert.match(quotaMessage('business-360',state.resetAt),/administrateur/);});
test('real server boundary: unavailable/Solo/foreign authority never invokes a provider',async()=>{
 let invoked=0;const base:TrustedAiPolicy={tenantId:'A',userId:'userA',subscriptionId:'subA',plan:'pro',available:false,allowed:true,complexAuthorized:false,essentialTask:false,pacing:false};
 const provider:BoundedAiProvider={ceiling:async()=>({units:1,costCeilingMicros:10}),invoke:async()=>{invoked++;throw Error('SHOULD_NEVER_CALL');}};
 for(const override of [{},{plan:'solo' as const,available:true},{tenantId:'B',available:true}]){const repository:AiRepository={resolveAuthenticatedPolicy:async()=>({...base,...override}),reserve:async()=>{throw Error('SHOULD_NEVER_RESERVE');},settle:async()=>{}};await assert.rejects(()=>executeGuardedAi({tenantId:'A',feature:'ai.synthesis',prompt:'Local proof'},repository,provider));}
 assert.equal(invoked,0);
});
test('concurrent requests under an atomic repository cannot overspend tenant/user allocation',async()=>{
 let current={...state,allocation:1};let calls=0;const policy:TrustedAiPolicy={tenantId:'A',userId:'userA',subscriptionId:'subA',plan:'pro',available:true,allowed:true,complexAuthorized:false,essentialTask:false,pacing:false};
 const repository:AiRepository={resolveAuthenticatedPolicy:async()=>policy,reserve:async(_p,request)=>{current=reserveQuota(current,request,now);return {id:'reservation1',state:current};},settle:async(_id,ledger)=>{assert.equal(ledger.tenantId,'A');assert.equal(ledger.userId,'userA');assert.equal(ledger.periodId,'2026-10');}};
 const provider:BoundedAiProvider={ceiling:async()=>({units:1,costCeilingMicros:10}),invoke:async()=>{calls++;return {agent:null,provider:'LOCAL_TEST_ONLY',model:'luna',inputTokens:1,cachedInputTokens:0,outputTokens:1,toolCostMicros:0,estimatedProviderCostMicros:10,occurredAt:new Date(now).toISOString()};}};
 const results=await Promise.allSettled([1,2,3].map(()=>executeGuardedAi({tenantId:'A',feature:'ai.synthesis',prompt:'Local proof'},repository,provider)));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(calls,1);assert.equal(current.reserved,1);assert.equal(current.reservedCostMicros,10);
});
test('financial analytics honest null; configurable card/Billing/SEPA fee contract only',()=>{assert.equal(contributionMargin({revenueHtMicros:null,paymentFeesMicros:0,aiProviderCostMicros:0,infraAllocationMicros:0,supportCostMicros:0}),null);assert.equal(contributionMargin({revenueHtMicros:100,paymentFeesMicros:1,aiProviderCostMicros:5,infraAllocationMicros:2,supportCostMicros:2}),90);assert.equal(paymentCost(10000,{method:'SEPA',processingBasisPoints:0,fixedFeeCents:35,maximumFeeCents:null,billingBasisPoints:0,effectiveFrom:'2026-10-02',source:'LOCAL_TEST_NOT_VENDOR_RATE'}),35);});
test('Solo card hides IA; Education and unit metadata visible; subscription comes first, compare voluntary',()=>{
 const ui=fs.readFileSync('src/components/admin/CommercialCatalogue.tsx','utf8');assert.match(ui,/plan.plan_code!=='solo'/);assert.doesNotMatch(ui,/Sans IA/);assert.match(ui,/Tarif Education/);assert.match(ui,/Sous réserve d’éligibilité/);assert.match(ui,/pricing.tax_basis/);assert.match(ui,/USER_LICENSE/);
 const admin=fs.readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');assert.ok(admin.indexOf('<CurrentSubscription')<admin.indexOf('<CommercialCatalogue'));assert.match(admin,/compareOpen/);assert.match(admin,/copy\.compare/);assert.match(fs.readFileSync('src/lib/admin/subscriptionComparison.ts','utf8'),/Comparer les offres/);
 const current=fs.readFileSync('src/components/admin/CurrentSubscription.tsx','utf8');assert.match(current,/row.billing_cycle==='annual'/);assert.match(current,/Ancien tarif souscrit \/ version précédente/);assert.match(current,/Contrat non renseigné/);assert.doesNotMatch(current,/65 %/);
});
test('canonical fine entitlements: Pro capacity+essential quality; advanced quality/finance Business only',()=>{
 const snapshot=JSON.parse(fs.readFileSync('src/lib/subscription/prepared-catalogue.json','utf8'));
 for(const p of snapshot.plans){const enabled=(key:string)=>p.entitlements.find((e:{key:string})=>e.key===key)?.enabled;assert.equal(enabled('feature.capacity_simple'),p.plan_code!=='solo');assert.equal(enabled('feature.quality_essential'),p.plan_code!=='solo');assert.equal(enabled('feature.quality_advanced'),['business-360','enterprise'].includes(p.plan_code));}
 const sql=fs.readFileSync('docs/p6one-v18/candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql','utf8');assert.match(sql,/AS RESTRICTIVE FOR SELECT/);assert.match(sql,/project_audit_responses/);assert.match(sql,/LICENSE_CONTRACT_REQUIRED/);assert.match(sql,/LICENSE_LIMIT/);
});

test('la réponse structurée reste indisponible si le journal de consommation ne peut pas être finalisé',async()=>{
 const request={tenantId:'A',feature:'ai.synthesis',prompt:'Contrat de test local'};
 const policy:TrustedAiPolicy={tenantId:'A',userId:'userA',subscriptionId:'subA',plan:'pro',available:true,allowed:true,complexAuthorized:false,essentialTask:false,pacing:false};
 const order:string[]=[];
 const repository:AiRepository={
  resolveAuthenticatedPolicy:async()=>policy,
  reserve:async()=>{order.push('reserve');return {id:'reservation1',state};},
  settle:async()=>{order.push('settle');throw Error('LEDGER_UNAVAILABLE');},
 };
 const provider={
  ceiling:async()=>({units:1,costCeilingMicros:10}),
  invoke:async()=>{
   order.push('invoke');
   const usage={agent:null,provider:'LOCAL_TEST_ONLY',model:'luna' as const,inputTokens:1,cachedInputTokens:0,outputTokens:1,toolCostMicros:0,estimatedProviderCostMicros:10,occurredAt:new Date(now).toISOString()};
   return {usage,result:{references:['project:test']}};
  },
 };
 await assert.rejects(executeGuardedAiResult(request,repository,provider),/LEDGER_UNAVAILABLE/);
 assert.deepEqual(order,['reserve','invoke','settle']);
 const confirmed=await executeGuardedAiResult(request,{...repository,settle:async()=>{order.push('settled');}},provider);
 assert.deepEqual(confirmed.result.references,['project:test']);
 assert.equal(confirmed.ledger.tenantId,'A');
 assert.equal(order.at(-1),'settled');
});
