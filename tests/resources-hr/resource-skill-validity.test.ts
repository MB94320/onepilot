import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceSkillValidation} from '../../src/lib/hr/resourceSkills.ts';
import {resourceSkillDecision} from '../../src/lib/hr/resourceSkillDecision.ts';
test('dated validity is inclusive and fails closed for expired or malformed references',()=>{
 const row={validation_status:'manager_validated',validated_at:'stamp',validated_by_employee_id:'independent',valid_until:'2026-10-25'};
 assert.equal(resourceSkillValidation(row,'2026-10-25').validated,true);assert.equal(resourceSkillValidation(row,'2026-10-26').validated,false);
 assert.equal(resourceSkillValidation({...row,valid_until:'2026-02-31'},'2026-10-25').validated,false);
 assert.equal(resourceSkillValidation({...row,valid_until:null},'2026-10-25').validated,true);
});
test('independent reviewer explicitly selects a validated level and expiry, never implicitly copying the self level',()=>{
 const row={id:'aaaaaaaa-0000-4000-8000-000000000001',employee_id:'aaaaaaaa-0000-4000-8000-000000000002',updated_at:'2026-10-24T10:00:00.123456Z',current_level:0,validation_status:'declared'};
 const command=resourceSkillDecision(row,'manager_validated','proof','decision',2,'2027-10-25');assert.equal(command.values.current_level,2);assert.equal(command.values.valid_until,'2027-10-25');
 assert.equal(Object.hasOwn(command.values,'self_assessed_level'),false);assert.throws(()=>resourceSkillDecision(row,'manager_validated','proof','decision',2,'2026-02-31'),/invalide/);
});
