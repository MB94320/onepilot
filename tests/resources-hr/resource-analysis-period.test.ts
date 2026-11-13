import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceAnalysisPeriod as period} from '../../src/lib/hr/resourceAnalysisPeriod.ts';
const base={today:'2026-10-24',offset:0,scale:'week' as const};
test('calendar reporting periods preserve exact boundaries and partial buckets',()=>{
 for(const [mode,from,to] of [['week','2026-10-19','2026-10-25'],['month','2026-10-01','2026-10-31'],['quarter','2026-10-01','2026-12-31'],['semester','2026-07-01','2026-12-31'],['year','2026-01-01','2026-12-31']] as const){const result=period({...base,mode});assert.equal(result.from,from);assert.equal(result.to,to);assert.equal(result.buckets[0].from,from);assert.equal(result.buckets.at(-1)?.to,to);}
 const march=period({...base,mode:'month',today:'2026-03-29',scale:'day'});assert.equal(march.buckets.length,31);
});
test('custom ranges shift by their exact length and reject invalid or unbounded dates',()=>{
 const result=period({...base,mode:'custom',from:'2026-10-02',to:'2026-10-08',offset:1});assert.equal(result.from,'2026-10-09');assert.equal(result.to,'2026-10-15');
 for(const [from,to]of [['2026-02-30','2026-03-01'],['2026-10-10','2026-10-01'],['',''],['2020-01-01','2026-01-01']])assert.ok(period({...base,mode:'custom',from,to}).error);
});
test('rolling windows and leap year remain exact without inventing working days',()=>{
 const result=period({...base,mode:'rolling3'});assert.equal(result.from,'2026-08-01');assert.equal(result.to,'2026-10-31');
 const leap=period({...base,mode:'year',today:'2028-02-29',scale:'day'});assert.equal(leap.buckets.length,366);
 assert.ok(period({...base,mode:'custom',from:'2026-01-01',to:'2027-01-02',scale:'day'}).error);
});

test('quarter grain partitions a year without changing selected dates or inventing working days',()=>{
 const p=period({mode:'year',today:'2026-11-01',offset:0,scale:'quarter'});assert.equal(p.from,'2026-01-01');assert.equal(p.to,'2026-12-31');assert.deepEqual(p.buckets,[{from:'2026-01-01',to:'2026-03-31'},{from:'2026-04-01',to:'2026-06-30'},{from:'2026-07-01',to:'2026-09-30'},{from:'2026-10-01',to:'2026-12-31'}]);
});
test('partial and cross-year quarters conserve the exact custom horizon',()=>{
 const p=period({mode:'custom',today:'2026-11-01',offset:0,scale:'quarter',from:'2025-12-15',to:'2026-04-10'});assert.deepEqual(p.buckets,[{from:'2025-12-15',to:'2025-12-31'},{from:'2026-01-01',to:'2026-03-31'},{from:'2026-04-01',to:'2026-04-10'}]);
});
