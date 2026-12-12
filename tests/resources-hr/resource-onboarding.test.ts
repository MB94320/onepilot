import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceOnboardingSteps,resourceOnboardingSchedule,resourceOnboardingStats,resourceOnboardingTemplate} from '../../src/lib/hr/resourceOnboarding.ts';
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
