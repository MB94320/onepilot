import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceOnboardingChanges,resourceOnboardingDecisionConfirmed} from '../../src/lib/hr/resourceOnboardingDecision.ts';

const values={employee_id:'emp',manager_employee_id:'manager',start_date:'2026-12-01',
 target_end_date:'2027-01-31',checklist_items:[{label:'Accueil',status:'done'}],
 manager_validation_status:'validated',hr_validation_status:'validated',probation_validation_status:'to_do',
 onboarding_decision_note:null};
const decided={...values,probation_validation_status:'validated',onboarding_decision_note:'  Entretien de suivi réalisé.  '};

test('a probation decision sends only the changed decision and rationale, leaving legacy steps unchanged',()=>{
 const command=resourceOnboardingChanges(values,decided);
 assert.equal(command.structureChanged,false);
 assert.equal(command.issue,null);
 assert.deepEqual(command.patch,{probation_validation_status:'validated',onboarding_decision_note:'Entretien de suivi réalisé.'});
 assert.equal(resourceOnboardingChanges(values,{...decided,onboarding_decision_note:' '}).issue,'reason-required');
 assert.equal(resourceOnboardingChanges(values,{...decided,target_end_date:'2027-02-01'}).issue,'structure-changed');
 assert.deepEqual(resourceOnboardingChanges(values,{...values,onboarding_decision_note:'Retouché seul'}).patch,{});
});

test('the exact newer decision needs readback even after an acknowledged RPC',()=>{
 const {patch}=resourceOnboardingChanges(values,decided);
 const identity={organizationId:'nexa',employeeId:'emp',id:'plan',expectedVersion:'2026-12-01T10:00:00.123400+00:00'};
 const readback={...values,...patch,organization_id:'nexa',id:'plan',updated_at:'2026-12-01T10:00:00.123401+00:00'};
 assert.equal(resourceOnboardingDecisionConfirmed(identity,patch,readback),true);
 assert.equal(resourceOnboardingDecisionConfirmed(identity,patch,{...readback,probation_validation_status:'to_do'}),false);
 assert.equal(resourceOnboardingDecisionConfirmed(identity,patch,{...readback,updated_at:identity.expectedVersion}),false);
 assert.equal(resourceOnboardingDecisionConfirmed(identity,patch,{...readback,organization_id:'orion'}),false);
 assert.equal(resourceOnboardingDecisionConfirmed(identity,patch,{...readback,employee_id:'another'}),false);
});
