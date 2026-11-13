import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceStaffingDemandCoverage,resourceStaffingWorkloadCoverage,resourceStaffingTotals,staffingAllocationPercent,staffingQuantityStep} from '../../src/lib/hr/resourceStaffing.ts';
test('staffing form precision preserves hundredths and exact percentage display',()=>{
 assert.equal(staffingQuantityStep,'0.01');
 assert.equal(staffingAllocationPercent(0.29),29);
 assert.equal(staffingAllocationPercent(0.1234),12.34);
 assert.equal(staffingAllocationPercent(0),0);
});
test('staffing aggregates do not replace missing demand with zero',()=>{
 const valid={requested_hours:24,assigned_hours:20,remaining_to_staff_hours:4};
 assert.deepEqual(resourceStaffingTotals([valid]),{requested:24,assigned:20,remaining:4,coverage:20/24});
 const partial=resourceStaffingTotals([valid,{requested_hours:null,assigned_hours:0,remaining_to_staff_hours:null}]);
 assert.equal(partial.requested,null);assert.equal(partial.remaining,null);assert.equal(partial.coverage,null);
});
test('explicit zero demand is retained without fake coverage',()=>{
 assert.deepEqual(resourceStaffingTotals([{requested_hours:0,assigned_hours:0,remaining_to_staff_hours:0}]),{requested:0,assigned:0,remaining:0,coverage:null});
 assert.equal(resourceStaffingTotals([]).requested,null);
});

test('staffing coverage excludes projects without comparable demand',()=>{
 const known={staffing_need_count:1,requested_hours:24,assigned_hours:20,remaining_to_staff_hours:4};
 const unknown={staffing_need_count:0,requested_hours:0,assigned_hours:30,remaining_to_staff_hours:0};
 const zero={staffing_need_count:1,requested_hours:0,assigned_hours:5,remaining_to_staff_hours:0};
 assert.deepEqual(resourceStaffingDemandCoverage([known,unknown,zero]),{coverage:20/24,coveredProjects:1,remaining:4,remainingProjects:2,totalProjects:3});
 assert.equal(resourceStaffingDemandCoverage([unknown,zero]).coverage,null);
});
test('staffing totals keep a shared denominator and refuse net capacity without absence data',()=>{
 const points=[{capacity:100,assigned:50,overload:10,comparablePopulation:2,totalPopulation:3},{capacity:null,assigned:null,overload:null,comparablePopulation:0,totalPopulation:3},{capacity:20,assigned:20,overload:0,comparablePopulation:1,totalPopulation:3}];
 assert.deepEqual(resourceStaffingWorkloadCoverage(points,false),{capacity:120,assigned:70,overload:10,occupation:70/120,comparable:3,total:9});
 assert.deepEqual(resourceStaffingWorkloadCoverage(points,true),{capacity:null,assigned:null,overload:null,occupation:null,comparable:0,total:9});
});

test('staffing coverage weights each project by its requested hours',()=>{
 const small={staffing_need_count:1,requested_hours:4,assigned_hours:2,remaining_to_staff_hours:2};
 const large={staffing_need_count:2,requested_hours:12,assigned_hours:12,remaining_to_staff_hours:0};
 const noDemand={staffing_need_count:0,requested_hours:0,assigned_hours:20,remaining_to_staff_hours:0};
 const summary=resourceStaffingDemandCoverage([small,large,noDemand]);
 assert.equal(summary.coverage,0.875);
 assert.equal(summary.coveredProjects,2);
 assert.equal(summary.totalProjects,3);
});
