import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourcePortfolioMetrics} from '../../src/lib/hr/resourcePortfolioMetrics.ts';
test('occupation weights the actual canonical hour denominator, with partial actual identified separately',()=>{
 const result=resourcePortfolioMetrics([{capacity:10,assigned:10,actual:0,mobilisable:0,overload:0,eligible:true},{capacity:90,assigned:0,actual:null,mobilisable:90,overload:0,eligible:true}]);
 assert.equal(result.occupation,.1);assert.equal(result.actual,null);assert.equal(result.actualRecorded,0);assert.equal(result.actualCoverage,1);assert.equal(result.available,90);
});
test('missing capacity is unavailable and inactive historic capacity never becomes mobilisable',()=>{
 const result=resourcePortfolioMetrics([{capacity:null,assigned:5,actual:null,mobilisable:null,overload:null,eligible:true},{capacity:8,assigned:0,actual:null,mobilisable:null,overload:0,eligible:false}]);
 assert.equal(result.capacity,null);assert.equal(result.available,null);assert.equal(result.occupation,null);assert.equal(result.actualRecorded,null);assert.equal(resourcePortfolioMetrics([]).assigned,null);
});

test('known capacity and mobilisable amounts remain partial with explicit populations, never a complete occupation',()=>{
 const result=resourcePortfolioMetrics([{capacity:36,assigned:54,actual:5.5,mobilisable:-18,overload:18,eligible:true},{capacity:null,assigned:3,actual:null,mobilisable:null,overload:null,eligible:true},{capacity:0,assigned:0,actual:null,mobilisable:null,overload:0,eligible:false}]);
 assert.equal(result.capacity,null);assert.equal(result.capacityRecorded,36);assert.equal(result.capacityCoverage,2);assert.equal(result.capacityExcluded,1);assert.equal(result.assigned,57);assert.equal(result.assignedCoverage,3);assert.equal(result.available,null);assert.equal(result.availableRecorded,-18);assert.equal(result.availableCoverage,1);assert.equal(result.eligibleResources,2);assert.equal(result.availableExcluded,1);assert.equal(result.occupation,null);assert.equal(result.overload,null);
});
test('fully unknown, empty and nonfinite populations do not produce a zero partial amount',()=>{
 const result=resourcePortfolioMetrics([{capacity:null,assigned:null,actual:null,mobilisable:null,overload:null,eligible:true},{capacity:NaN,assigned:Infinity,actual:null,mobilisable:NaN,overload:null,eligible:true}]);
 assert.equal(result.capacityRecorded,null);assert.equal(result.capacityCoverage,0);assert.equal(result.capacityExcluded,2);assert.equal(result.assignedRecorded,null);assert.equal(result.availableRecorded,null);assert.equal(resourcePortfolioMetrics([]).capacityRecorded,null);assert.equal(resourcePortfolioMetrics([]).availableRecorded,null);
});
test('recorded zero is calculable and known amounts never include inactive availability',()=>{
 const result=resourcePortfolioMetrics([{capacity:0,assigned:0,actual:0,mobilisable:0,overload:0,eligible:true},{capacity:8,assigned:0,actual:null,mobilisable:8,overload:0,eligible:false}]);
 assert.equal(result.capacityRecorded,8);assert.equal(result.capacityCoverage,2);assert.equal(result.availableRecorded,0);assert.equal(result.availableCoverage,1);assert.equal(result.eligibleResources,1);assert.equal(result.occupation,0);
});

test('individual overload remains visible despite positive aggregate availability or unknown peers',()=>{
 const result=resourcePortfolioMetrics([{capacity:36,assigned:54,actual:null,mobilisable:-18,overload:18,eligible:true},{capacity:90,assigned:0,actual:null,mobilisable:90,overload:0,eligible:true},{capacity:null,assigned:null,actual:null,mobilisable:null,overload:null,eligible:true}]);
 assert.equal(result.availableRecorded,72);assert.equal(result.overload,null);assert.equal(result.overloadRecorded,18);assert.equal(result.overloadCoverage,2);assert.equal(result.resources,3);
});
