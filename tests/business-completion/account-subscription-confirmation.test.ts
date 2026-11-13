import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {normalizeCanonicalSubscription} from '../../src/lib/subscription/canonicalSubscription.ts';
import {accountSubscriptionConfirmed,accountSubscriptionReceipt} from '../../src/lib/subscription/accountSubscriptionConfirmation.ts';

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
