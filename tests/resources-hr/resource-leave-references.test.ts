import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceLeaveFormValues as values} from '../../src/lib/hr/resourceLeaveReferences.ts';
test('unknown local absence rules remain unknown, without June/25/10/true defaults',()=>{
 const result=values(null);assert.equal(result.leaveAcquisitionStartMonth,'');assert.equal(result.paidLeaveAnnualEntitlement,'');assert.equal(result.rttEmployerAnnualEntitlement,'');assert.equal(result.rttEmployeeAnnualEntitlement,'');assert.equal(result.leaveProrataOnArrival,null);assert.equal(result.leaveCarryoverAllowed,null);assert.equal(result.maximumLeaveCarryover,'');
 assert.equal(values({paid_leave_annual_entitlement:true,rtt_employee_annual_entitlement:' '}).paidLeaveAnnualEntitlement,'');assert.equal(values({rtt_employee_annual_entitlement:' '}).rttEmployeeAnnualEntitlement,'');
});
test('explicit zero/false and all twelve acquisition months are preserved',()=>{
 for(let month=1;month<=12;month++)assert.equal(values({leave_acquisition_start_month:month}).leaveAcquisitionStartMonth,String(month));
 const result=values({paid_leave_annual_entitlement:0,rtt_employee_annual_entitlement:0,leave_prorata_on_arrival:false,leave_carryover_allowed:false,maximum_leave_carryover:0});assert.equal(result.paidLeaveAnnualEntitlement,'0');assert.equal(result.rttEmployeeAnnualEntitlement,'0');assert.equal(result.leaveProrataOnArrival,false);assert.equal(result.leaveCarryoverAllowed,false);assert.equal(result.maximumLeaveCarryover,'0');
});
test('recorded legacy employer reference is preserved without inventing another entitlement',()=>{
 const result=values({rtt_annual_entitlement:4});assert.equal(result.rttEmployerAnnualEntitlement,'4');assert.equal(result.paidLeaveAnnualEntitlement,'');assert.equal(result.leaveProrataOnDeparture,null);assert.equal(values({rtt_employer_annual_entitlement:0,rtt_annual_entitlement:4}).rttEmployerAnnualEntitlement,'0');
});
