import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { accountSubscriptionSummary, getAccountSubscriptionSummaryCopy } from '../../src/components/profile/accountSubscriptionSummaryCopy.ts';
import { normalizeCanonicalSubscription } from '../../src/lib/subscription/canonicalSubscription.ts';

test('localized summary selects only the subscribed price and retains the source currency',()=>{
  const contract=normalizeCanonicalSubscription('tenant-a',{
    subscription_id:'legacy-contract', plan_name:'Business 360', plan_version:2, status:'active', billing_cycle:'annual',
    price_monthly:39.90, price_annual:399, currency:'EUR', current_period_start:'2026-01-03', current_period_end:'2027-01-03',
  });
  const fr=accountSubscriptionSummary(contract,'FR');
  const en=accountSubscriptionSummary(contract,'EN');
  assert.match(fr.referencePrice,/399,00\s+€ \/ an/);
  assert.match(en.referencePrice,/€399\.00 \/ year/);
  assert.equal(fr.due,'03/01/2027');
  assert.equal(en.due,'2027/01/03');
  assert.deepEqual(en.status,{label:'Active',tone:'success',semanticValue:'active'});
  assert.match(accountSubscriptionSummary({...contract,billingCycle:'monthly',currency:'USD'},'EN').referencePrice,/\$39\.90 \/ month/);
  assert.equal(accountSubscriptionSummary({...contract,priceAnnual:null},'EN').referencePrice,'Not configured');
  assert.match(accountSubscriptionSummary({...contract,priceAnnual:0},'EN').referencePrice,/€0\.00 \/ year/);
});

test('the subscribed summary distinguishes cancellation date, unknown state and unavailable contract',()=>{
  const contract=normalizeCanonicalSubscription('tenant-a',{subscription_id:'known',billing_cycle:'manual',status:'cancel_at_period_end',current_period_end:'2027-01-03'});
  assert.equal(accountSubscriptionSummary(contract,'EN').renewal,'Cancellation scheduled for 2027/01/03');
  assert.equal(accountSubscriptionSummary({...contract,currentPeriodEnd:null},'FR').renewal,'Résiliation en fin de période');
  assert.equal(accountSubscriptionSummary({...contract,status:'__proto__'},'EN').status.label,'Unknown status');
  assert.equal(accountSubscriptionSummary(contract,'EN').cycle,'Manual');
  assert.equal(getAccountSubscriptionSummaryCopy('EN').unavailable,'Subscription unavailable');
  assert.equal(getAccountSubscriptionSummaryCopy('FR').none,'Aucun abonnement confirmé');
  const page=readFileSync('src/components/profile/AccountSubscriptionPage.tsx','utf8');
  const summary=readFileSync('src/components/profile/AccountSubscriptionSummary.tsx','utf8');
  assert.match(page,/subscriptionPanel==='subscription'&&<AccountSubscriptionSummary subscription=\{canonicalSubscription\}/);
  assert.match(summary,/!error&&subscription\?\.subscriptionId\?accountSubscriptionSummary\(subscription,language\):null/);
  assert.match(summary,/error\?<P6CoverageNotice[\s\S]*:loading\?<p role="status"[\s\S]*:!details\?<P6EmptyState/);
});
