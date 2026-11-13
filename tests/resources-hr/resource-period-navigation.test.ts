import {test} from 'node:test';import assert from 'node:assert/strict';import {resourceMoveCustomPeriod} from '../../src/lib/hr/resourceAnalysisPeriod.ts';
test('custom navigation changes displayed bounds, reverses exactly and preserves duration across DST',()=>{
 const next=resourceMoveCustomPeriod('2026-10-19','2026-10-25','2026-10-25',1);assert.equal(next.from,'2026-10-26');assert.equal(next.to,'2026-11-01');
 const previous=resourceMoveCustomPeriod(next.from,next.to,'2026-10-25',-1);assert.equal(previous.from,'2026-10-19');assert.equal(previous.to,'2026-10-25');
});
test('Today is functional for a custom period and invalid dates never navigate silently',()=>{
 const now=resourceMoveCustomPeriod('2026-01-01','2026-01-07','2026-10-25',0);assert.equal(now.from,'2026-10-19');assert.equal(now.to,'2026-10-25');
 assert.ok(resourceMoveCustomPeriod('2026-02-31','2026-03-05','2026-10-25',1).error);
});
