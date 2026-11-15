import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {accountSubscriptionAdminHref} from '../../src/lib/subscription/accountSubscriptionNavigation.ts';
import {adminSubscriptionSelection} from '../../src/lib/admin/subscriptionComparison.ts';

const subscriptionId='11111111-1111-4111-8111-111111111111';

test('Account opens only the exact canonical contract in the Admin register',()=>{
 assert.equal(accountSubscriptionAdminHref('ASTERIA',subscriptionId.toUpperCase(),true),
  `/ASTERIA/admin/abonnements?admin_subscription=${subscriptionId}`);
 assert.equal(accountSubscriptionAdminHref('tenant a',subscriptionId,true),
  `/tenant%20a/admin/abonnements?admin_subscription=${subscriptionId}`);
 for(const [organization,id,allowed] of [
  ['ASTERIA','invalid',true],['ASTERIA',subscriptionId,false],['',subscriptionId,true],
 ] as const)assert.equal(accountSubscriptionAdminHref(organization,id,allowed),null);
});

test('the mounted Account link requires fresh same-tenant access and subscription reads',()=>{
 const page=readFileSync('src/components/profile/AccountSubscriptionPage.tsx','utf8');
 assert.match(page,/const accessReadReady=Boolean\(rawUser\?\.id\)&&query\.isSuccess&&!query\.isFetching&&!query\.isPlaceholderData/);
 assert.match(page,/const organizationMatchesRoute=Boolean\(organization&&\(organization\.id===orgId\|\|organization\.slug===orgId\)\)/);
 assert.match(page,/canonicalSubscriptionQuery\.isSuccess&&\s*!canonicalSubscriptionQuery\.isFetching&&!canonicalSubscriptionQuery\.isPlaceholderData&&canonicalSubscription\?\.tenantId===organization\?\.id/);
 assert.match(page,/accountSubscriptionAdminHref\(orgId,canonicalSubscription\?\.subscriptionId,\s*accessReadReady&&canonicalSubscriptionReady&&canManageAccess\)/);
 assert.match(page,/adminHref=\{adminSubscriptionHref\?\?undefined\}/);
 assert.match(page,/adminSubscriptionHref&&<Link prefetch=\{false\} className=\{goldenSecondaryButtonClassName\} href=\{adminSubscriptionHref\}>\{usageCopy\.admin\}<\/Link>/);
});

test('Admin resolves the requested contract again inside its authorized model',()=>{
 const admin=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 assert.match(admin,/isSubscription&&!model\.unavailable\?adminSubscriptionSelection\(model\.rows,subscriptionValues\):null/);
 assert.match(admin,/subscriptionValues\.length>0&&!selectedSubscription&&<P6CoverageNotice/);
 assert.equal(adminSubscriptionSelection([{id:'22222222-2222-4222-8222-222222222222'}],[subscriptionId]),null);
});
