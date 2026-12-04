import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {adminCataloguePlanSelection,adminRequestedSubscriptionComparison,adminSubscriptionComparison,adminSubscriptionComparisonCopy,adminSubscriptionSelection,adminSubscriptionValue,adminSubscriptionWorkspaceDefaults} from '../../src/lib/admin/subscriptionComparison.ts';
import * as comparison from '../../src/lib/admin/subscriptionComparison.ts';
import * as adminContext from '../../src/lib/admin/adminContext.ts';
import * as invitations from '../../src/lib/admin/adminInvitationWorkspaceCopy.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import type {CommercialCatalogue,CommercialPlan} from '../../src/lib/subscription/commercial.ts';

const currentId='11111111-1111-4111-8111-111111111111';
const historicalId='22222222-2222-4222-8222-222222222222';
const plan=(id:string,status:'ACTIVE'|'RETIRED',version:number):CommercialPlan=>({
 id,plan_code:'pro',plan_name:'Pro',version,price_monthly:24.9,price_annual:249,currency:'EUR',included_seats:10,trial_days:14,
 benefits:[],recommended:false,quote_only:false,entitlements:[],pricing:{price_kind:'LAUNCH',status,guarantee_months:0,promotion_source:'catalogue',conditions_label:'Conditions',tax_basis:'HT',pricing_unit:'USER_LICENSE'},
});
const catalogue:CommercialCatalogue={
 plans:[plan(currentId,'ACTIVE',2),plan(historicalId,'RETIRED',1)],features:[],delivery_note:'Test catalogue',
 education_offer:{offer_key:'education',price_cents:0,currency:'EUR',status:'DRAFT',tax_basis:'TTC'},
};

test('subscription table and export share locale-aware state, cycle and UTC expiry',()=>{
 const end='2026-12-05T00:00:00Z';
 assert.equal(adminSubscriptionValue('status','trialing','FR'),'Essai');
 assert.equal(adminSubscriptionValue('status','trialing','EN'),'Trial');
 assert.equal(adminSubscriptionValue('billing_cycle','manual','EN'),'Manual');
 assert.equal(adminSubscriptionValue('ends_at',end,'FR'),'05/12/2026 · 00:00');
 assert.equal(adminSubscriptionValue('ends_at',end,'EN'),'2026/12/05 · 00:00');
 assert.equal(adminSubscriptionValue('ends_at',null,'EN'),'Not provided');
 assert.equal(adminSubscriptionComparisonCopy.EN.end,'Expiry (UTC)');
});

test('subscription comparison uses the exact current LIVE plan version only',()=>{
 assert.deepEqual(adminSubscriptionComparison({plan_version_id:currentId},catalogue,'LIVE'),{state:'available',planId:currentId});
 assert.deepEqual(adminSubscriptionComparison({plan_version_id:historicalId},catalogue,'LIVE'),{state:'unavailable',planId:historicalId});
 assert.deepEqual(adminSubscriptionComparison({plan_version_id:currentId},catalogue,'PREPARED'),{state:'unavailable',planId:currentId});
 assert.deepEqual(adminSubscriptionComparison({plan_version_id:'pro'},catalogue,'LIVE'),{state:'unavailable',planId:null});
 assert.deepEqual(adminCataloguePlanSelection('',catalogue,'LIVE'),{state:'none',planId:null});
});

test('selected contract, comparison and exact plan survive reload and close without losing unrelated state',()=>{
 const start=new URLSearchParams({page:'1',admin_subscription:historicalId,'table.admin-subscriptions.search':'Pro'});
 const open=new URLSearchParams(mergeWorkspaceQuery(start,adminSubscriptionWorkspaceDefaults,{admin_compare:'1',admin_plan:currentId}));
 assert.deepEqual(readWorkspaceQuery(open,adminSubscriptionWorkspaceDefaults),{admin_subscription:historicalId,admin_compare:'1',admin_plan:currentId});
 const contract={id:historicalId,plan_version_id:currentId};
 const selected=adminSubscriptionSelection([contract],open.getAll('admin_subscription'));
 const origin=adminSubscriptionComparison(selected,catalogue,'LIVE');
 assert.deepEqual(adminRequestedSubscriptionComparison(open.getAll('admin_plan'),catalogue,'LIVE',origin),{state:'available',planId:currentId});
 const closed=new URLSearchParams(mergeWorkspaceQuery(open,adminSubscriptionWorkspaceDefaults,{admin_compare:'',admin_plan:''}));
 assert.equal(closed.get('page'),'1');
 assert.equal(closed.get('table.admin-subscriptions.search'),'Pro');
 assert.equal(closed.get('admin_subscription'),historicalId);
 assert.equal(adminSubscriptionSelection([contract],closed.getAll('admin_subscription')),contract);
 assert.equal(closed.has('admin_compare'),false);
 assert.equal(closed.has('admin_plan'),false);
});

test('changing the comparison URL cannot substitute a different offer for the exact contract',()=>{
 const otherPlan='33333333-3333-4333-8333-333333333333';
 const source:CommercialCatalogue={...catalogue,plans:[...catalogue.plans,{...plan(otherPlan,'ACTIVE',2),plan_code:'solo'}]};
 const origin=adminSubscriptionComparison({plan_version_id:currentId},source,'LIVE');
 assert.deepEqual(adminRequestedSubscriptionComparison([otherPlan],source,'LIVE',origin),{state:'unavailable',planId:null});
 assert.deepEqual(adminRequestedSubscriptionComparison([currentId,currentId],source,'LIVE',origin),{state:'unavailable',planId:null});
 assert.deepEqual(adminRequestedSubscriptionComparison([currentId],source,'LIVE',adminSubscriptionComparison(null,source,'LIVE')),{state:'unavailable',planId:null});
 assert.deepEqual(adminRequestedSubscriptionComparison([otherPlan],source,'LIVE',null),{state:'available',planId:otherPlan});
});

test('the Admin drawer drills into an exact governed catalogue card with bilingual failure states',()=>{
 const workspace=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 const catalogueSource=readFileSync('src/components/admin/CommercialCatalogue.tsx','utf8');
 assert.match(workspace,/adminSubscriptionComparison\(selectedSubscription,model\.commercial,model\.commercialState\)/);
 assert.match(workspace,/admin_compare:'1',admin_plan:selectedSubscriptionComparison\.planId/);
 assert.doesNotMatch(workspace,/admin_subscription:'',admin_compare:'1',admin_plan:selectedSubscriptionComparison\.planId/);
 assert.match(workspace,/exactComparison\?null:selectedSubscription/);
 assert.match(workspace,/exactComparison&&selectedSubscription\?copy\.returnToContract/);
 assert.equal(adminSubscriptionComparisonCopy.FR.returnToContract,'Revenir au contrat');
 assert.equal(adminSubscriptionComparisonCopy.EN.returnToContract,'Back to contract');
 assert.match(workspace,/selectedPlanId=\{requestedComparison\.state==='available'\?requestedComparison\.planId:undefined\}/);
 assert.match(catalogueSource,/data-selected-plan=\{selected\?'true':undefined\}/);
 assert.match(catalogueSource,/aria-current=\{selected\?'true':undefined\}/);
 assert.doesNotMatch(workspace,/admin_plan:.*plan_name|admin_plan:.*plan_code/);
 assert.match(adminSubscriptionComparisonCopy.FR.planUnavailableDescription,/Aucune autre version/);
 assert.match(adminSubscriptionComparisonCopy.EN.planUnavailableDescription,/No other version/);
});

test('the mounted Admin comparison returns to the same contract after reload in both locales',()=>{
 const compiled=ts.transpileModule(readFileSync('src/components/admin/AdminWorkspace.tsx','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
 }).outputText;
 const require=createRequire(import.meta.url);
 const contract={id:historicalId,plan_version_id:currentId,plan_name:'Pro',plan_version:2,billing_cycle:'annual',status:'active'};
 const context=adminContext.resolveAdminContext({scope:'platform',actorId:historicalId,founder:true,tenant:null,membership:null,entitled:true,entitlements:[]});
 const container=({title,children,action}:React.PropsWithChildren<{title?:string;action?:React.ReactNode}>)=>React.createElement('section',{'aria-label':title},children,action);
 for(const language of ['FR','EN'] as const){
  const copy=adminSubscriptionComparisonCopy[language];
  const actions=new Map<string,()=>void>();
  let search=new URLSearchParams({admin_subscription:historicalId,'table.admin-subscriptions.search':'Pro'});
  const copyStub=()=>({});
  const localeStub={FR:{},EN:{}};
  let hostedDemo=false;
  const modules:Record<string,unknown>={
   'next/link':{default:'a'},'next/navigation':{useSearchParams:()=>search},
   '@/lib/subscription/manualDemoLicence':{manualDemoLicenceEnvironment:()=>hostedDemo},
   './AdminSaasControlPlane':{default:({operationsOnly,actorId}:{operationsOnly:boolean;actorId:string})=>
     React.createElement('span',{'data-demo-operations':operationsOnly ? actorId : 'full'})},
   '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>={})=>[{},(updates:Record<string,string>)=>{search=new URLSearchParams(mergeWorkspaceQuery(search,defaults,updates));}]},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   '@/components/p6/P6Primitives':{P6PageHeader:container,P6PageShell:container,P6Drawer:container,P6CoverageNotice:container,
    P6Button:({children,onClick}:React.PropsWithChildren<{onClick:()=>void}>)=>{if(typeof children==='string')actions.set(children,onClick);return React.createElement('button',null,children);}},
   '@/components/p6/P6DataTable':{P6DataTable:({selectedId}:{selectedId?:string})=>React.createElement('div',{'data-selected-contract':selectedId})},
   '@/lib/admin/subscriptionComparison':comparison,'@/lib/admin/adminContext':adminContext,
   '@/lib/admin/adminInvitationWorkspaceCopy':invitations,'@/lib/admin/adminAuditWorkspaceCopy':{adminAuditWorkspaceCopy:localeStub},
   '@/lib/admin/adminSessionsWorkspace':{adminSessionsCopy:localeStub},'@/lib/admin/adminUsersCopy':{adminUsersCopy:localeStub},
   '@/lib/admin/adminPresentation':{adminDisplay:(_key:string,value:unknown)=>value},
   './adminPrivacyWorkspace':{adminPrivacyCopy:copyStub,adminPrivacyPaginationSearch:(value:URLSearchParams)=>value},
   './adminOrganizationsWorkspace':{adminOrganizationsCopy:copyStub},'./adminSecurityWorkspace':{adminSecurityCopy:copyStub},
   './adminIdentityWorkspace':{adminIdentityCopy:copyStub},'./adminAlertsWorkspace':{adminAlertCopy:copyStub},
   './CurrentSubscription':{CurrentSubscription:()=>null},
   './AdminPlatformNavigation':{adminPlatformHelp:()=>null,AdminPlatformSectionSelector:()=>null},
   './CommercialCatalogue':{CommercialCatalogue:({selectedPlanId}:{selectedPlanId?:string})=>React.createElement('div',{'data-selected-plan':selectedPlanId})},
  };
  const exports:Record<string,unknown>={};
  new Function('require','exports',compiled)((id:string)=>modules[id]??(id.startsWith('.')||id.startsWith('@/')?{}:require(id)),exports);
  const Workspace=exports.AdminWorkspace as React.ComponentType<{context:adminContext.AdminContext;section:string;model:object}>;
  const model={scope:'platform',activeTenantId:null,rows:[contract],commercial:catalogue,commercialState:'LIVE',page:0,pageSize:50,total:1,limited:false};
  const render=()=>{
   actions.clear();
   return renderToStaticMarkup(React.createElement(Workspace,{context,section:'subscriptions',model}));
  };
  assert.ok(render().includes(`aria-label="${copy.details}"`));
  assert.doesNotMatch(render(),/data-demo-operations/);
  hostedDemo=true;
  assert.ok(render().includes(`data-demo-operations="${historicalId}"`));
  hostedDemo=false;
  assert.ok(actions.has(copy.compareExact));
  actions.get(copy.compareExact)?.();
  search=new URLSearchParams(search.toString());
  const open=render();
  assert.ok(open.includes(`data-selected-plan="${currentId}"`));
  assert.ok(open.includes(`data-selected-contract="${historicalId}"`));
  assert.ok(!open.includes(`aria-label="${copy.details}"`));
  assert.ok(actions.has(copy.returnToContract));
  actions.get(copy.returnToContract)?.();
  assert.equal(search.get('table.admin-subscriptions.search'),'Pro');
  assert.equal(search.has('admin_plan'),false);
  assert.ok(render().includes(`aria-label="${copy.details}"`));
  search.set('admin_subscription',currentId);
  search.set('admin_compare','1');
  search.set('admin_plan',currentId);
  const missing=render();
  assert.ok(missing.includes(`aria-label="${copy.unavailable}"`));
  assert.doesNotMatch(missing,/data-selected-plan=|data-selected-contract=/);
  assert.ok(actions.has(copy.back));
  actions.get(copy.back)?.();
  assert.equal(search.has('admin_subscription'),false);
  assert.equal(search.get('table.admin-subscriptions.search'),'Pro');
 }
});
