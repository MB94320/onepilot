import {test} from 'node:test';import assert from 'node:assert/strict';
import {recruitmentNextGate,recruitmentAlerts,recruitmentAge,recruitmentPipeline,recruitmentOnboardingHandoff,recruitmentResourceHandoff,recruitmentSelection,type RecruitmentRecord} from '../../src/lib/hr/resourceRecruitment.ts';
const row=(values:Record<string,unknown>):RecruitmentRecord=>({id:'case',organization_id:'tenant',version:1,created_at:'2026-10-20T12:00:00Z',...values});
test('optional second technical interview and reserve retain the exact next gate',()=>{
 assert.equal(recruitmentNextGate(row({stage:'technical_1'}),1),'hr_interview');assert.equal(recruitmentNextGate(row({stage:'technical_1'}),2),'technical_2');
 assert.equal(recruitmentNextGate(row({stage:'reserve',evaluations:[{gate:'technical_2',verdict:'reserve'}]}),2),'technical_2');
 assert.equal(recruitmentNextGate(row({stage:'reserve',evaluations:[{gate:'hr_interview',verdict:'go'}]}),1),null);
});
test('alerts are sourced and terminal paths do not retain a fabricated next action warning',()=>{
 assert.deepEqual(recruitmentAlerts(row({stage:'new'}),'2026-10-25'),['Prochaine action à définir']);
 assert.deepEqual(recruitmentAlerts(row({stage:'withdrawn',next_action_on:'2026-10-21'}),'2026-10-25'),[]);
 assert.ok(recruitmentAlerts(row({stage:'trial',next_action:'Bilan',trial_end_on:'2026-10-25'}),'2026-10-25').includes('Échéance d’essai atteinte'));
 assert.ok(recruitmentAlerts(row({stage:'new',next_action:'Appeler'}),'2026-10-25').includes('Échéance de prochaine action à définir'));
 assert.equal(recruitmentAge(null,new Date('2026-10-25T12:00:00Z')),null);assert.equal(recruitmentAge('2026-10-20T12:00:00Z',new Date('2026-10-25T12:00:00Z')),5);
});
test('each pipeline state has one projection, never a second state master',()=>{
 const states=recruitmentPipeline.flatMap(group=>group.stages);assert.equal(new Set(states).size,states.length);assert.ok(states.includes('resource_active'));assert.ok(states.includes('offer_refused'));
});

test('uncertain create resumes only its exact canonical UUID after F5, never a homonym',()=>{
 const id='10c442bd-4086-4997-88f1-f5d6ae3545df',persisted=row({id,candidate_name:'Même nom'}),homonym=row({id:'20c442bd-4086-4997-88f1-f5d6ae3545df',candidate_name:'Même nom'});
 assert.equal(recruitmentSelection([homonym],'new',id).creating,true);
 assert.equal(recruitmentSelection([homonym,persisted],'new',id).selected,persisted);
 assert.equal(recruitmentSelection([homonym,persisted],'new',id).creating,false);
 assert.deepEqual(recruitmentSelection([persisted],'new','invalid'),{selected:undefined,creating:false});
});

test('resource handoff preserves returned identity and does not choose an ambiguous or foreign contract',()=>{
 const people=[{id:'returned'},{id:'homonym'}];
 const contracts=[{id:'foreign-contract',employee_id:'homonym'},{id:'canonical-contract',employee_id:'returned'}];
 assert.deepEqual(recruitmentResourceHandoff(people,contracts,'returned'),{employee_id:'returned',contract_id:'canonical-contract'});
 assert.deepEqual(recruitmentResourceHandoff(people,[...contracts,{id:'future-contract',employee_id:'returned'}],'returned'),{employee_id:'returned',contract_id:''});
 assert.deepEqual(recruitmentResourceHandoff(people,[],'returned'),{employee_id:'returned',contract_id:''});
 assert.throws(()=>recruitmentResourceHandoff(people,contracts,'inaccessible'),/relue/);
});

test('onboarding handoff requires both the returned plan ID and the exact canonical resource',()=>{
 const plans=[{id:'returned-plan',employee_id:'returned-person'},{id:'other-plan',employee_id:'homonym'}];
 assert.equal(recruitmentOnboardingHandoff(plans,'returned-plan','returned-person'),'returned-plan');
 assert.throws(()=>recruitmentOnboardingHandoff(plans,'other-plan','returned-person'),/relu/);
 assert.throws(()=>recruitmentOnboardingHandoff(plans,'missing','returned-person'),/relu/);
});
