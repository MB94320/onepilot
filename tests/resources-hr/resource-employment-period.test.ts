import test from 'node:test';import assert from 'node:assert/strict';
import {resourceEmploymentPeriodError,resourceEmploymentDatesPatch} from '../../src/lib/hr/resourceContracts.ts';
test('an unknown employment bound stays optional and recorded periods may include same-day or leap-day work',()=>{
 for(const dates of [['',''],['2026-10-27',''],['','2030-12-31'],['2026-10-27','2026-10-27'],['2028-02-29','2028-03-01']])assert.equal(resourceEmploymentPeriodError(...dates as [string,string]),null);
});
test('invalid dates and departure before arrival are refused without a universal contract duration',()=>{
 for(const dates of [['2026-02-30',''],['2026-10-27','2026-10-26'],['2026-10-27','2027-02-29'],['not-a-date','2030-12-31']])assert.ok(resourceEmploymentPeriodError(...dates as [string,string]));
});

test('partial edit omits both unknown and unchanged bounds instead of sending null',()=>{
 assert.deepEqual(resourceEmploymentDatesPatch({arrival_date:null,departure_date:null},'',''),{});
 assert.deepEqual(resourceEmploymentDatesPatch({arrival_date:'2026-01-01',departure_date:'2030-12-31'},'2026-01-01','2030-12-31'),{});
 assert.deepEqual(resourceEmploymentDatesPatch({arrival_date:'2026-01-01',departure_date:null},'2026-01-01','2030-12-31'),{departure_date:'2030-12-31'});
 assert.deepEqual(resourceEmploymentDatesPatch({},'2026-01-01',''),{arrival_date:'2026-01-01'});
});
test('a general form cannot erase a recorded employment bound by blank or null normalization',()=>{
 assert.throws(()=>resourceEmploymentDatesPatch({departure_date:'2030-12-31'},'',''),/suppression.*départ/);
 assert.throws(()=>resourceEmploymentDatesPatch({arrival_date:'2026-01-01'},'',''),/suppression.*arrivée/);
});
