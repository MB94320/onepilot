import assert from 'node:assert/strict';
import {test} from 'node:test';
import {currentSubscriptionDate,currentSubscriptionGuarantee,currentSubscriptionLicense,currentSubscriptionManualWindow,currentSubscriptionPrice} from '../../src/lib/admin/currentSubscription.ts';

const subscription={id:'contract-a',organization_id:'tenant-a'};
const exact={subscription_id:'contract-a',organization_id:'tenant-a',licensed_seats:15};
const stale={subscription_id:'historical-contract',organization_id:'tenant-a',licensed_seats:50};
const foreign={subscription_id:'contract-a',organization_id:'tenant-b',licensed_seats:99};
const technical={id:'tenant-a',organization_id:'tenant-a',used_seats:3};

test('the current contract selects the exact same-tenant licence independently of projection order',()=>{
 assert.equal(currentSubscriptionLicense(subscription,[stale,technical,foreign,exact]),exact);
 assert.equal(currentSubscriptionLicense(subscription,[stale,foreign]),undefined);
 assert.equal(currentSubscriptionLicense(subscription,[stale,technical]),technical);
 assert.equal(currentSubscriptionLicense(subscription,[exact,{...exact,licensed_seats:2},technical]),undefined);
 assert.equal(currentSubscriptionLicense({id:'contract-a'},[{subscription_id:'contract-a'}]),undefined);
});

test('a guarantee needs one exact subscription and organization',()=>{
 const guarantee={...exact,promotion_guaranteed_until:'2027-02-01T00:00:00Z'};
 assert.equal(currentSubscriptionGuarantee(subscription,[foreign,stale,guarantee]),guarantee);
 assert.equal(currentSubscriptionGuarantee(subscription,[foreign,stale]),undefined);
 assert.equal(currentSubscriptionGuarantee(subscription,[guarantee,guarantee]),undefined);
});

test('subscribed amount is locale- and currency-aware without defaulting missing commercial terms',()=>{
 assert.match(currentSubscriptionPrice('12.5','USD','monthly','en')??'',/US\$12\.50 \/ month$/);
 assert.match(currentSubscriptionPrice(12.5,'EUR','monthly','fr')??'',/12,50\s€ \/ mois$/);
 assert.match(currentSubscriptionPrice(0,'EUR','annual','en')??'',/€0 \/ year$/);
 assert.equal(currentSubscriptionPrice(90,null,'annual','en'),null);
 assert.equal(currentSubscriptionPrice(null,'EUR','monthly','en'),null);
 assert.equal(currentSubscriptionPrice(90,'EUR','manual','en'),null);
 assert.equal(currentSubscriptionDate('2027-02-01T00:00:00Z','en','Not provided'),'2027/02/01');
 assert.equal(currentSubscriptionDate(undefined,'fr','Non renseigné'),'Non renseigné');
});

test('manual licences show their exact UTC validity without inventing contractual dates',()=>{
 const row={billing_cycle:'manual',starts_at:'2026-12-03T19:00:00-05:00',ends_at:'2026-12-10T00:00:00Z'};
 assert.deepEqual(currentSubscriptionManualWindow(row,'fr','Non renseigné'),{
  startsAt:'04/12/2026 · 00:00',endsAt:'10/12/2026 · 00:00',
 });
 assert.deepEqual(currentSubscriptionManualWindow({...row,starts_at:null,ends_at:'invalid'},'en','Not provided'),{
  startsAt:'Not provided',endsAt:'Not provided',
 });
 assert.equal(currentSubscriptionManualWindow({...row,billing_cycle:'annual'},'en','Not provided'),null);
});
