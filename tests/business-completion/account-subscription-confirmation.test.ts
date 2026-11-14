import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {normalizeCanonicalSubscription} from '../../src/lib/subscription/canonicalSubscription.ts';
import {accountSubscriptionConfirmed,accountSubscriptionReceipt} from '../../src/lib/subscription/accountSubscriptionConfirmation.ts';
import {accountCatalogCycle,accountCatalogQueryDefaults,getAccountCatalogCopy} from '../../src/components/profile/accountCatalogCopy.ts';
import {accountSeatUsagePresentation,getAccountSeatUsageCopy} from '../../src/components/profile/accountSeatUsageCopy.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const receipt={subscription_id:'new-contract',operation:'CHANGE_PLAN',plan_key:'team',billing_cycle:'annual',status:'active'};

test('the subscription response must identify a new contract and the requested command',()=>{
 assert.equal(accountSubscriptionReceipt(null,'CHANGE_PLAN','old-contract'),null);
 assert.equal(accountSubscriptionReceipt({...receipt,subscription_id:'old-contract'},'CHANGE_PLAN','old-contract'),null);
 assert.equal(accountSubscriptionReceipt({...receipt,operation:'REACTIVATE'},'CHANGE_PLAN','old-contract'),null);
 assert.equal(accountSubscriptionReceipt({...receipt,operation:'CANCEL_AT_PERIOD_END'},'CANCEL_AT_PERIOD_END','old-contract'),null);
 assert.equal(accountSubscriptionReceipt({...receipt,operation:'REACTIVATE',status:'cancel_at_period_end'},'REACTIVATE','old-contract'),null);
 assert.ok(accountSubscriptionReceipt(receipt,'CHANGE_PLAN','old-contract'));
});

test('readback must identify the current receipt, tenant, plan version, cycle and status',()=>{
 const parsed=accountSubscriptionReceipt(receipt,'CHANGE_PLAN','old-contract')!;
 const observed=normalizeCanonicalSubscription('tenant-a',{
  tenant_id:'tenant-a',subscription_id:'new-contract',plan_version_id:'team-v2',plan_key:'team',billing_cycle:'annual',status:'active',
 });
 const expected={organizationId:'tenant-a',planVersionId:'team-v2',billingCycle:'annual'};
 assert.equal(accountSubscriptionConfirmed(parsed,observed,expected),true);
 for(const alternative of [
  {tenantId:'tenant-b'},{subscriptionId:'old-contract'},{planCode:'other'},
  {planVersionId:'team-v3'},{billingCycle:'monthly'},{status:'cancel_at_period_end'},
 ])assert.equal(accountSubscriptionConfirmed(parsed,{...observed,...alternative},expected),false);
});

test('the live Account command uses exact readback and pauses resubmission after an uncertain outcome',()=>{
 const source=readFileSync('src/components/profile/AccountSubscriptionPage.tsx','utf8');
 assert.match(source,/draft\.tenantId!==organizationId\|\|draft\.previousId!==previousId/);
 assert.match(source,/const before=await fetchCanonicalSubscription\(client,organizationId\)[\s\S]*?"operate_tenant_subscription"[\s\S]*?const observed=await fetchCanonicalSubscription\(client,organizationId\)/);
 assert.match(source,/if\(!accountSubscriptionConfirmed\(receipt,observed,expected\)\)throw new Error\(commandCopy\.unconfirmed\)/);
 assert.match(source,/setUnconfirmedTenant\(organizationId\)/);
 assert.match(source,/retry:false/);
 assert.match(source,/disabledReason=\{subscriptionCommandDisabledReason\}/);
 assert.match(source,/onSuccess: \(confirmed\) => \{\s+queryClient\.setQueryData\(canonicalSubscriptionQueryKey\(confirmed\.tenantId\),confirmed\)/);
});

test('Account restores the annual comparison after reload and preserves the selected view and other query context',()=>{
 const defaults=accountCatalogQueryDefaults;
 const initial=new URLSearchParams('account.view=usage&locale=en&account.catalogue=1');
 const annual=mergeWorkspaceQuery(initial,defaults,{'account.catalogue.cycle':'annual'});
 const reload=new URLSearchParams(annual);
 assert.equal(accountCatalogCycle(reload.getAll('account.catalogue.cycle')),'annual');
 assert.equal(readWorkspaceQuery(reload,defaults)['account.catalogue'],'1');
 assert.equal(readWorkspaceQuery(reload,defaults)['account.view'],'usage');
 assert.equal(reload.get('locale'),'en');
 const closed=new URLSearchParams(mergeWorkspaceQuery(reload,defaults,{'account.catalogue':''}));
 assert.equal(closed.has('account.catalogue'),false);
 assert.equal(accountCatalogCycle(closed.getAll('account.catalogue.cycle')),'annual');
 const monthly=new URLSearchParams(mergeWorkspaceQuery(closed,defaults,{'account.catalogue.cycle':''}));
 assert.equal(monthly.has('account.catalogue.cycle'),false);
 assert.equal(accountCatalogCycle(monthly.getAll('account.catalogue.cycle')),'monthly');
 for(const values of [['week'],['annual','annual'],['annual','monthly']])assert.equal(accountCatalogCycle(values),'monthly');
 assert.equal(getAccountCatalogCopy('FR').annual,'Annuel');
 assert.equal(getAccountCatalogCopy('EN').annual,'Annual');
 const route=readFileSync('src/app/[orgId]/(protected)/account/page.tsx','utf8');
 const page=readFileSync('src/components/profile/AccountSubscriptionPage.tsx','utf8');
 assert.match(route,/<AccountSubscriptionPage params=\{params\}/);
 assert.match(page,/accountCatalogCycle\(searchParams\.getAll\('account\.catalogue\.cycle'\)\)/);
 assert.match(page,/<P6ViewSwitcher value=\{catalogCycle\} onChange=\{setCatalogCycle\}/);
 assert.match(page,/const selectedPrice = accountCataloguePrice\(item,catalogCycle\)\.amount/);
});

test('seat usage distinguishes confirmed zero from unavailable, restricted and missing measures',()=>{
 const input={contextLoading:false,contextFailed:false,usageLoading:false,usageFailed:false,
  subscription:{seatsLimit:50,seatsUsed:null,seatsReserved:0,seatsAvailable:null}};
 const visible=(presentation:ReturnType<typeof accountSeatUsagePresentation>)=>presentation.measures.map(item=>item.value);
 const denied=accountSeatUsagePresentation({...input,usage:{state:'forbidden'}});
 assert.equal(denied.state,'forbidden');
 assert.deepEqual(visible(denied),[50,null,0,null]);
 assert.equal(accountSeatUsagePresentation({...input,usageLoading:true}).state,'loading');
 assert.equal(accountSeatUsagePresentation({...input,usage:{state:'missing'}}).state,'missing');
 const verified={state:'available',seatsLimit:50,seatsUsed:5,seatsReserved:0,seatsAvailable:45} as const;
 const ready=accountSeatUsagePresentation({...input,usage:verified});
 assert.equal(ready.state,'ready');
 assert.deepEqual(visible(ready),[50,5,0,45]);
 assert.deepEqual(visible(accountSeatUsagePresentation({...input,usage:verified,contextFailed:true})),[null,null,null,null]);
 assert.deepEqual(visible(accountSeatUsagePresentation({...input,usage:verified,usageFailed:true})),[50,null,0,null]);
 assert.deepEqual(visible(accountSeatUsagePresentation({...input,subscription:{seatsLimit:-1,seatsUsed:2.5,seatsReserved:0,seatsAvailable:null}})),[null,null,0,null]);
});

test('the active seat usage workflow renders Golden KPIs and localized state with guarded retry and return',()=>{
 const page=readFileSync('src/components/profile/AccountSubscriptionPage.tsx','utf8');
 const panel=readFileSync('src/components/profile/AccountSeatUsagePanel.tsx','utf8');
 assert.match(page,/subscriptionPanel==='usage'&&<AccountSeatUsagePanel/);
 assert.match(page,/enabled:canReadSeatComplement,[\s\S]*queryFn:\(\)=>fetchCanonicalSeatUsage/);
 assert.match(page,/if\(canonicalSubscriptionQuery\.isError\|\|!canReadSeatComplement\)\{void canonicalSubscriptionQuery\.refetch\(\);return;\}/);
 assert.match(page,/adminHref=\{adminSubscriptionHref\?\?undefined\}/);
 assert.match(page,/accessReadReady&&canonicalSubscriptionReady&&canManageAccess/);
 assert.match(page,/onViewSubscription=\{\(\)=>setSubscriptionPanel\('subscription'\)\}/);
 assert.match(panel,/<P6KpiGrid>\{presentation\.measures\.map/);
 assert.match(panel,/value===null\?copy\.unavailableValue:formatP6Number\(value,\{locale\}\)/);
 assert.equal(getAccountSeatUsageCopy('FR').measures.seatsReserved.label,'Invitations réservées');
 assert.equal(getAccountSeatUsageCopy('EN').measures.seatsReserved.label,'Seats reserved');
});
