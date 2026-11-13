import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceWorkloadPeriodLabel as label} from '../../src/lib/hr/resourceWorkloadChart.ts';

test('ISO reporting weeks keep the ISO year boundary and are independent of local DST',()=>{
 assert.equal(label('2020-12-28','2021-01-03','?', 'week'),'S53');
 assert.equal(label('2021-01-01','2021-01-03','?', 'week'),'S53');
 assert.equal(label('2021-01-04','2021-01-10','?', 'week'),'S01');
 assert.equal(label('2026-10-19','2026-10-25','?', 'week'),'S43');
 assert.equal(label('2026-10-26','2026-11-01','?', 'week'),'S44');
});
test('explicit grain labels partial buckets without changing their dates',()=>{
 assert.equal(label('2026-10-26','2026-10-31','?', 'month'),'oct.');
 assert.equal(label('2026-10-26','2026-10-31','?', 'quarter'),'T4');
 assert.equal(label('2026-10-26','2026-10-31','?', 'semester'),'S2 · 2026');
 assert.equal(label('2026-10-26','2026-12-31','?', 'year'),'2026');
 assert.equal(label('2026-10-26','2026-10-26','?', 'day'),'26/10');
 assert.equal(label('2026-10-26','2026-11-01','full range'),'26/10–01/11');
});
test('invalid or reversed reporting bounds preserve the explicit fallback',()=>{
 for(const [from,to] of [['2026-02-30','2026-03-01'],['2026-10-27','2026-10-26'],['','2026-10-26']])assert.equal(label(from,to,'Période indisponible','week'),'Période indisponible');
});
