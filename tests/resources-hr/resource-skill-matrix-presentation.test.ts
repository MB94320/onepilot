import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resourceSkillMatrixCell as cell,resourceSkillMatrixScope,resourceSkillRequirementLevels as levels} from '../../src/lib/hr/resourceSkillMatrixPresentation.ts';
import {resourceSkillMatrixCopy} from '../../src/components/hr/resourceSkillMatrixCopy.ts';
test('all matrix dimensions preserve initial/current/target and explicit zero',()=>{
 const row={initial_level:0,current_level:2,target_level:4,validation_status:'declared'};
 assert.equal(cell(row,'initial',3).label,'N0');assert.equal(cell(row,'current',3).label,'N2 · déclaré');assert.equal(cell(row,'target',3).label,'N4');assert.equal(cell(row,'required',3).label,'N3 requis');assert.equal(cell(row,'gap',3).gap,null);assert.equal(cell(undefined,'initial',3).label,'Non renseigné');
});
test('localized matrix labels and tones preserve the canonical distinctions at the requirement horizon',()=>{
 const declared={current_level:0,validation_status:'declared'};
 const validated={...declared,validation_status:'manager_validated',validated_at:'2026-10-24',validated_by_employee_id:'reviewer',valid_until:'2026-11-14'};
 assert.equal(cell(declared,'current',1,false,'2026-11-14','en').label,'N0 · declared');
 assert.equal(cell({current_level:1,validation_status:'declared'},'gap',2).label,'N1 déclaré / N2 requis · couverture non prouvée');
 assert.deepEqual(cell({current_level:1,validation_status:'declared'},'gap',2,false,undefined,'en'),{label:'N1 declared / N2 required · coverage unproven',tone:'neutral',gap:null});
 assert.equal(cell(validated,'current',1,false,'2026-11-14','en').label,'N0 · validated');
 assert.equal(cell(validated,'gap',1,false,'2026-11-14','en').label,'1 level short');
 assert.equal(cell(validated,'gap',1,false,'2026-11-15','en').label,'Coverage unproven');
 assert.equal(cell(validated,'current',1,false,'2026-11-15','en').label,'N0 · expired');
 assert.equal(cell({...validated,valid_until:'bad'},'current',1,false,'2026-11-14','en').label,'N0 · validation unproven');
 assert.equal(cell(undefined,'current',0,false,undefined,'en').label,'Not provided');
 assert.equal(cell(undefined,'current',2,false,undefined,'fr',true).label,'Évaluation non visible dans ce périmètre');
 assert.equal(cell(undefined,'current',2,false,undefined,'en',true).label,'Assessment not visible in this scope');
 assert.equal(cell({current_level:null},'current',2,false,undefined,'fr',true).label,'Non renseigné');
 assert.equal(cell(undefined,'required',0,false,undefined,'en').label,'N0 required');
 assert.equal(cell(declared,'gap',0,true,undefined,'en').label,'Conflicting assessments');
 assert.deepEqual(Object.keys(resourceSkillMatrixCopy('fr').dimensions),Object.keys(resourceSkillMatrixCopy('en').dimensions));
 assert.equal(resourceSkillMatrixCopy('en').summary(2,'1','1',1),'2 resources · page 1/1 · 1 skill');
 assert.equal(resourceSkillMatrixCopy('fr').summary(1,'1','1',2),'1 ressource · page 1/1 · 2 compétences');
 assert.equal(resourceSkillMatrixCopy('en').summary(0,'1','1',0),'0 resources · page 1/1 · 0 skills');
});
test('matrix scopes reject unavailable sources or closed project filters without substituting all projects',()=>{
 const defaultScope={matrix_project:'all',matrix_dimension:'current',matrix_gaps:'all'};
 const open={id:'open',project_id:'project-open',title:'Authorized open project',staffing_status:'open'};
 const closed={...open,id:'archived',project_id:'project-closed',staffing_status:'archived'};
 assert.deepEqual(resourceSkillMatrixScope(defaultScope,[open,closed],true),{state:'ready',projects:['project-open'],openNeeds:[open]});
 for(const stateScope of [{...defaultScope,matrix_dimension:'gap'},{...defaultScope,matrix_gaps:'unknown'},{...defaultScope,matrix_project:'project-open'}]){
  assert.deepEqual(resourceSkillMatrixScope(stateScope,[open],false),{state:'source-unavailable',projects:[],openNeeds:[]});
 }
 assert.equal(resourceSkillMatrixScope({...defaultScope,matrix_project:'project-closed'},[open,closed],true).state,'project-unavailable');
 assert.deepEqual(resourceSkillMatrixScope(defaultScope,[open],false),{state:'ready',projects:[],openNeeds:[]});
 const route=readFileSync('src/app/[orgId]/(protected)/(skills)/rh/competences/page.tsx','utf8');
 const library=readFileSync('src/components/hr/ResourceSkillLibraryWorkspace.tsx','utf8');
 const matrix=readFileSync('src/components/hr/ResourceSkillMatrix.tsx','utf8');
 assert.match(route,/<HrTalentModulePage params=\{params\} moduleKey="skills"/);
 assert.match(library,/<ResourceSkillMatrix[\s\S]+organizationId=\{organizationId\}/);
 assert.match(matrix,/enabled:!!organizationId&&!!actorId&&cap\.canRead&&ids\.length>0&&state==='ready'/);
 assert.match(matrix,/resourcePagedCollection<ResourceSkillMatrixAssessment>[\s\S]+\.eq\('organization_id',organizationId\)\.in\('employee_id',ids\)[\s\S]+\.order\('id'\)\.range\(from,to\)/);
 assert.match(matrix,/if\(state!=='ready'\)return[\s\S]*P6CoverageNotice[\s\S]*<ResourceDataTable/);
 assert.match(matrix,/resourceSkillRequirementLevels\(openNeeds,links,projectScope\)/);
});

test('a verified fixed project rejects the URL project filter and treats no open need as an empty source',()=>{
 const scope={matrix_project:'foreign-project',matrix_dimension:'required',matrix_gaps:'all'};
 const atProject={id:'authorized-need',project_id:'authorized-project',title:'Need',staffing_status:'open'};
 const foreign={...atProject,id:'other-need',project_id:'foreign-project'};
 const fixed=resourceSkillMatrixScope(scope,[atProject,foreign],true,atProject.project_id);
 assert.deepEqual(fixed,{state:'ready',openNeeds:[atProject],projects:[atProject.project_id]});
 assert.equal(resourceSkillMatrixScope(scope,[foreign],true,atProject.project_id).state,'ready');
 assert.equal(resourceSkillMatrixScope(scope,[foreign],true,atProject.project_id).openNeeds.length,0);
 assert.equal(resourceSkillMatrixScope(scope,[atProject],false,atProject.project_id).state,'source-unavailable');
 const matrix=readFileSync('src/components/hr/ResourceSkillMatrix.tsx','utf8');
 assert.match(matrix,/projectScope=fixedProject\?\.id\?\?scope\.matrix_project/);
 assert.match(matrix,/fixedProject\?<p>\{copy\.project\} · <strong>\{fixedProject\.label\}/);
});

test('a staffing gap requires independent current validation; expired and ambiguous evidence cannot cover',()=>{
 const row={current_level:0,validation_status:'manager_validated',validated_at:'2026-10-24',validated_by_employee_id:'reviewer'};
 assert.equal(cell(row,'gap',3).gap,3);assert.equal(cell({...row,current_level:3},'gap',3).label,'Exigence couverte');
 assert.equal(cell({...row,validation_status:'expired'},'gap',3).gap,null);assert.equal(cell(row,'gap',3,true).tone,'danger');assert.equal(cell(row,'required',undefined).label,'Non requis');assert.equal(cell(row,'required',0).label,'N0 requis');
});
test('requirements use canonical skill/project ids and the maximum explicit open need, not display names',()=>{
 const needs=[{id:'a',project_id:'project-a',title:'Same name',staffing_status:'open'},{id:'b',project_id:'project-b',title:'Same name',staffing_status:'open'},{id:'c',project_id:'project-a',title:'Cancelled',staffing_status:'cancelled'}];
 const links=[{staffing_need_id:'a',canonical_skill_id:'skill',required_level:1},{staffing_need_id:'b',canonical_skill_id:'skill',required_level:3},{staffing_need_id:'c',canonical_skill_id:'other',required_level:4}];
 assert.equal(levels(needs,links).get('skill'),3);assert.equal(levels(needs,links,'project-a').get('skill'),1);assert.equal(levels(needs,links).has('other'),false);
 assert.equal(levels(needs,[...links,{staffing_need_id:'a',canonical_skill_id:'skill',required_level:null}]).get('skill'),null);
});

test('the collective matrix keeps explicit declarations separate from independently validated levels',()=>{
 const observation={initial_level:0,self_assessed_level:2,current_level:3,target_level:4,
  validation_status:'manager_validated',validated_at:'2026-07-01',validated_by_employee_id:'manager',valid_until:'2027-07-01'};
 const shown=(dimension:Parameters<typeof cell>[1],date='2026-12-12')=>
  cell(observation,dimension,3,false,date).label;
 assert.equal(shown('initial'),'N0');
 assert.equal(shown('declared'),'N2');
 assert.equal(shown('validated'),'N3');
 assert.equal(shown('target'),'N4');
 assert.equal(shown('required'),'N3 requis');
 assert.equal(shown('validated','2027-07-02'),'Non renseigné');
 assert.equal(shown('declared','2027-07-02'),'N2');
});
