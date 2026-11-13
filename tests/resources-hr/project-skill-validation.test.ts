import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalAssessment,validatedAssessmentLevel,skillPeopleCoverage} from '../../src/lib/projects/skillAssessment.ts';
const attested={id:'assessment',employee_id:'person',canonical_skill_id:'skill',current_level:3,validation_status:'manager_validated',validated_at:'2026-10-22T12:00:00Z',validated_by_employee_id:'authority',valid_until:'2027-06-30'};
test('Project coverage requires the same attestation and validity as the RH master',()=>{
 for(const patch of [{validation_status:'declared'},{validated_at:null},{validated_by_employee_id:null},{valid_until:'2026-10-01'},{valid_until:'2027-02-30'}])assert.equal(validatedAssessmentLevel({...attested,...patch},'2027-03-26'),null);
 assert.equal(validatedAssessmentLevel(attested,'2027-03-26'),3);
 assert.equal(validatedAssessmentLevel({...attested,current_level:0},'2027-03-26'),0);
});
test('Declared enough is not validated coverage; unknown is not zero',()=>{
 assert.equal(skillPeopleCoverage([{...attested,validation_status:'declared'}],['person'],'skill',3,1,{required:true,asOf:'2027-03-26'}).percent,null);
 assert.deepEqual(skillPeopleCoverage([attested],['person','person','unknown'],'skill',3,1,{required:true,asOf:'2027-03-26'}),{qualifying:1,unknown:1,percent:100});
 assert.equal(skillPeopleCoverage([attested],['person'],'different-skill',3,1,{required:true,asOf:'2027-03-26'}).percent,null);
});
test('Conflicting active observations stay unavailable instead of arbitrarily picking the newest',()=>{
 assert.equal(canonicalAssessment([attested,{...attested,id:'other',current_level:4,updated_at:'2026-10-26'}],'person','skill'),undefined);
 assert.equal(canonicalAssessment([attested,{...attested,id:'archived',archived_at:'2026-10-26'}],'person','skill')?.id,'assessment');
});
