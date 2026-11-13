import test from 'node:test';import assert from 'node:assert/strict';
import {resourceTutoring,resourceTutoringError} from '../../src/lib/hr/resourceTutoring.ts';
const base={objective:'Accueil sur projet',expected_knowledge:'Appliquer la revue de livraison',importance:'important',project_id:'project',skill_ids:['skill'],decision:'pending',decision_note:''};
test('generic integration steps remain generic; tutoring retains canonical links and server stamps',()=>{
 assert.equal(resourceTutoring(undefined),null);assert.equal(resourceTutoringError(undefined),null);
 assert.deepEqual(resourceTutoring({...base,validated_by:'actor',validated_at:'2026-10-26T00:00:00Z'}),{...base,validated_by:'actor',validated_at:'2026-10-26T00:00:00Z'});
 assert.equal(resourceTutoringError(base),null);
});
test('tutoring needs an explicit objective, knowledge and explanations for reserves or rejection',()=>{
 assert.ok(resourceTutoringError({...base,expected_knowledge:''}));
 for(const decision of ['with_reservations','rejected']){assert.ok(resourceTutoringError({...base,decision}));assert.equal(resourceTutoringError({...base,decision,decision_note:'Revoir une démonstration'}),null);}
 assert.ok(resourceTutoringError({...base,objective:'x'.repeat(4001)}));
});
