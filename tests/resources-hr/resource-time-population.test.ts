import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceTimeProjectPopulation} from '../../src/lib/hr/resourceTimeProjects.ts';
test('entered people are counted once; a project historical staffing pool remains separate and complete',()=>{
 const rows=[{employee_id:'time-only'},{employee_id:'both'},{employee_id:'both'}];
 const assignments=[{employee_id:'both',project_id:'p'},{employee_id:'staffed-only',project_id:'p',assignment_status:'completed'},{employee_id:'foreign',project_id:'other'}];
 assert.deepEqual(resourceTimeProjectPopulation(rows,assignments,'p'),{enteredEmployeeIds:['time-only','both'],linkedEmployeeIds:['time-only','both','staffed-only'],enteredCount:2});
});
test('outside-project Time never inherits staffing resources; missing identity is unknown, not zero',()=>{
 const assignments=[{employee_id:'staffed-only',project_id:'p'}];
 assert.deepEqual(resourceTimeProjectPopulation([{employee_id:'self'}],assignments,null),{enteredEmployeeIds:['self'],linkedEmployeeIds:['self'],enteredCount:1});
 assert.equal(resourceTimeProjectPopulation([{employee_id:null}],assignments,'p').enteredCount,null);
});
