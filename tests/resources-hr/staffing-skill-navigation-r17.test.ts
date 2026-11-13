import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {staffingNeedsSkillScope,staffingSkillNeedsHref} from '../../src/lib/hr/staffingSkillNavigation.ts';

const skillA='11111111-1111-4111-8111-111111111111';
const skillB='22222222-2222-4222-8222-222222222222';
const needA='33333333-3333-4333-8333-333333333333';
const needB='44444444-4444-4444-8444-444444444444';

test('a canonical skill opens the active staffing need register with an exact URL filter',()=>{
 const href=staffingSkillNeedsHref('asteria-industries',skillA);
 assert.ok(href);
 const url=new URL(href,'https://p6one.test');
 assert.equal(url.pathname,'/asteria-industries/rh/charge');
 assert.equal(url.searchParams.get('charge_view'),'needs');
 assert.equal(url.searchParams.get('staffingSkillId'),skillA);
 assert.equal(staffingSkillNeedsHref('asteria-industries','skill-name'),null);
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

test('the skill action and staffing filter retain tenant and source gates',()=>{
 const library=readFileSync(new URL('../../src/components/hr/ResourceSkillLibraryWorkspace.tsx',import.meta.url),'utf8');
 const needs=readFileSync(new URL('../../src/components/hr/ResourceStaffingNeeds.tsx',import.meta.url),'utf8');
 assert.match(library,/requirementsAvailable&&active\?\.id===organizationId&&allowedModules\.includes\('resources'\)/);
 assert.match(library,/staffingSkillNeedsHref\(active\.slug\|\|active\.id,selected\.id\)/);
 assert.match(needs,/useWorkspaceQuery\(\{staffingNeedId:'',staffingSkillId:''\}\)/);
 assert.match(needs,/staffingNeedsSkillScope\(data\?\.needs\?\?\[\],data\?\.links\?\?\[\],data\?\.skills\?\?\[\],workspace\.staffingSkillId\)/);
 assert.match(needs,/updateWorkspace\(\{staffingSkillId:'',staffingNeedId:''\}\)/);
});
