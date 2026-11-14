import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resource360SkillsCopy,resource360SkillsDefaults,resource360SkillsHref,resource360SkillsReturnHref} from '../../src/lib/hr/resource360SkillsNavigation.ts';

const employee='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const tenant='asteria-industries';
const base='http://localhost:3000';
const from='2026-11-01',to='2026-11-14';

test('Resource 360 opens the exact skills assessment and restores its section and period after F5',()=>{
 const url=new URL(resource360SkillsHref(tenant,employee,from,to,'skills')!,base);
 assert.equal(url.pathname,'/asteria-industries/rh/competences');
 assert.equal(url.searchParams.get('tab'),'library');
 assert.equal(url.searchParams.get('library_view'),'resource');
 assert.equal(url.searchParams.get('skill_resource'),employee);
 const params=new URLSearchParams(url.search);
 params.set('skill_project',other);
 params.set('returnTo','https://foreign.invalid');
 const back=new URL(resource360SkillsReturnHref(tenant,params,[{id:employee}])!,base);
 assert.equal(back.pathname,'/asteria-industries/rh/ressources');
 assert.deepEqual(Object.fromEntries(back.searchParams),{resource:employee,'resource.from':from,'resource.to':to,'resource.section':'skills'});
});

test('an absent, different or ambiguously selected resource cannot yield an origin return',()=>{
 const params=new URL(resource360SkillsHref(tenant,employee,from,to,'history')!,base).searchParams;
 assert.equal(resource360SkillsReturnHref(tenant,params,[]),null);
 assert.equal(resource360SkillsHref(tenant,employee,from,'2026-02-30','overview'),null);
 assert.equal(resource360SkillsHref(tenant,employee,from,to,'https://foreign.invalid'),null);
 for(const key of ['skill_resource',...Object.keys(resource360SkillsDefaults)]){
  const duplicate=new URLSearchParams(params);
  duplicate.append(key,params.get(key)!);
  assert.equal(resource360SkillsReturnHref(tenant,duplicate,[{id:employee}]),null);
 }
 params.set('skill_resource',other);
 assert.equal(resource360SkillsReturnHref(tenant,params,[{id:employee},{id:other}]),null);
});

test('the mounted skills assessment checks the visible resource and prompts before leaving a dirty batch',()=>{
 const resource=readFileSync('src/components/hr/Resource360.tsx','utf8');
 const library=readFileSync('src/components/hr/ResourceSkillLibraryWorkspace.tsx','utf8');
 const assessment=readFileSync('src/components/hr/ResourceSkillAssessmentWorkspace.tsx','utf8');
 assert.match(resource,/skillsHref=resourceOrigin\?resource360SkillsHref/);
 assert.match(resource,/allowedModules\.includes\('resources'\)&&resourceId===employeeId/);
 assert.match(library,/resourceOriginRequested&&cap\.canRead&&!tenantLoading&&!tenantError&&active\?\.id===organizationId&&allowedModules\.includes\('resources'\)/);
 assert.match(library,/resource360SkillsReturnHref\(active\.slug\|\|active\.id,search,people\)/);
 assert.match(assessment,/onNavigate=\{event=>\{if\(dirty\|\|busy\)\{event\.preventDefault\(\);void canDiscard\(\)/);
 assert.match(assessment,/skill_resource:id,skill_page:'0',skill_history:'',\.\.\.resource360SkillsDefaults/);
 assert.equal(resource360SkillsCopy(true).back,'Return to Resource 360');
 assert.equal(resource360SkillsCopy(false).back,'Revenir à Ressource 360');
});
