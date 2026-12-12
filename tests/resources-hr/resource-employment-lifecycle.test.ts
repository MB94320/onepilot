import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceCanPlanNotice,resourceEmploymentExitChanged,resourceEmploymentExitConfirmed,resourceEmploymentExitIssue} from '../../src/lib/hr/resourceEmploymentLifecycle.ts';
import {isEligibleEmployee,resourceCapacity,type ResourceSources} from '../../src/lib/projects/resourceWorkloadEngine.ts';

const today='2026-12-08';
const departureDate='2026-12-11';
const planned={departureDate,status:'notice_period'};
const previous={departure_date:null,employment_status:'active'};

test('a future departure can be prepared as notice but does not permit early closure',()=>{
 assert.equal(resourceCanPlanNotice('2026-01-01',{...planned,status:'active'},today),true);
 assert.equal(resourceCanPlanNotice('2026-12-13',{...planned,status:'active'},today),false);
 assert.equal(resourceCanPlanNotice('2026-01-01',{...planned,status:'suspended'},today),false);
 assert.equal(resourceEmploymentExitIssue(previous,{...planned,status:'departed'},today),'departure-future');
 assert.equal(resourceEmploymentExitIssue(previous,{departureDate:'',status:'departed'},today),'departure-required');
 assert.equal(resourceEmploymentExitIssue(previous,{...planned,status:'departed'},departureDate),null);
 assert.equal(resourceEmploymentExitIssue({departure_date:null,employment_status:'departed'},{departureDate:'',status:'departed'},today),null);
});

test('the same persisted notice remains eligible and capacity stops after the recorded date',()=>{
 const person={id:'synthetic',departure_date:departureDate,calendar_id:'cal'};
 const source:ResourceSources={contracts:[{employee_id:person.id,status:'active',start_date:'2026-01-01',work_schedule_id:'schedule'}],
  schedules:[{id:'schedule',monday_hours:7,tuesday_hours:7,wednesday_hours:7,thursday_hours:7,friday_hours:7,saturday_hours:7,sunday_hours:7}],
  calendars:[{id:'cal',site_id:null,country_code:null,is_default:true,is_active:true}],holidays:[],absences:[]};
 assert.equal(isEligibleEmployee({is_active:true,employment_status:planned.status}),true);
 assert.equal(resourceCapacity(person,'2026-12-10',departureDate,source).capacity,14);
 assert.equal(resourceCapacity(person,'2026-12-12','2026-12-13',source).capacity,0);
 assert.equal(source.contracts[0].status,'active');
});

test('an acknowledged offboarding write is verified on the same freshly versioned resource',()=>{
 assert.equal(resourceEmploymentExitChanged(previous,planned),true);
 assert.equal(resourceEmploymentExitChanged({departure_date:null,employment_status:'active'},{departureDate:'',status:'probation'}),false);
 const identity={employeeId:'synthetic',organizationId:'nexa',expectedVersion:'2026-12-08T10:00:00.123400+00:00'};
 const readback={id:'synthetic',organization_id:'nexa',updated_at:'2026-12-08T10:00:00.123401+00:00',departure_date:departureDate,employment_status:'notice_period'};
 assert.equal(resourceEmploymentExitConfirmed(identity,planned,readback),true);
 assert.equal(resourceEmploymentExitConfirmed(identity,planned,{...readback,updated_at:identity.expectedVersion}),false);
 assert.equal(resourceEmploymentExitConfirmed(identity,planned,{...readback,employment_status:'active'}),false);
 assert.equal(resourceEmploymentExitConfirmed(identity,planned,{...readback,departure_date:null}),false);
 assert.equal(resourceEmploymentExitConfirmed(identity,planned,{...readback,organization_id:'other'}),false);
});
