import {test} from 'node:test';
import assert from 'node:assert/strict';
import {forecastCostProjection} from '../../src/lib/projects/projectHealthProjection.ts';

test('absent forecast cannot fabricate a positive variance or zero remaining cost',()=>{
  assert.deepEqual(forecastCostProjection({ordered_budget:84000}),{bac:84000,eac:null,ac:null,etc:null,vac:null});
});
test('explicit zero is not replaced by a nonzero legacy fallback',()=>{
  assert.deepEqual(forecastCostProjection({bac:0,ordered_budget:84000,eac:0,actual_cost_total:0,consumed_budget:42000}),{bac:0,eac:0,ac:0,etc:0,vac:0});
});
test('measured forecast and actuals yield distinct remaining cost and variance',()=>{
  assert.deepEqual(forecastCostProjection({bac:84000,eac:90000,actual_cost_total:30000}),{bac:84000,eac:90000,ac:30000,etc:60000,vac:-6000});
});
