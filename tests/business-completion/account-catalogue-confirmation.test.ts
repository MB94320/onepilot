import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {accountCataloguePrice,getAccountCatalogCopy} from '../../src/components/profile/accountCatalogCopy.ts';

test('the selected annual or monthly price preserves the exact offer currency and does not fill a missing price',()=>{
 const plan={price_monthly:39.90,price_annual:349,currency:'EUR'};
 assert.deepEqual(accountCataloguePrice(plan,'annual'),{amount:349,currency:'EUR',cycle:'annual'});
 assert.deepEqual(accountCataloguePrice(plan,'monthly'),{amount:39.90,currency:'EUR',cycle:'monthly'});
 assert.deepEqual(accountCataloguePrice({...plan,price_annual:null,currency:'USD'},'annual'),{amount:null,currency:'USD',cycle:'annual'});
 assert.equal(getAccountCatalogCopy('FR').selection,'Offre sélectionnée');
 assert.equal(getAccountCatalogCopy('EN').proposedTerms,'Selected offer');
});

test('catalogue confirmation has one active drawer and restores the selected version after guarded cancellation',()=>{
 const page=readFileSync('src/components/profile/AccountSubscriptionPage.tsx','utf8');
 assert.match(page,/catalogOpen && !subscriptionOperation && <GoldenDrawer/);
 assert.match(page,/subscriptionOperation && <GoldenDrawer/);
 assert.match(page,/setCatalogReturnPlan\(plan\.plan_version_id\)/);
 assert.match(page,/item\.plan_version_id===catalogReturnPlan/);
 assert.match(page,/ref=\{wasSelected\?returnFocus:undefined\}/);
 assert.match(page,/const selectedCard=returnFocus\.current;\s*\(selectedCard\?\.querySelector<HTMLButtonElement>\('button:not\(\[disabled\]\)'\)\?\?selectedCard\)\?\.focus\(\)/);
 assert.match(page,/onClose=\{closeSubscriptionOperation\}/);
 assert.match(page,/onCancel=\{closeSubscriptionOperation\}/);
 assert.match(page,/function closeSubscriptionOperation\(\)\{\s*if\(subscriptionMutation\.isPending\)return;[\s\S]*?setSubscriptionReason\(""\);\s*\}/);
 assert.match(page,/catalogCopy\.currentTerms[\s\S]*catalogCopy\.proposedTerms/);
 assert.match(page,/accountCataloguePrice\(confirmationPlan,confirmationCycle\)/);
 assert.doesNotMatch(page,/updateAccountWorkspace\([^\n]*subscriptionReason|localStorage.*subscriptionReason/);
});
