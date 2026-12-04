import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {adminSubscriptionEntitlementCoverage,adminSubscriptionEntitlementSource} from '../../src/lib/admin/subscriptionEntitlementCoverage.ts';
import {resolveAdminContext} from '../../src/lib/admin/adminContext.ts';

const versionA='11111111-1111-4111-8111-111111111111';
const versionB='22222222-2222-4222-8222-222222222222';

test('subscription coverage reconciles dot and legacy colon module keys without enabling features',()=>{
 assert.deepEqual(adminSubscriptionEntitlementCoverage(
  ['module.projects','module:finance','feature.ai_essential','module.projects'],
  ['module:projects','module.finance','feature.ai_essential'],
 ),{
  state:'aligned',planModules:['module.finance','module.projects'],canonicalModules:['module.finance','module.projects'],missingFromCanonical:[],unexpectedInCanonical:[],
 });
});

test('subscription coverage exposes both directions of a plan registry drift',()=>{
 const coverage=adminSubscriptionEntitlementCoverage(
  ['module.projects','module.finance'],
  ['module.projects','module.documents'],
 );
 assert.equal(coverage.state,'drift');
 assert.deepEqual(coverage.missingFromCanonical,['module.finance']);
 assert.deepEqual(coverage.unexpectedInCanonical,['module.documents']);
});

test('missing or non-array sources remain unavailable and never become confirmed zero coverage',()=>{
 assert.equal(adminSubscriptionEntitlementCoverage(null,[]).state,'unavailable');
 assert.equal(adminSubscriptionEntitlementCoverage([],null).state,'unavailable');
 assert.deepEqual(adminSubscriptionEntitlementCoverage([],[]),{
  state:'aligned',planModules:[],canonicalModules:[],missingFromCanonical:[],unexpectedInCanonical:[],
 });
});

test('canonical entitlements are exposed only for the exact displayed plan version',()=>{
 const entitlements=['module.projects'];
 assert.equal(adminSubscriptionEntitlementSource(versionA,versionB,entitlements),null);
 assert.equal(adminSubscriptionEntitlementSource(versionA,null,entitlements),null);
 assert.equal(adminSubscriptionEntitlementSource('pro',versionA,entitlements),null);
 assert.equal(adminSubscriptionEntitlementSource(versionA,versionA.toUpperCase(),entitlements),entitlements);
 const context=resolveAdminContext({scope:'tenant',actorId:'actor',founder:true,tenant:{id:'tenant',name:'Tenant',reference:'tenant'},membership:null,entitled:true,entitlements,entitlementPlanVersionId:versionA});
 assert.equal(context.entitlementPlanVersionId,versionA);
});

test('the active Admin subscription route reconciles tenant context only and localizes the new state',()=>{
 const workspace=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 const subscription=readFileSync('src/components/admin/CurrentSubscription.tsx','utf8');
 const serverContext=readFileSync('src/lib/server/admin/context.ts','utf8');
 assert.match(workspace,/canonicalEntitlements=\{context\.scope==='tenant'\?context\.entitlements:null\}/);
 assert.match(workspace,/canonicalPlanVersionId=\{context\.scope==='tenant'\?context\.entitlementPlanVersionId:null\}/);
 assert.match(workspace,/language=\{language\}/);
 assert.match(subscription,/adminSubscriptionEntitlementSource\(row\.plan_version_id,canonicalPlanVersionId,canonicalEntitlements\)/);
 assert.match(serverContext,/entitlementPlanVersionId = entitlementRows\?\.length \? subscription\.data\?\.plan_version_id \?\? null : null/);
 assert.match(subscription,/Plan modules match the canonical entitlement registry/);
 assert.match(subscription,/Les modules du plan correspondent au registre canonique des entitlements/);
 assert.doesNotMatch(subscription,/canonicalEntitlements.*(?:set|insert|update|upsert|delete)/i);
});
