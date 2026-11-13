import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceWorkloadSeries,resourceSeriesMark,resourceScenarioSeries,resourceWorkloadDeltaBands,resourceWorkloadComparisonBands,resourceVisibleComparisonBands} from '../../src/lib/hr/resourceWorkloadChart.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
test('forecast, actual-assigned and both select the named business measures without confusing approved Time',()=>{
 const keys=(mode:'forecast'|'actual'|'both',approved=false)=>resourceWorkloadSeries.filter(s=>resourceScenarioSeries(mode,s.key,approved)).map(s=>s.key);
 assert.deepEqual(keys('forecast'),['capacity','planned']);assert.deepEqual(keys('actual'),['observedCapacity','assigned']);assert.deepEqual(keys('both'),['capacity','observedCapacity','planned','assigned']);assert.deepEqual(keys('actual',true),['observedCapacity','assigned','actual']);assert.equal(resourceWorkloadSeries.length,7);
 for(const key of ['planned','assigned','actual'] as const)assert.equal(resourceSeriesMark('combined',key),'bar');for(const key of ['capacity','observedCapacity'] as const)assert.equal(resourceSeriesMark('combined',key),'line');
});
test('range hatching follows the interval between each displayed capacity and load, not a fill from zero',()=>{
 const row={capacity:40,observedCapacity:38,planned:24,assigned:42,available:-10},before=structuredClone(row),r=resourceWorkloadComparisonBands(row);
 assert.deepEqual(r.forecastDeltaBand,[24,40]);assert.equal(r.forecastUnderload,16);assert.equal(r.forecastOverloaded,false);assert.deepEqual(r.actualDeltaBand,[38,42]);assert.equal(r.actualOverload,4);assert.equal(r.actualOverloaded,true);assert.deepEqual(row,before);
});
test('a project scope gap never overwrites availability including other-project commitments or individual overload',()=>{
 const row={capacity:40,observedCapacity:40,planned:8,assigned:12,available:-10,overload:10};const r=resourceWorkloadComparisonBands(row);assert.equal(r.actualUnderload,28);assert.equal(row.available,-10);assert.equal(row.overload,10);
});
test('missing forecast, open real capacity and explicit zero remain distinct',()=>{
 const r=resourceWorkloadComparisonBands({capacity:40,observedCapacity:null,planned:null,assigned:0,available:40});assert.equal(r.forecastDeltaBand,null);assert.equal(r.forecastUnderload,null);assert.equal(r.actualDeltaBand,null);const z=resourceWorkloadDeltaBands(0,0);assert.equal(z.underload,0);assert.equal(z.overload,0);assert.equal(resourceWorkloadDeltaBands(40,0).underload,40);
});
test('different units scale the same comparison without changing scenario, sign or source dimensions',()=>{
 for(const scale of [1,0.125,0.025]){const r=resourceWorkloadComparisonBands({capacity:40*scale,observedCapacity:40*scale,planned:30*scale,assigned:45*scale,available:-5*scale});assert.equal(r.forecastOverloaded,false);assert.equal(r.actualOverloaded,true);assert.ok(Math.abs(r.forecastUnderload!-10*scale)<1e-10);assert.ok(Math.abs(r.actualOverload!-5*scale)<1e-10);}
});
test('unit changes preserve chosen scenario, approved-Time overlay and independent hatch switch in URL',()=>{
 const defaults={unit:'hours'},aliases={unit:'charge_unit'},initial=new URLSearchParams('charge_scenario=actual&charge_focus=deltas&charge_chart=combined&charge_approved=1&charge_from=2026-10-19');
 for(const unit of ['days','fte','hours']){const q=new URLSearchParams(mergeWorkspaceQuery(initial,defaults,{unit},aliases));for(const key of ['charge_scenario','charge_focus','charge_chart','charge_approved','charge_from'])assert.equal(q.get(key),initial.get(key));assert.equal(q.get('charge_unit'),unit);}
});

test('a comparison band follows visibility of both source series',()=>{
 for(const hidden of ['capacity','planned']){
  assert.deepEqual(resourceVisibleComparisonBands('deltas','both',[hidden]),{forecast:false,actual:true});
 }
 for(const hidden of ['observedCapacity','assigned']){
  assert.deepEqual(resourceVisibleComparisonBands('deltas','both',[hidden]),{forecast:true,actual:false});
 }
 assert.deepEqual(resourceVisibleComparisonBands('deltas','both',['capacity','assigned']),{forecast:false,actual:false});
 assert.deepEqual(resourceVisibleComparisonBands('deltas','forecast',[]),{forecast:true,actual:false});
 assert.deepEqual(resourceVisibleComparisonBands('loads','both',[]),{forecast:false,actual:false});
});
