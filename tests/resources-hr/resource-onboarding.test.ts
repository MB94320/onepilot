import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceOnboardingSteps,resourceOnboardingSchedule,resourceOnboardingStats,resourceOnboardingTemplate,resourceOnboardingClosure} from '../../src/lib/hr/resourceOnboarding.ts';
import {resourceOnboardingChanges} from '../../src/lib/hr/resourceOnboardingDecision.ts';
import {resourceAuditEntityLabel} from '../../src/lib/hr/resourceContracts.ts';
test('onboarding never manufactures template steps when the source is empty',()=>{
 assert.deepEqual(resourceOnboardingSteps(null),[]);assert.equal(resourceOnboardingStats([]).progress,null);
 const template=resourceOnboardingTemplate();assert.equal(template.length,28);assert.equal(template.every(step=>step.status==='todo'&&!step.owner_employee_id&&!step.due_date),true);
});
test('onboarding progress excludes explicit NA, retains unknown and all persisted steps',()=>{
 const rows=resourceOnboardingSteps([{id:'extra',label:'Canonical actual step',theme:'Specific',status:'done',owner_employee_id:'person',custom_metadata:'retained'},{id:'na',status:'not_applicable'}]);
 assert.equal(rows.length,2);assert.equal(rows[0].custom_metadata,'retained');assert.equal(rows[0].owner_employee_id,'person');assert.equal(resourceOnboardingStats(rows).progress,100);
 assert.equal(resourceOnboardingStats(resourceOnboardingSteps([{status:'unknown'}])).progress,null);
 assert.equal(resourceOnboardingStats(resourceOnboardingSteps([{status:'not_applicable'}])).progress,null);
});
test('new operational audit kinds use the existing server ledger vocabulary',()=>{
 assert.equal(resourceAuditEntityLabel('onboarding'),'Plan d’intégration');assert.equal(resourceAuditEntityLabel('review'),'Entretien');assert.equal(resourceAuditEntityLabel('review_cycle'),'Cycle d’entretiens');
});

test('onboarding schedule distinguishes actual completion, overdue and undated steps',()=>{
 const steps=resourceOnboardingSteps([
  {id:'undated',status:'todo'},
  {id:'invalid',status:'todo',due_date:'2026-02-31'},
  {id:'done',status:'done',due_date:'2026-03-01',completed_date:'2026-03-02'},
  {id:'pending',status:'todo',planned_start_date:'2026-02-28',due_date:'2026-03-01',completed_date:'2026-02-28'},
  {id:'due-today',status:'todo',due_date:'2026-03-04'},
  {id:'exempt',status:'not_applicable',due_date:'2026-03-01'},
 ]);
 const schedule=resourceOnboardingSchedule(steps,'2026-03-04',true);
 assert.deepEqual(schedule.map(item=>item.step.id),['done','pending','exempt','due-today','undated','invalid']);
 assert.deepEqual(schedule.filter(item=>item.overdue).map(item=>item.step.id),['pending']);
 assert.equal(schedule[0].completed,'2026-03-02');
 assert.equal(schedule[1].plannedStart,'2026-02-28');
 assert.equal(schedule[1].completed,null);
 assert.equal(schedule[5].due,null);
 assert.equal(resourceOnboardingSchedule(steps,'2026-03-04',false).some(item=>item.overdue),false);
 assert.deepEqual(resourceOnboardingSchedule([],'2026-03-04',true),[]);
});

test('onboarding closure identifies outstanding work in the canonical 28-step plan',()=>{
 const plan={saved:true,structureChanged:false,employeeId:'employee',managerId:'manager',managerDecision:'validated',hrDecision:'validated'};
 const steps=resourceOnboardingTemplate();
 const partial=resourceOnboardingClosure(steps,plan);
 assert.equal(partial.applicable,28);
 assert.equal(partial.unfinished,28);
 assert.equal(partial.unassigned,28);
 assert.equal(partial.undated,28);
 assert.equal(partial.ready,false);
 const complete=steps.map(step=>({...step,status:'OK',owner_employee_id:'manager',due_date:'2026-03-01'}));
 const withReview=complete.map((step,index)=>index===0?{...step,requires_proof:true,proof_reference:'',tutoring:{decision:'pending'}}:step);
 const incomplete=resourceOnboardingClosure(withReview,plan);
 assert.equal(incomplete.unproven,1);
 assert.equal(incomplete.pendingTutoring,1);
 assert.equal(incomplete.ready,false);
 const reviewed=withReview.map((step,index)=>index===0?{...step,proof_reference:'GED-123',tutoring:{decision:'with_reservations'}}:step);
 assert.equal(resourceOnboardingClosure(reviewed,plan).ready,true);
 assert.equal(resourceOnboardingClosure(reviewed,{...plan,structureChanged:true}).ready,false);
 assert.equal(resourceOnboardingClosure(reviewed,{...plan,managerId:'employee'}).ready,false);
 assert.equal(resourceOnboardingClosure(reviewed,{...plan,hrDecision:'to_do'}).ready,false);
 assert.equal(resourceOnboardingClosure(reviewed,{...plan,saved:false}).ready,false);
 const exempt={...steps[0],status:'NA',requires_proof:true,tutoring:{decision:'pending'}};
 assert.equal(resourceOnboardingClosure([exempt],plan).ready,false);
 assert.equal(resourceOnboardingClosure([...reviewed.slice(1),exempt],plan).ready,true);
});

test('onboarding can close with the final independent decision in the same save',()=>{
 const steps=[{id:'confirmed',label:'Confirmed',status:'done',owner_employee_id:'manager',due_date:'2026-03-01'}];
 const before={
  status:'in_progress',manager_validation_status:'validated',hr_validation_status:'to_do',checklist_items:steps,
 };
 const after={...before,status:'completed',hr_validation_status:'validated',onboarding_decision_note:'Reviewed by HR.'};
 const command=resourceOnboardingChanges(before,after);
 assert.equal(command.issue,null);
 assert.equal(command.structureChanged,false);
 assert.deepEqual(command.patch,{status:'completed',hr_validation_status:'validated',onboarding_decision_note:'Reviewed by HR.'});
 const plan={
  saved:true,structureChanged:command.structureChanged,employeeId:'employee',managerId:'manager',
  managerDecision:after.manager_validation_status,hrDecision:after.hr_validation_status,
 };
 assert.equal(resourceOnboardingClosure(steps,{...plan,hrDecision:before.hr_validation_status}).ready,false);
 assert.equal(resourceOnboardingClosure(steps,plan).ready,true);
});
