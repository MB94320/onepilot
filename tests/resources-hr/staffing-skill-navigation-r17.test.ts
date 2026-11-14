import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {staffingNeedsSkillScope,staffingSkillCatalogueHref,staffingSkillNeedsHref,staffingSkillProjectContext} from '../../src/lib/hr/staffingSkillNavigation.ts';

const skillA='11111111-1111-4111-8111-111111111111';
const skillB='22222222-2222-4222-8222-222222222222';
const needA='33333333-3333-4333-8333-333333333333';
const needB='44444444-4444-4444-8444-444444444444';
const projectA='55555555-5555-4555-8555-555555555555';
const projectB='66666666-6666-4666-8666-666666666666';
const resource='77777777-7777-4777-8777-777777777777';

test('matrix and resource assessment keep their exact project through the needs register and its return',()=>{
 const needs=[{id:needA,project_id:projectA,title:'Need A',staffing_status:'open'},{id:needB,project_id:projectB,title:'Need B',staffing_status:'closed'}];
 const links=[{staffing_need_id:needA,canonical_skill_id:skillA,required_level:0},{staffing_need_id:needB,canonical_skill_id:skillA,required_level:3}];
 const scoped=staffingNeedsSkillScope(needs.filter(row=>row.project_id===projectA),links,[{id:skillA}],skillA);
 assert.deepEqual(scoped.rows.map(row=>row.id),[needA]);
 for(const view of ['matrix','resource'] as const){
  const context=staffingSkillProjectContext(view,projectA,skillA,needs,links,resource);
  assert.ok(context);
  const href=new URL(staffingSkillNeedsHref('asteria-industries',skillA,context)!,'https://p6one.test');
  assert.equal(href.searchParams.get('projectId'),projectA);
  assert.equal(href.searchParams.get('staffingSkillProject'),projectA);
  const returned=staffingSkillProjectContext(href.searchParams.get('staffingSkillView')??'',href.searchParams.get('staffingSkillProject')??'',skillA,scoped.rows,links,href.searchParams.get('staffingSkillResource')??undefined);
  assert.deepEqual(returned,context);
  const back=new URL(staffingSkillCatalogueHref('asteria-industries',skillA,returned!)!,'https://p6one.test');
  assert.equal(back.searchParams.get('library_view'),view);
  assert.equal(back.searchParams.get('library_skill'),skillA);
  assert.equal(back.searchParams.get(view==='matrix'?'matrix_project':'skill_project'),projectA);
  assert.equal(back.searchParams.get('skill_resource'),view==='matrix'?null:resource);
 }
 assert.equal(staffingSkillProjectContext('matrix',projectB,skillA,needs,links),null);
 assert.equal(staffingSkillProjectContext('matrix',projectA,skillB,needs,links),null);
 assert.equal(staffingSkillProjectContext('matrix',projectA,skillA,[],links),null);
 assert.equal(staffingSkillProjectContext('catalog',projectA,skillA,needs,links),null);
});

test('a canonical skill opens the active staffing need register with an exact URL filter',()=>{
 const href=staffingSkillNeedsHref('asteria-industries',skillA);
 assert.ok(href);
 const url=new URL(href,'https://p6one.test');
 assert.equal(url.pathname,'/asteria-industries/rh/charge');
 assert.equal(url.searchParams.get('charge_view'),'needs');
 assert.equal(url.searchParams.get('staffingSkillId'),skillA);
 assert.equal(staffingSkillNeedsHref('asteria-industries','skill-name'),null);
});

test('a filtered staffing register returns to the exact skill in the same tenant catalogue',()=>{
 const href=staffingSkillCatalogueHref('asteria-industries',skillA);
 assert.ok(href);
 const url=new URL(href,'https://p6one.test');
 assert.equal(url.pathname,'/asteria-industries/rh/competences');
 assert.equal(url.searchParams.get('tab'),'library');
 assert.equal(url.searchParams.get('library_view'),'catalog');
 assert.equal(url.searchParams.get('library_skill'),skillA);
 assert.equal(staffingSkillCatalogueHref('asteria-industries','skill-name'),null);
 assert.equal(staffingSkillCatalogueHref('',skillA),null);
});

test('need filtering follows canonical links and never a skill label',()=>{
 const needs=[{id:needA,title:'Need A'},{id:needB,title:'Need B'}];
 const skills=[{id:skillA,name:'Architecture'},{id:skillB,name:'Quality'}];
 const links=[
  {staffing_need_id:needA,canonical_skill_id:skillA},
  {staffing_need_id:needB,canonical_skill_id:skillB},
  {staffing_need_id:needB,canonical_skill_id:null},
 ];
 const scoped=staffingNeedsSkillScope(needs,links,skills,skillA);
 assert.equal(scoped.skill?.id,skillA);
 assert.deepEqual(scoped.rows.map(row=>row.id),[needA]);
 assert.equal(scoped.unavailable,false);
 assert.deepEqual(staffingNeedsSkillScope(needs,links,skills,'').rows,needs);
});

test('forged or inaccessible skills expose no staffing need subset',()=>{
 const needs=[{id:needA}];
 const links=[{staffing_need_id:needA,canonical_skill_id:skillA}];
 assert.deepEqual(staffingNeedsSkillScope(needs,links,[],'not-an-id'),{skill:null,rows:[],unavailable:true});
 assert.deepEqual(staffingNeedsSkillScope(needs,links,[],skillA),{skill:null,rows:[],unavailable:true});
});

test('missing canonical requirement coverage is distinct from a verified empty need set',()=>{
 const needs=[{id:needA}];
 const skills=[{id:skillA}];
 const links=[{staffing_need_id:needA,canonical_skill_id:null}];
 assert.deepEqual(staffingNeedsSkillScope(needs,links,skills,skillA,false),{skill:skills[0],rows:[],unavailable:true});
 assert.deepEqual(staffingNeedsSkillScope(needs,links,skills,skillA,true),{skill:skills[0],rows:[],unavailable:false});
 assert.deepEqual(staffingNeedsSkillScope(needs,links,skills,'',false),{skill:null,rows:needs,unavailable:false});
});

test('the skill action and staffing filter retain tenant and source gates',()=>{
 const library=readFileSync(new URL('../../src/components/hr/ResourceSkillLibraryWorkspace.tsx',import.meta.url),'utf8');
 const needs=readFileSync(new URL('../../src/components/hr/ResourceStaffingNeeds.tsx',import.meta.url),'utf8');
 assert.match(library,/requirementsAvailable&&active\?\.id===organizationId&&allowedModules\.includes\('resources'\)/);
 assert.match(library,/staffingSkillNeedsHref\(active\.slug\|\|active\.id,selected\.id,staffingContext\?\?undefined\)/);
 assert.match(needs,/useWorkspaceQuery\(\{staffingNeedId:'',staffingSkillId:''\}\)/);
 assert.match(needs,/staffingNeedsSkillScope\(data\?\.needs\?\?\[\],data\?\.links\?\?\[\],data\?\.skills\?\?\[\],workspace\.staffingSkillId,data\?\.canonicalRequirementsAvailable===true\)/);
 assert.match(needs,/skillScope\.skill&&active\?\.id===organizationId&&allowedModules\.includes\('resources'\)/);
 assert.match(needs,/staffingProject===projectId/);
 assert.match(needs,/staffingSkillCatalogueHref\(orgId,skillScope\.skill\.id,skillReturnContext\?\?undefined\)/);
 assert.match(needs,/skillScope\.skill\?copy\.skillScopeIncomplete:copy\.skillScopeUnavailable/);
 assert.match(needs,/updateWorkspace\(\{staffingSkillId:'',staffingNeedId:''\}\)/);
});
