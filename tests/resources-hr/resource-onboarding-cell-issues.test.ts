import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceOnboardingCellIssues as issues} from '../../src/lib/hr/resourceOnboardingCellIssues.ts';
const start='2026-10-01',end='2026-10-31',today='2026-10-26';
test('inline step validation identifies exact date and proof cells before a grouped save',()=>{
 const errors=issues({label:'Step',status:'done',planned_start_date:'2026-10-25',due_date:'2026-10-24',completed_date:'2026-10-27',requires_proof:true,proof_reference:''},start,end,today);
 assert.deepEqual(Object.keys(errors).sort(),['completed_date','planned_start_date','proof_reference']);
 assert.ok(issues({label:' ',due_date:'2026-11-01'},start,end,today).label);
 assert.ok(issues({label:'Step',planned_start_date:'2026-02-30'},start,end,today).planned_start_date);
});
test('legacy actual date stays unknown, NA is not completed and populated canonical metadata is not mutated',()=>{
 const step={label:'Step',status:'done',requires_proof:true,proof_reference:'GED-REF',tutoring:{decision:'validated'}};
 const before=JSON.stringify(step);assert.deepEqual(issues(step,start,end,today),{});assert.equal(JSON.stringify(step),before);
 assert.ok(issues({...step,status:'not_applicable',completed_date:'2026-10-20'},start,end,today).completed_date);
 assert.deepEqual(issues({...step,planned_start_date:'2026-10-01',due_date:'2026-10-24',completed_date:'2026-10-24'},start,end,today),{});
});
