import assert from 'node:assert/strict';
import test from 'node:test';
import {validStaffingInput,staffingSafeColumns} from '../../src/lib/projects/staffingContract.ts';
const request={id:'99999999-0000-4000-8000-000000000001',taskId:'99999999-0000-4000-8000-000000000002',employeeId:'99999999-0000-4000-8000-000000000003',needId:'',startDate:'2027-01-04',endDate:'2027-01-15',plannedHours:70,allocationPercent:1,reason:'Plan de recette QA'};
test('assignment is not a need, resource or approval master',()=>{assert.ok(validStaffingInput(request));assert.equal(validStaffingInput({...request,organization_id:'other'}),false);assert.equal(validStaffingInput({...request,approved_by:'actor'}),false);assert.equal(validStaffingInput({...request,assignment_status:'confirmed'}),false);});
test('dates, units and reason are strict',()=>{for(const patch of [{reason:' '},{plannedHours:NaN},{plannedHours:0},{allocationPercent:3},{startDate:'2027-02-30'},{endDate:'2027-01-01'},{employeeId:'text'}])assert.equal(validStaffingInput({...request,...patch}),false);});
test('safe projection does not include HR/financial private fields',()=>{for(const field of ['salary','hourly_cost','daily_cost','comments','leave_reason'])assert.equal(staffingSafeColumns.includes(field),false);assert.ok(validStaffingInput({...request,updatedAt:'2026-10-12T21:00:00Z'}));});
