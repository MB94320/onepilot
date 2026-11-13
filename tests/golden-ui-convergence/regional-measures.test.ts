import {test} from 'node:test';
import assert from 'node:assert/strict';
import {aggregateP6RegionMeasures,aggregateP6WorldMeasures,p6GeographicValueState} from '../../src/lib/p6-ui/worldGeography.ts';
import {p6QuantitativeScale} from '../../src/lib/p6-ui/quantitativeScale.ts';
import {canDiscardP6Form} from '../../src/lib/p6-ui/dirtyFormPolicy.ts';
import {p6RegionViewport} from '../../src/lib/p6-ui/regionViewport.ts';

const boundaries=[{code:'11',name:'Île-de-France'},{code:'84',name:'Auvergne-Rhône-Alpes'},{code:'93',name:'Provence-Alpes-Côte d’Azur'}];
test('international regions match explicit ISO subdivisions without national propagation',()=>{
 const result=aggregateP6RegionMeasures([{country:'US',region:'US-CA',count:1,value:200},{country:'USA',count:1,value:900},{country:'USA',region:'San Francisco',count:1,value:50}], 'USA', [{code:'US-CA',name:'Californie'},{code:'US-TX',name:'Texas'}]);
 assert.equal(result.regions[0].measure?.value,200);assert.equal(result.regions[1].measure,null);assert.equal(result.unmatchedCount,2);
});
test('viewport fits actual international coordinates and handles the antimeridian',()=>{
 assert.equal(p6RegionViewport([]),null);
 const viewport=p6RegionViewport([{coordinates:[[[170,-20],[-170,-20],[-170,-10],[170,-20]]]}]);
 assert.ok(viewport);assert.equal(viewport.center[0],-180);assert.equal(viewport.center[1],-15);assert.ok(viewport.zoom>1 && viewport.zoom<=28);
});
test('national totals are never spread over regions without an explicit regional source',()=>{
 const input=[{country:'FR',count:1,value:999999},{country:'FRA',region:'Île-de-France',count:2,value:100},{country:'FR',region:'84',count:1,value:200},{country:'DE',region:'11',count:3,value:900}];
 const result=aggregateP6RegionMeasures(input,'FRA',boundaries);
 assert.equal(result.regions[0].measure?.value,100);assert.equal(result.regions[1].measure?.value,200);assert.equal(result.regions[2].measure,null);
 assert.equal(result.unmatchedCount,1);assert.equal(result.outsideCount,3);assert.equal(result.mappedCount,3);
 assert.equal(aggregateP6WorldMeasures(input).countries.find(country=>country.alpha3==='FRA')?.value,1000299);
});
test('aliases and ISO identifiers are accepted, but a city does not silently become a region',()=>{
 const result=aggregateP6RegionMeasures([{country:'250',region:'IDF',count:1,value:0},{country:'France',region:'Paris',count:1,value:100},{country:'FR',region:'AURA',count:1,value:null}],'FRA',boundaries);
 assert.equal(result.regions[0].measure?.value,0);assert.equal(result.regions[1].measure?.value,null);assert.equal(result.regions[2].measure,null);assert.equal(result.unmatchedCount,1);
});
test('a missing regional amount is not fabricated even when another record has an amount',()=>{
 const result=aggregateP6RegionMeasures([{country:'FR',region:'11',count:1,value:30},{country:'FR',region:'11',count:1,value:null}],'FRA',boundaries);
 assert.deepEqual(result.regions[0].measure,{count:2,value:null,knownValue:30});
 assert.equal(p6GeographicValueState(result.regions[0].measure),'partial');
 const country=aggregateP6WorldMeasures([{country:'FRA',region:'11',count:2,value:null,knownValue:30},{country:'FR',count:1,value:0}]).countries[0];
 assert.equal(country.value,null);assert.equal(country.knownValue,30);assert.equal(country.count,3);
});
test('count legend has integer, non-overlapping classes that match rendered colors',()=>{
 const short=p6QuantitativeScale([0,1,2],{counts:true});
 assert.deepEqual(short.bands.map(({min,max})=>[min,max]),[[1,1],[2,2]]);
 assert.equal(short.color(2),short.bands[1].color);
 const long=p6QuantitativeScale([100],{counts:true});
 assert.deepEqual(long.bands.map(({min,max})=>[min,max]),[[1,25],[26,50],[51,75],[76,100]]);
 assert.equal(long.color(28),long.bands[1].color);
 assert.notEqual(long.color(0),long.bands[0].color);
});
test('the quantitative gradient differentiates unknown, zero and nonzero values',()=>{
 const scale=p6QuantitativeScale([null,0,100,300]);
 assert.notEqual(scale.color(null),scale.color(0));assert.notEqual(scale.color(100),scale.color(300));assert.equal(scale.bands[0].min,0);assert.equal(scale.bands[3].max,300);
});
test('empty and all-zero scopes do not fabricate a dynamic range',()=>{
 assert.deepEqual(p6QuantitativeScale([]).bands,[]);assert.deepEqual(p6QuantitativeScale([0,0]).bands,[]);assert.equal(p6QuantitativeScale([null,NaN]).availableCount,0);
});
test('dirty close policy refuses silent discard and refuses closure during saving',()=>{
 let called=0;const yes=()=>{called++;return true;};
 assert.equal(canDiscardP6Form(false,false,yes),true);assert.equal(called,0);
 assert.equal(canDiscardP6Form(true,true,yes),false);assert.equal(called,0);
 assert.equal(canDiscardP6Form(true,false,()=>false),false);assert.equal(canDiscardP6Form(true,false,yes),true);assert.equal(called,1);
});
