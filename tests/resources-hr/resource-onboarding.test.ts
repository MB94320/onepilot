import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceOnboardingSteps,resourceOnboardingStats,resourceOnboardingTemplate} from '../../src/lib/hr/resourceOnboarding.ts';
import {resourceAuditEntityLabel} from '../../src/lib/hr/resourceContracts.ts';
test('onboarding never manufactures template steps when the source is empty',()=>{
 assert.deepEqual(resourceOnboardingSteps(null),[]);assert.equal(resourceOnboardingStats([]).progress,null);
 const template=resourceOnboardingTemplate();assert.ok(template.length>10);assert.equal(template.every(step=>step.status==='todo'&&!step.owner_employee_id&&!step.due_date),true);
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
