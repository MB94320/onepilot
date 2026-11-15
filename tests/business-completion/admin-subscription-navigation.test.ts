import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {adminSubscriptionComparisonCopy,adminSubscriptionSelection} from '../../src/lib/admin/subscriptionComparison.ts';

test('subscription detail and catalogue comparison persist independently after reload',()=>{
 const defaults={admin_subscription:'',admin_compare:''};
 const id='11111111-1111-4111-8111-111111111111';
 const open=new URLSearchParams(mergeWorkspaceQuery(new URLSearchParams('page=1'),defaults,{admin_subscription:id,admin_compare:'1'}));
 assert.deepEqual(readWorkspaceQuery(open,defaults),{admin_subscription:id,admin_compare:'1'});
 const close=new URLSearchParams(mergeWorkspaceQuery(open,defaults,{admin_subscription:''}));
 assert.equal(close.get('admin_compare'),'1');
 assert.equal(close.get('page'),'1');
 assert.equal(close.has('admin_subscription'),false);
});

test('live Admin subscriptions resolve details against the verified server lot only',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/admin/abonnements/page.tsx','utf8');
 const adminRoute=readFileSync('src/components/admin/AdminRoute.tsx','utf8');
 const workspace=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 assert.match(route,/<AdminRoute scope="tenant" reference=\{orgId\} section="subscriptions"/);
 assert.match(adminRoute,/readAdminSection\(context,authorizedSection/);
 assert.match(workspace,/adminSubscriptionSelection\(model\.rows,subscriptionValues\)/);
 assert.match(workspace,/subscriptionValues\.length>0&&!selectedSubscription&&<P6CoverageNotice/);
 const row={id:'11111111-1111-4111-8111-111111111111',plan_version_id:'22222222-2222-4222-8222-222222222222'};
 assert.equal(adminSubscriptionSelection([row],[row.id]),row);
 assert.equal(adminSubscriptionSelection([],[row.id]),null);
 assert.equal(adminSubscriptionSelection([row],[row.id,row.id]),null);
 assert.equal(adminSubscriptionSelection([row,row],[row.id]),null);
 assert.equal(adminSubscriptionComparisonCopy.EN.unavailable,'Contract unavailable');
 assert.equal(adminSubscriptionComparisonCopy.FR.unavailable,'Contrat indisponible');
 assert.doesNotMatch(workspace,/fetch\(|createClient|service_role/);
});
