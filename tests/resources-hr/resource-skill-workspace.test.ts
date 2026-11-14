import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resourceSkillHierarchy,resourceSkillBatchCommand,resourceSkillSelfLevel,resourceSkillOpenGroups,resourceSkillToggleGroup,resourceSkillHistorySource,type ResourceSkillObservation} from '../../src/lib/hr/resourceSkillWorkspace.ts';
import {resourceSkillAssessmentIndex} from '../../src/lib/hr/resourceSkills.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

test('an assessment history URL restores the exact assessment and closing it preserves the matrix scope',()=>{
 const previous=new URLSearchParams('tab=library&library_view=resource&skill_resource=person-a&skill_chapter=Engineering&skill_page=1');
 const defaults={skill_history:''};
 const current=new URLSearchParams(mergeWorkspaceQuery(previous,defaults,{skill_history:'assessment-a'}));
 assert.equal(readWorkspaceQuery(current,defaults).skill_history,'assessment-a');
 assert.equal(mergeWorkspaceQuery(current,defaults,{skill_history:''}),previous.toString());
});

test('history only resolves a visible active assessment for the selected employee',()=>{
 const record:ResourceSkillObservation={id:'assessment-a',employee_id:'person-a',canonical_skill_id:'skill-a',updated_at:'version'};
 const visible=resourceSkillAssessmentIndex([record]);
 assert.equal(resourceSkillHistorySource(record.id,record.employee_id,visible),record);
 assert.equal(resourceSkillHistorySource(record.id,'person-b',visible),null);
 assert.equal(resourceSkillHistorySource('assessment-b',record.employee_id,visible),null);
 assert.equal(resourceSkillHistorySource(record.id,undefined,visible),null);
 assert.equal(resourceSkillHistorySource(record.id,record.employee_id,resourceSkillAssessmentIndex([{...record,archived_at:'archived'}])),null);
 assert.equal(resourceSkillHistorySource(record.id,record.employee_id,resourceSkillAssessmentIndex([record,{...record,id:'conflict'}])),null);
});

test('the mounted history drawer only loads the exact authorized evaluation ledger and clears selection on resource change',()=>{
 const source=readFileSync(new URL('../../src/components/hr/ResourceSkillAssessmentWorkspace.tsx',import.meta.url),'utf8');
 assert.match(source,/cap\.canRead&&query\.isSuccess&&!historyPending\?resourceSkillHistorySource\(scope\.skill_history,person\?\.id,index\)/);
 assert.match(source,/refetchOnMount:'always'/);
 assert.match(source,/setScope\(\{skill_resource:id,skill_page:'0',skill_history:'',\.\.\.resource360SkillsDefaults\}\)/);
 assert.match(source,/employeeId=\{historyRow\.employee_id\} entityId=\{historyRow\.id\} entityTypes=\{\['skill_assessment'\]\}/);
 assert.match(source,/Assessment unavailable/);
});
test('829 canonical skills remain available with bounded hierarchical collapse and no duplicated IDs',()=>{
 const skills=Array.from({length:829},(_,i)=>({id:'skill-'+i,name:'Skill '+i,family:'Chapter '+i%16,category:'Sub '+i%69}));
 const closed=resourceSkillHierarchy(skills,new Set(),new Set());assert.equal(closed.length,16);assert.equal(closed.reduce((n,r)=>n+r.count,0),829);
 const chapters=new Set(skills.map(s=>s.family)),subs=new Set(skills.map(s=>JSON.stringify([s.family,s.category]))),opened=resourceSkillHierarchy(skills,chapters,subs);
 assert.equal(opened.filter(r=>r.kind==='skill').length,829);assert.equal(new Set(opened.map(r=>r.id)).size,opened.length);
 const first=resourceSkillHierarchy(skills,new Set(['Chapter 0']),subs);assert.ok(first.length<opened.length);assert.equal(first.filter(r=>r.kind==='skill').length,skills.filter(s=>s.family==='Chapter 0').length);
});
test('inline declaration never writes validated level, authority, timestamp or evidence',()=>{
 const row:ResourceSkillObservation={id:'row',employee_id:'person',canonical_skill_id:'skill',updated_at:'version',initial_level:0,current_level:2,validation_status:'manager_validated',validated_at:'stamp',validated_by_employee_id:'independent',evidence:'proof'};
 const command=resourceSkillBatchCommand({id:row.id,skillId:'skill',expected_updated_at:row.updated_at,self:4,target:3},row);
 assert.deepEqual(command.values,{self_assessed_level:4,target_level:3});assert.equal(resourceSkillSelfLevel(row),null);
 assert.equal(resourceSkillSelfLevel({...row,self_assessed_level:0}),0);
});
test('new batch rows require explicit initial; unknown stays unknown and N0 stays zero',()=>{
 assert.throws(()=>resourceSkillBatchCommand({id:'new',skillId:'skill',expected_updated_at:null,self:0}),/initial/);
 assert.throws(()=>resourceSkillBatchCommand({id:'new',skillId:'skill',expected_updated_at:null,initial:0}),/déclaration/);
 const values=resourceSkillBatchCommand({id:'new',skillId:'skill',expected_updated_at:null,initial:0,self:0}).values;
 assert.equal(values.initial_level,0);assert.equal(values.self_assessed_level,0);assert.equal(values.validation_status,'declared');
 assert.throws(()=>resourceSkillBatchCommand({id:'new',skillId:'skill',expected_updated_at:null,initial:0,self:5}),/N0/);
});
test('expand state stays compact across F5 and preserves one collapsed group among hundreds',()=>{
 const keys=Array.from({length:829},(_,i)=>'Canonical group '+i),closed=resourceSkillToggleGroup('*',keys[10]);
 assert.ok(closed.length<60);assert.equal(resourceSkillOpenGroups(closed,keys).size,828);assert.equal(resourceSkillOpenGroups(closed,keys).has(keys[10]),false);
 assert.equal(resourceSkillToggleGroup(closed,keys[10]),'*');assert.equal(resourceSkillOpenGroups('[]',keys).size,0);
});
