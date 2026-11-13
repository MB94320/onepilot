import assert from 'node:assert/strict';import test from 'node:test';
import {applicablePublicCatalog,currentCommercialOffers} from '../../src/lib/subscription/catalogueSelection.ts';
test('legacy repeated plan versions never become duplicate or arbitrarily selected offer cards',()=>{
 const old=[{plan_id:'pro',plan_version_id:'v2',version:2},{plan_id:'pro',plan_version_id:'v3',version:3},{plan_id:'pro',plan_version_id:'v4',version:4}];
 assert.throws(()=>applicablePublicCatalog(old),/CONFIGURATION_REQUIRED/);
});
test('public projection keeps exactly the approved row and excludes a future draft',()=>{
 const approved={plan_id:'pro',plan_version_id:'v3',version:3,pricing_status:'ACTIVE'};
 assert.deepEqual(applicablePublicCatalog([approved,{...approved,plan_version_id:'v4',version:4,pricing_status:'DRAFT'}]),[approved]);
});
test('missing or multiple approved rows require configuration',()=>{
 const row={plan_id:'pro',plan_version_id:'v3',version:3,pricing_status:'ACTIVE'};
 assert.throws(()=>applicablePublicCatalog([{...row,pricing_status:'DRAFT'}]),/CONFIGURATION_REQUIRED/);
 assert.throws(()=>applicablePublicCatalog([row,{...row,plan_version_id:'v5',version:5}]),/CONFIGURATION_REQUIRED/);
});
test('Admin selects the newest approved price, never a newer draft or an older active price',()=>{
 const v3={plan_code:'pro',version:3,pricing:{price_kind:'LAUNCH',status:'ACTIVE'}};
 const v5={...v3,version:5};const future={...v3,version:6,pricing:{price_kind:'STANDARD_FUTURE',status:'DRAFT'}};
 for(const rows of [[v3,v5,future],[future,v5,v3]])assert.deepEqual(currentCommercialOffers(rows,'LIVE'),[v5]);
});
test('explicit prepared preview supports draft launch versions without declaring them live',()=>{
 const row={plan_code:'pro',version:5,pricing:{price_kind:'LAUNCH',status:'DRAFT'}};
 assert.deepEqual(currentCommercialOffers([row],'PREPARED'),[row]);assert.deepEqual(currentCommercialOffers([row],'LIVE'),[]);
});
test('four distinct offers survive with independent versions and no mutation of input',()=>{
 const rows=['solo','pro','business-360','enterprise'].map(plan_id=>Object.freeze({plan_id,plan_version_id:plan_id+'-v5',version:5,pricing_status:'ACTIVE'}));
 assert.deepEqual(applicablePublicCatalog(Object.freeze(rows)),rows);
});
