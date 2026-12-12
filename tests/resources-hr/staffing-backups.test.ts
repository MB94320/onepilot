import {test} from 'node:test';
import assert from 'node:assert/strict';
import {staffingCandidateAssignmentHref,staffingCandidateAssignmentReturnHref,staffingCandidateDecision,staffingCandidateNeedBackHref,staffingCandidateScope,staffingNeedCandidatesHref} from '../../src/lib/hr/resourceStaffingCandidates.ts';
import {staffingBackupCandidates,type BackupAssignment} from '../../src/lib/hr/resourceStaffingBackups.ts';

const organizationId='10000000-0000-4000-8000-000000000001';
const otherOrg='10000000-0000-4000-8000-000000000002';
const employee=(suffix:string)=>'40000000-0000-4000-8000-0000000000'+suffix;
const scope={needId:'20000000-0000-4000-8000-000000000001',projectId:'30000000-0000-4000-8000-000000000001'};
const need={id:scope.needId,project_id:scope.projectId,start_date:'2026-11-09',end_date:'2026-11-13',
 requested_hours:16,staffing_status:'open'};
const match={organization_id:organizationId,staffing_need_id:need.id,project_id:need.project_id,
 start_date:need.start_date,end_date:need.end_date,requested_hours:need.requested_hours,
 required_skill_count:2,matched_skill_count:2,unknown_skill_count:0,skill_match_rate:1};

function candidate(index:string,available:number,changedMatch:Partial<typeof match>={}){
 const measured={eligible:true,mobilisable:available};
 const basis=staffingCandidateScope({...match,...changedMatch},need,organizationId);
 return {organization_id:organizationId,employee_id:employee(index),decision:staffingCandidateDecision(basis,measured,16),measured};
}
const reference=candidate('01',10);
function shortlist(candidates:ReturnType<typeof candidate>[],assignments:BackupAssignment[]=[]){
 return staffingBackupCandidates({candidates,assignments,organizationId,scope,referenceId:reference.employee_id});
}

test('Backup suggestions rank at most two other eligible resources by measured hours left',()=>{
 const second=candidate('03',32),first=candidate('02',40),third=candidate('04',32);
 const result=shortlist([third,reference,second,first,candidate('05',15)]);
 assert.ok(result);
 assert.equal(result.anchor,reference);
 assert.deepEqual(result.alternatives.map(({candidate,hoursAfter})=>[candidate.employee_id,hoursAfter]),
  [[first.employee_id,24],[second.employee_id,16]]);
});

test('Backup suggestions exclude missing evidence, mixed tenants and duplicate candidate records',()=>{
 const duplicated=candidate('03',32);
 const wrongTenant={...candidate('02',40),organization_id:otherOrg};
 const unknownSkills=candidate('04',40,{matched_skill_count:1,unknown_skill_count:1,skill_match_rate:0.5});
 const stale=candidate('05',40,{end_date:'2026-11-14'});
 const result=shortlist([reference,wrongTenant,unknownSkills,stale,duplicated,duplicated]);
 assert.deepEqual(result?.alternatives,[]);
 assert.equal(shortlist([wrongTenant]),null);
 assert.equal(shortlist([reference,reference]),null);
});

test('Backup suggestions never repeat a current proposal or commitment for the exact need',()=>{
 const proposed=candidate('02',40),available=candidate('03',30),closed=candidate('04',20);
 const assignment:BackupAssignment={organization_id:organizationId,project_id:scope.projectId,staffing_need_id:scope.needId,
  employee_id:proposed.employee_id,start_date:need.start_date,end_date:need.end_date,planned_hours:16,assignment_status:'proposed'};
 const unrelated={...assignment,employee_id:available.employee_id,staffing_need_id:'20000000-0000-4000-8000-000000000002'};
 const cancelled={...assignment,employee_id:closed.employee_id,assignment_status:'cancelled'};
 const assignments=[assignment,unrelated,cancelled];
 const before=JSON.stringify(assignments);
 assert.deepEqual(shortlist([reference,proposed,available,closed],assignments)?.alternatives.map(row=>row.employee),
  [available.employee_id,closed.employee_id]);
 assert.equal(JSON.stringify(assignments),before);
});
test('a backup assignment draft returns to the same need and reopens the unfiltered reference comparison',()=>{
 const org='nexa-conseil';
 const origin=staffingNeedCandidatesHref(org,need,new URLSearchParams('staffingBackupFor='+employee('09')));
 assert.ok(origin);
 const comparison=new URL(origin,'https://p6one.example.test').searchParams;
 assert.equal(comparison.has('staffingBackupFor'),false);
 comparison.set('staffingBackupFor',reference.employee_id);
 const backup={...match,employee_id:employee('02'),qualification:candidate('02',40).decision};
 const draft=staffingCandidateAssignmentHref(org,backup,comparison,[backup]);
 assert.ok(draft);
 const draftParams=new URL(draft,'https://p6one.example.test').searchParams;
 assert.equal(draftParams.get('charge_resource'),backup.employee_id);
 const back=staffingCandidateAssignmentReturnHref(org,draftParams);
 assert.ok(back);
 const params=new URL(back,'https://p6one.example.test').searchParams;
 assert.equal(params.get('staffingCandidateNeedId'),need.id);
 assert.equal(params.get('staffingBackupFor'),reference.employee_id);
 assert.equal(params.has('charge_resource'),false);
 const close=staffingCandidateNeedBackHref(org,need,params);
 assert.ok(close);
 assert.equal(new URL(close,'https://p6one.example.test').searchParams.has('staffingBackupFor'),false);
});
