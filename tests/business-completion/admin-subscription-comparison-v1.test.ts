import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {adminCataloguePlanSelection,adminSubscriptionComparison,adminSubscriptionComparisonCopy,adminSubscriptionWorkspaceDefaults} from '../../src/lib/admin/subscriptionComparison.ts';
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

test('subscription comparison uses the exact current LIVE plan version only',()=>{
 assert.deepEqual(adminSubscriptionComparison({plan_version_id:currentId},catalogue,'LIVE'),{state:'available',planId:currentId});
 assert.deepEqual(adminSubscriptionComparison({plan_version_id:historicalId},catalogue,'LIVE'),{state:'unavailable',planId:historicalId});
 assert.deepEqual(adminSubscriptionComparison({plan_version_id:currentId},catalogue,'PREPARED'),{state:'unavailable',planId:currentId});
 assert.deepEqual(adminSubscriptionComparison({plan_version_id:'pro'},catalogue,'LIVE'),{state:'unavailable',planId:null});
 assert.deepEqual(adminCataloguePlanSelection('',catalogue,'LIVE'),{state:'none',planId:null});
});

test('selected contract, comparison and exact plan survive reload and close without losing unrelated state',()=>{
 const start=new URLSearchParams('page=1');
 const open=new URLSearchParams(mergeWorkspaceQuery(start,adminSubscriptionWorkspaceDefaults,{admin_subscription:historicalId,admin_compare:'1',admin_plan:currentId}));
 assert.deepEqual(readWorkspaceQuery(open,adminSubscriptionWorkspaceDefaults),{admin_subscription:historicalId,admin_compare:'1',admin_plan:currentId});
 const closed=new URLSearchParams(mergeWorkspaceQuery(open,adminSubscriptionWorkspaceDefaults,{admin_compare:'',admin_plan:''}));
 assert.equal(closed.get('page'),'1');
 assert.equal(closed.get('admin_subscription'),historicalId);
 assert.equal(closed.has('admin_compare'),false);
 assert.equal(closed.has('admin_plan'),false);
});

test('the Admin drawer drills into an exact governed catalogue card with bilingual failure states',()=>{
 const workspace=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 const catalogueSource=readFileSync('src/components/admin/CommercialCatalogue.tsx','utf8');
 assert.match(workspace,/adminSubscriptionComparison\(selectedSubscription,model\.commercial,model\.commercialState\)/);
 assert.match(workspace,/admin_subscription:'',admin_compare:'1',admin_plan:selectedSubscriptionComparison\.planId/);
 assert.match(workspace,/selectedPlanId=\{requestedComparison\.state==='available'\?requestedComparison\.planId:undefined\}/);
 assert.match(catalogueSource,/data-selected-plan=\{selected\?'true':undefined\}/);
 assert.match(catalogueSource,/aria-current=\{selected\?'true':undefined\}/);
 assert.doesNotMatch(workspace,/admin_plan:.*plan_name|admin_plan:.*plan_code/);
 assert.match(adminSubscriptionComparisonCopy.FR.planUnavailableDescription,/Aucune autre version/);
 assert.match(adminSubscriptionComparisonCopy.EN.planUnavailableDescription,/No other version/);
});
