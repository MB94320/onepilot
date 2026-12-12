import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {staffingNeedsSkillScope,staffingSkillCatalogueHref,staffingSkillNeedsHref,staffingSkillProjectContext,staffingNeedSkillCatalogueHref,staffingNeedSkillReturnHref} from '../../src/lib/hr/staffingSkillNavigation.ts';
import {staffingNeedCopy} from '../../src/lib/hr/staffingNeedCopy.ts';

const skillA='11111111-1111-4111-8111-111111111111';
const skillB='22222222-2222-4222-8222-222222222222';
const needA='33333333-3333-4333-8333-333333333333';
const needB='44444444-4444-4444-8444-444444444444';
const projectA='55555555-5555-4555-8555-555555555555';
const projectB='66666666-6666-4666-8666-666666666666';
const resource='77777777-7777-4777-8777-777777777777';

test('a required skill opens its canonical criteria and returns to the exact need with Staffing filters',()=>{
 const need={id:needA,project_id:projectA};
 const scope=new URLSearchParams(`charge_view=needs&charge_period=custom&charge_from=2026-11-01&charge_to=2026-11-30&charge_search=atlas&projectId=${projectA}&staffingNeedId=${needA}&staffingAssignmentId=ignored&returnUrl=https%3A%2F%2Fexternal.test`);
 const href=staffingNeedSkillCatalogueHref('asteria-industries',skillA,need,scope);
 assert.ok(href);
 const skill=new URL(href,'https://p6one.test');
 assert.equal(skill.pathname,'/asteria-industries/rh/competences');
 assert.equal(skill.searchParams.get('library_skill'),skillA);
 assert.equal(skill.searchParams.get('library_view'),'catalog');
 const context=skill.searchParams.get('skillNeedReturn')??'';
 const project=skill.searchParams.get('skillNeedProject')??'';
 const relation={staffing_need_id:needA,canonical_skill_id:skillA};
 const back=new URL(staffingNeedSkillReturnHref('asteria-industries',skillA,project,context,[need],[relation])!,'https://p6one.test');
 assert.equal(back.pathname,'/asteria-industries/rh/charge');
 for(const key of ['charge_view','staffingNeedId','projectId','charge_period','charge_from','charge_to','charge_search'])assert.equal(back.searchParams.get(key),scope.get(key));
 assert.equal(back.searchParams.has('returnUrl'),false);
 assert.equal(back.searchParams.has('staffingAssignmentId'),false);
 assert.equal(staffingNeedSkillReturnHref('asteria-industries',skillB,project,context,[need],[relation]),null);
 assert.equal(staffingNeedSkillReturnHref('asteria-industries',skillA,projectB,context,[need],[relation]),null);
 assert.equal(staffingNeedSkillReturnHref('asteria-industries',skillA,project,context,[],[relation]),null);
 assert.equal(staffingNeedSkillReturnHref('asteria-industries',skillA,project,context,[need],[{...relation,canonical_skill_id:null}]),null);
 assert.equal(staffingNeedSkillReturnHref('asteria-industries',skillA,project,`${context}&staffingNeedId=${needB}`,[need],[relation]),null);
});

test('a second requirement preserves the verified original skill and matrix or assessment context',()=>{
 const need={id:needA,project_id:projectA};
 const originalRel={staffing_need_id:needA,canonical_skill_id:skillA};
 const inspectedRel={staffing_need_id:needA,canonical_skill_id:skillB};
 for(const view of ['matrix','resource'] as const){
  const context={view,projectId:projectA,...(view==='resource'?{resourceId:resource}:{})};
  const filters=view==='matrix'?new URLSearchParams({matrix_project:projectA,matrix_page:'2',matrix_dimension:'gap'})
   :new URLSearchParams({skill_project:projectA,skill_resource:resource,skill_search:'Architecture'});
  const origin=new URL(staffingSkillNeedsHref('orion',skillA,context,{view,search:filters})!,'https://p6one.test');
  const inspect=new URL(staffingNeedSkillCatalogueHref('orion',skillB,need,origin.searchParams)!,'https://p6one.test');
  const back=inspect.searchParams.get('skillNeedReturn')!;
  const reopened=new URL(staffingNeedSkillReturnHref('orion',skillB,projectA,back,[need],[originalRel,inspectedRel])!,'https://p6one.test');
  assert.equal(reopened.searchParams.get('staffingNeedId'),needA);
  assert.equal(reopened.searchParams.get('staffingSkillId'),skillA);
  assert.equal(reopened.searchParams.get('staffingSkillView'),view);
  assert.equal(reopened.searchParams.get('staffingSkillProject'),projectA);
  const restored=new URL(staffingSkillCatalogueHref('orion',skillA,context,reopened.searchParams.getAll('staffingSkillReturn'))!,'https://p6one.test');
  assert.deepEqual(Object.fromEntries(restored.searchParams),{tab:'library',library_view:view,library_skill:skillA,...Object.fromEntries(filters)});
  const stale=new URL(staffingNeedSkillReturnHref('orion',skillB,projectA,back,[need],[inspectedRel])!,'https://p6one.test');
  assert.equal(stale.searchParams.has('staffingSkillId'),false);
  assert.equal(stale.searchParams.has('staffingSkillReturn'),false);
  const forged=new URLSearchParams(back);
  forged.set('staffingSkillProject',projectB);
  const sanitized=new URL(staffingNeedSkillReturnHref('orion',skillB,projectA,forged.toString(),[need],[originalRel,inspectedRel])!,'https://p6one.test');
  assert.equal(sanitized.searchParams.has('staffingSkillProject'),false);
  assert.equal(sanitized.searchParams.has('staffingSkillReturn'),false);
  assert.equal(staffingNeedSkillReturnHref('orion',skillB,projectA,back,[need],[originalRel]),null);
 }
});

test('need and skill consumers expose the return only through visible canonical data and read access',()=>{
 const needs=readFileSync(new URL('../../src/components/hr/ResourceStaffingNeeds.tsx',import.meta.url),'utf8');
 const library=readFileSync(new URL('../../src/components/hr/ResourceSkillLibraryWorkspace.tsx',import.meta.url),'utf8');
 assert.match(needs,/activeNeed&&cap\.canRead&&data\?\.canonicalRequirementsAvailable&&active\?\.id===organizationId/);
 assert.match(needs,/link\.staffing_need_id===activeNeed\.id&&link\.canonical_skill_id===skillId/);
 assert.match(needs,/actions=\{readOnly&&skillSourceHref\?/);
 assert.match(library,/selected&&cap\.canRead&&requirementsAvailable&&active\?\.id===organizationId/);
 assert.match(library,/href=\{needReturnHref\} prefetch=\{false\}>\{copy\.drawer\.returnToNeed\}/);
 assert.match(library,/!tenantLoading&&!tenantError&&needProjectValues\.length===1&&needReturnValues\.length===1/);
});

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
 assert.match(library,/staffingSkillNeedsHref\(active\.slug\|\|active\.id,selected\.id,staffingContext\?\?undefined,\{view:view==='versatility'\?'matrix':view,search:new URLSearchParams\(search.toString\(\)\)\}\)/);
 assert.match(needs,/useWorkspaceQuery\(\{staffingNeedId:'',staffingSkillId:'',\.\.\.staffingSkillSourceDefaults\}\)/);
 assert.match(needs,/staffingNeedsSkillScope\(projectReturnRequested\?visibleNeeds\.filter\(resourceSkillNeedIsOpen\):visibleNeeds,data\?\.links\?\?\[\],data\?\.skills\?\?\[\],requestedSkill,data\?\.canonicalRequirementsAvailable===true\)/);
 assert.match(needs,/skillScope\.skill&&!skillScope\.unavailable&&active\?\.id===organizationId&&allowedModules\.includes\('resources'\)/);
 assert.match(needs,/staffingProject===projectId/);
 assert.match(needs,/staffingSkillCatalogueHref\(orgId,skillScope\.skill\.id,skillReturnContext\?\?undefined,returnValues\)/);
 assert.match(needs,/skillScope\.skill\?copy\.skillScopeIncomplete:copy\.skillScopeUnavailable/);
 assert.match(needs,/updateWorkspace\(\{staffingSkillId:'',staffingNeedId:'',\.\.\.staffingSkillSourceDefaults\}\)/);
 assert.match(needs,/skillReturnReady=query.isSuccess&&!query.isFetching&&!query.isPlaceholderData&&cap.canRead/);
 assert.match(needs,/\(!projectContextRequested\|\|skillReturnContext\)/);
 assert.equal(staffingNeedCopy('EN').skillReturnUnavailable,'Return to skill unavailable');
 assert.equal(staffingNeedCopy('FR').skillReturnUnavailable,'Retour à la compétence indisponible');
});

test('Staffing returns to the source skill and allowlisted display filters in all three skills views',()=>{
 const scenarios=[
  {view:'catalog',filters:{library_status:'all','table.rh-skill-catalog.search':'Ingénierie','table.rh-skill-catalog.sort':'code'}},
  {view:'matrix',filters:{matrix_project:projectA,matrix_dimension:'gap',matrix_page:'2',matrix_columns:'8'}},
  {view:'resource',filters:{skill_project:projectA,skill_resource:resource,skill_search:'Architecture',skill_sort:'gap',skill_page:'1'}},
 ] as const;
 for(const {view,filters} of scenarios){
  const context=view==='catalog'?undefined:{view,projectId:projectA,...(view==='resource'?{resourceId:resource}:{})};
  const search=new URLSearchParams({...filters,module:'Informatique',library_skill:skillB,skill_history:'private-cursor',returnUrl:'https://outside.invalid',staffingSkillReturn:'foreign'});
  const target=new URL(staffingSkillNeedsHref('nexa',skillA,context,{view,search})!,'https://p6one.test');
  assert.equal(target.searchParams.get('staffingSkillId'),skillA);
  const params=new URLSearchParams(target.search);
  const result=staffingSkillCatalogueHref('nexa',skillA,context,params.getAll('staffingSkillReturn'));
  assert.ok(result);
  const back=new URL(result,'https://p6one.test');
  assert.equal(back.pathname,'/nexa/rh/competences');
  assert.deepEqual(Object.fromEntries(back.searchParams),{tab:'library',library_view:view,library_skill:skillA,...filters,module:'Informatique'});
 }
});

test('return rejects ambiguous or changed source project and never trusts a supplied destination',()=>{
 const matrix={view:'matrix',projectId:projectA} as const;
 assert.equal(staffingSkillCatalogueHref('nexa',skillA,matrix,['library_view=matrix','library_view=catalog']),null);
 assert.equal(staffingSkillCatalogueHref('nexa',skillA,matrix,['library_view=catalog']),null);
 assert.equal(staffingSkillCatalogueHref('nexa',skillA,undefined,[`library_view=matrix&matrix_project=${projectA}`]),null);
 assert.equal(staffingSkillCatalogueHref('nexa',skillA,matrix,[`library_view=matrix&matrix_project=${projectA}&matrix_project=${projectB}`]),null);
 assert.equal(staffingSkillCatalogueHref('nexa',skillA,matrix,[`library_view=matrix&matrix_project=${projectB}`]),null);
 assert.equal(staffingSkillCatalogueHref('nexa',skillA,matrix,['library_view=matrix&matrix_page=1&matrix_page=2']),null);
 assert.equal(staffingSkillNeedsHref('nexa',skillA,undefined,{view:'catalog',search:new URLSearchParams({library_search:'a'.repeat(513)})}),null);
 assert.equal(staffingSkillCatalogueHref('nexa',skillA,{view:'resource',projectId:projectA,resourceId:resource},[`library_view=resource&skill_resource=${projectB}`]),null);
 assert.equal(staffingSkillCatalogueHref('nexa',skillA,undefined,['https://outside.invalid']),null);
 assert.equal(staffingSkillCatalogueHref('nexa',skillA,undefined,['library_view=constructor']),null);
});
