import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceReconstructedCapacity} from '../../src/lib/hr/resourceWorkloadChart.ts';
test('reconstructed capacity reuses converted values only after the complete reporting period has elapsed',()=>{
 for(const value of [35,5,1])assert.deepEqual(resourceReconstructedCapacity(value,'2026-10-12','2026-10-18','2026-10-25'),{value,reason:null});
 assert.equal(resourceReconstructedCapacity(0,'2026-10-12','2026-10-18','2026-10-25').value,0);
 for(const to of ['2026-10-25','2026-10-26'])assert.match(resourceReconstructedCapacity(35,'2026-10-19',to,'2026-10-25').reason!,/entièrement écoulée/);
});
test('unknown capacity, missing dates and invalid calendar dates cannot manufacture an observed measure',()=>{
 assert.equal(resourceReconstructedCapacity(null,'2026-10-12','2026-10-18','2026-10-25').value,null);
 assert.equal(resourceReconstructedCapacity(NaN,'2026-10-12','2026-10-18','2026-10-25').value,null);
 assert.match(resourceReconstructedCapacity(35,'2026-02-30','2026-10-18','2026-10-25').reason!,/invalide/);
});
