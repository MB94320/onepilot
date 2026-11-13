import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('canonical Resource capacity aggregates raw periods, not independently rounded display values',()=>{
 const source=readFileSync(new URL('../../src/app/[orgId]/(protected)/rh/charge/page.tsx',import.meta.url),'utf8');
 const aggregation=source.slice(source.indexOf('const workloadData = useMemo<WorkloadPoint[]>'),source.indexOf('const totals = useMemo('));
 assert.match(aggregation,/plannedHours,\s*actualHours,\s*workloadPeakHours,/);
 assert.doesNotMatch(aggregation,/plannedHours:\s*Math\.round/);
 assert.doesNotMatch(aggregation,/capacityHours:\s*Math\.round/);
 // Actual NOVA split exposing the defect, before adding the other 400 h.
 const l2=Array.from({length:6},()=>35+190/6);
 assert.ok(Math.abs(l2.reduce((total,h)=>total+h,0)+400-800)<1e-9);
 assert.equal(Math.round((l2.reduce((total,h)=>total+Math.round(h*10)/10,0)+400)*10)/10,800.2);
});
