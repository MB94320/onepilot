import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resourceSkillRadar,resourceSkillRadarDefaultSeries} from '../../src/lib/hr/resourceSkillRadar.ts';
const catalog=[{id:'a',family:'Engineering',category:'Automation'},{id:'b',family:'Delivery',category:'Quality'},{id:'same-name-other-id',family:'Other'}];
const needs=[{id:'need',project_id:'project',title:'Need',staffing_status:'open',end_date:'2027-03-31'}];
const links=[{staffing_need_id:'need',canonical_skill_id:'a',required_level:3}];
const attested={id:'one',employee_id:'person',canonical_skill_id:'a',current_level:0,target_level:4,validation_status:'manager_validated',validated_at:'2026-10-01',validated_by_employee_id:'independent',valid_until:'2027-06-30'};
test('radar keeps N0, unknown, declarations and independent validation distinct at the need horizon',()=>{
 const result=resourceSkillRadar({catalog,needs,links,rows:[attested,{...attested,id:'two',employee_id:'other',current_level:4,validation_status:'declared'},{...attested,id:'three',employee_id:'expired',current_level:3,valid_until:'2027-01-01'}],asOf:'2026-10-27'});
 assert.equal(result[0].current,0);assert.equal(result[0].target,4);assert.equal(result[0].required,3);
 assert.equal(result[0].currentCount,1);assert.equal(result[0].unvalidated,2);assert.equal(result[0].requiredCount,1);
 assert.equal(result[0].recorded,2.33);assert.equal(result[0].recordedCount,3);
 assert.equal(resourceSkillRadar({catalog,needs,links,rows:[{...attested,validation_status:'declared'}],asOf:'2026-10-27'})[0].current,null);
});
test('conflicting canonical pairs are unavailable; archived rows and unrelated IDs never contribute',()=>{
 const result=resourceSkillRadar({catalog,needs,links,rows:[attested,{...attested,id:'conflict',current_level:4},{...attested,id:'archived',employee_id:'archived',archived_at:'2026-10-26'},{...attested,id:'unmapped',employee_id:'unknown',canonical_skill_id:'missing'}],asOf:'2026-10-27'});
 assert.equal(result[0].current,null);assert.equal(result[0].target,null);assert.equal(result[0].conflicts,1);assert.equal(result[0].observations,1);
});
test('project/chapter scopes and requirement-only axes do not borrow other projects or invent a population',()=>{
 const result=resourceSkillRadar({catalog,needs:[...needs,{...needs[0],id:'other',project_id:'other'}],links:[...links,{staffing_need_id:'other',canonical_skill_id:'b',required_level:4}],projectId:'project',chapter:'Engineering',dimension:'category',rows:[],asOf:'2026-10-27'});
 assert.equal(result.length,1);assert.equal(result[0].axis,'Automation');assert.equal(result[0].observations,0);assert.equal(result[0].current,null);assert.equal(result[0].required,3);
});

test('the global detail retains catalogue axes without observations and proves coverage on a common population',()=>{
 const rows=[{...attested,current_level:3,self_assessed_level:0},{...attested,id:'two',employee_id:'other',current_level:4,self_assessed_level:2,validation_status:'declared'}];
 const axes=resourceSkillRadar({catalog,rows,needs,links,dimension:'skill',includeCatalog:true,population:2,asOf:'2026-10-27'});
 const a=axes.find(axis=>axis.id==='a')!;
 assert.equal(a.declared,1); assert.equal(a.current,3); assert.equal(a.gap,0);
 assert.equal(a.expected,2); assert.equal(a.comparable,1); assert.equal(a.coverage,50);
 const unobserved=axes.find(axis=>axis.id==='same-name-other-id')!;
 assert.equal(unobserved.declared,null); assert.equal(unobserved.current,null); assert.equal(unobserved.coverage,null);
});

test('le radar préfère un niveau déclaré mesuré et sélectionne une autre source si la déclaration est vide',()=>{
 const keys=['declared','current','target'] as const;
 assert.equal(resourceSkillRadarDefaultSeries(keys,[{declared:null,current:1},{current:0},{current:3}]),'current');
 assert.equal(resourceSkillRadarDefaultSeries(keys,[{declared:0,current:1},{declared:1,current:3},{declared:2,current:4}]),'declared');
 assert.equal(resourceSkillRadarDefaultSeries(keys,[{declared:null,target:0}]),'target');
 assert.equal(resourceSkillRadarDefaultSeries(keys,[{declared:null,current:null}]),'declared');
});

test('only detailed skill axes carry the exact catalogue identifier into the active workflow',()=>{
 const radar=readFileSync('src/components/hr/ResourceSkillRadarPanel.tsx','utf8');
 const axes=resourceSkillRadar({catalog,rows:[attested],needs,links,dimension:'skill',includeCatalog:true});
 assert.equal(axes.find(axis=>axis.id==='a')?.id,attested.canonical_skill_id);
 assert.match(radar,/actions=\{dimension==='skill'&&onOpenSkill\?row=><P6Button onClick=\{\(\)=>onOpenSkill\(row.id\)\}/);
});
