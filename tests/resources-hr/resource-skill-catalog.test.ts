import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceSkillCatalogDraft,resourceSkillCatalogValues,resourceSkillClassification,resourceSkillCatalogStatus,resourceSkillRepresentedChapterCount} from '../../src/lib/hr/resourceSkillCatalog.ts';
test('catalogue definitions preserve explicit N0 and unknown levels without touching assessments or actors',()=>{
 const draft=resourceSkillCatalogDraft({id:'canonical',name:'Source',code:'CODE',level_expectations:{0:'Aucune pratique démontrée',2:'Autonome'},level_evidence:{2:'Observation datée'}});
 const value=resourceSkillCatalogValues(draft,[]);assert.deepEqual(value.level_expectations,{'0':'Aucune pratique démontrée','2':'Autonome'});assert.deepEqual(value.level_evidence,{'2':'Observation datée'});assert.ok(!Object.hasOwn(value,'current_level'));assert.ok(!Object.hasOwn(value,'organization_id'));assert.ok(!Object.hasOwn(value,'validated_by_employee_id'));
});
test('classification is selected from the existing chapter/subchapter identity, never inferred by name',()=>{
 const row={id:'id',code:'C',name:'Skill',chapter_code:'CH01',subchapter_code:'SC01',family:'Chapitre',category:'Sous-chapitre'};
 const draft=resourceSkillCatalogDraft(row);assert.equal(draft.classification,resourceSkillClassification(row));assert.equal(resourceSkillCatalogValues(draft,[row]).category,'Sous-chapitre');assert.throws(()=>resourceSkillCatalogValues({...draft,classification:'other'},[row]));
});
test('inactive catalogue entries retain all level definitions and history identity',()=>{
 const row={id:'canonical',name:'Skill',code:'CODE',is_active:false,level_expectations:{4:'Expert'},level_evidence:{4:'Certification'}};
 const draft=resourceSkillCatalogDraft(row);assert.equal(draft.is_active,false);const value=resourceSkillCatalogValues(draft,[]);assert.equal(value.level_expectations['4'],'Expert');assert.equal(value.level_evidence['4'],'Certification');assert.equal(Object.hasOwn(value,'id'),false);
});
test('invalid definitions and missing required fields are rejected instead of inventing defaults',()=>{
 const draft=resourceSkillCatalogDraft();assert.throws(()=>resourceSkillCatalogValues(draft,[]));const valid={...draft,code:'QA',name:'QA Skill'};assert.deepEqual(resourceSkillCatalogValues(valid,[]).level_expectations,{});assert.throws(()=>resourceSkillCatalogValues({...valid,criticality:'rainbow'},[]));assert.throws(()=>resourceSkillCatalogValues({...valid,evidence:{0:'x'.repeat(4001)}},[]));
});
test('catalogue status excludes inactive, archived and unknown entries from the active KPI',()=>{
 const rows=[{is_active:true},{is_active:false},{is_active:true,archived_at:'2026-10-24'},{is_active:null},{}];
 assert.equal(rows.filter(row=>resourceSkillCatalogStatus(row)==='active').length,1);assert.equal(rows.filter(row=>resourceSkillCatalogStatus(row)==='inactive').length,2);assert.equal(rows.filter(row=>resourceSkillCatalogStatus(row)==='unknown').length,2);
});

test('represented chapters count historical chapter labels and deduplicate known identities',()=>{
 assert.equal(resourceSkillRepresentedChapterCount([{family:'Ingénierie',chapter_code:null}]),1);
 assert.equal(resourceSkillRepresentedChapterCount([{}, {family:'   ',chapter_code:' '}]),0);
 assert.equal(resourceSkillRepresentedChapterCount([
  {chapter_code:'ENG',family:'Ingénierie'},
  {chapter_code:'eng',family:'Engineering'},
  {family:' INGE\u0301NIERIE '},
  {family:'Engineering'},
  {family:'Gestion  de projet'},
  {family:' gestion de projet '},
  {chapter_code:'QHSE'},
 ]),3);
});
