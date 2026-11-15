import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {projectResourceProjectionReturnHref} from '../../src/lib/projects/projectDetailNavigation.ts';
import {projectSkillStaffingNeeds} from '../../src/lib/hr/staffingSkillNavigation.ts';
import {staffingRecordId} from '../../src/lib/hr/staffingRecordNavigation.ts';
import {projectStaffingReadCopy,readProjectStaffingResponse} from '../../src/lib/projects/projectStaffingRead.ts';
import {test} from 'node:test';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const source=readFileSync('src/components/projects/ProjectResourceProjectionPage.tsx','utf8');
const defaults={resource_projection:'capacity',resource_skill:''};

test('a selected Project skill survives F5 in the skills projection',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const query=mergeWorkspaceQuery(new URLSearchParams('source=project'),defaults,{resource_projection:'skills',resource_skill:id});
 assert.deepEqual(readWorkspaceQuery(new URLSearchParams(query),defaults),{resource_projection:'skills',resource_skill:id});
 assert.match(query,/source=project/);
});

test('closing the drawer or returning to capacity clears only the skill selection',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const opened=new URLSearchParams(`resource_projection=skills&resource_skill=${id}&source=project`);
 const closed=mergeWorkspaceQuery(opened,defaults,{resource_skill:''});
 assert.doesNotMatch(closed,/resource_skill=/);
 assert.match(closed,/resource_projection=skills/);
 const capacity=mergeWorkspaceQuery(opened,defaults,{resource_projection:'capacity',resource_skill:''});
 assert.doesNotMatch(capacity,/resource_skill=/);
 assert.match(capacity,/resource_projection=capacity/);
 assert.match(capacity,/source=project/);
});

test('the drawer resolves only a skill returned by the guarded Project source',()=>{
 assert.match(source,/useWorkspaceQuery\(\{resource_projection:'capacity',resource_skill:''\}\)/);
 assert.match(source,/selected=search\.getAll\('resource_skill'\)/);
 assert.match(source,/matchingSkills=view==='skills'&&skillId\?skills\?\.catalog\.filter\(row=>row\.id===skillId\)/);
 assert.match(source,/skill=matchingSkills\.length===1\?matchingSkills\[0\]:null/);
 assert.match(source,/onSkill=\{resource_skill=>setContext\(\{resource_projection:'skills',resource_skill\}\)\}/);
 assert.match(source,/resource_projection==='capacity'\?\{resource_skill:''\}:\{\}/);
 assert.match(source,/onClose=\{\(\)=>setContext\(\{resource_skill:''\}\)\}/);
 assert.doesNotMatch(source,/useState<string\|null>|service_role|supabase\.auth\.admin/);
});

test('the Project comparison opens only the active skill and verified staffing needs for that project',()=>{
 const projectId='55555555-5555-4555-8555-555555555555',other='66666666-6666-4666-8666-666666666666';
 const skillId='11111111-1111-4111-8111-111111111111',needId='33333333-3333-4333-8333-333333333333';
 const need={id:needId,project_id:projectId,title:'Release engineers',staffing_status:'open'};
 const link={staffing_need_id:needId,canonical_skill_id:skillId,required_level:0};
 const projected={catalog:[{id:skillId,name:'Controls engineering'}],assessments:[],people:[],needs:[need],links:[link]};
 const value={project:{id:projectId,code:'AST-042'},skills:projected,workload:null,workloadWarning:null};
 const compile=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const require=createRequire(import.meta.url);
 const component={} as typeof import('../../src/components/projects/ProjectResourceProjectionPage');
 let query={isSuccess:true,isFetching:false,isPending:false,error:null,data:value};
 const goodTenant={active:{id:'tenant-a',slug:'asteria'},allowedModules:['projects','resources'],loading:false,switching:false,error:false};
 let tenant=goodTenant,language='EN',enabled=false;
 const search=new URLSearchParams({resource_projection:'skills',resource_skill:skillId,matrix_project:other});
 search.append('matrix_project',other);
 const block=({title,description,action,actions,children}:React.PropsWithChildren<{title?:string;description?:string;action?:React.ReactNode;actions?:React.ReactNode}>)=>
  React.createElement('section',null,title,description,actions,children,action);
 const stubs:Record<string,unknown>={
  'next/link':{default:({children,href}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
  'next/navigation':{useSearchParams:()=>search},
  '@/components/p6/P6TenantContext':{useP6Tenant:()=>tenant},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  '@/lib/projects/projectDetailNavigation':{projectResourceProjectionReturnHref},
  '@/components/golden/GoldenPage':{},
  '@tanstack/react-query':{useQuery:(options:{enabled:boolean})=>{enabled=options.enabled;return query;}},
  '@/components/ui/PageHeader':{default:block},
  '@/components/p6/P6Primitives':{P6Drawer:block,P6EmptyState:block,P6Loading:block,P6Button:block},
  '@/components/p6/P6LocalSectionSelect':{P6WorkflowSelector:()=>null},
  '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:()=>[Object.fromEntries(search),()=>{}]},
  './ProjectResourceWorkloadChart':{ProjectResourceWorkloadChart:()=>null},
  '@/components/hr/ResourceSkillMatrix':{ResourceSkillMatrix:({fixedProject}:{fixedProject:{id:string;label:string}})=>
   React.createElement('article',{'data-fixed-project':fixedProject.id},fixedProject.label)},
  '@/components/hr/ResourceCapabilities':{ResourceCapabilitiesProvider:block},
  '@/lib/projects/projectStaffingRead':{projectStaffingReadCopy,readProjectStaffingResponse},
  '@/lib/hr/staffingSkillNavigation':{projectSkillStaffingNeeds},
  '@/lib/hr/staffingRecordNavigation':{staffingRecordId},
 };
 new Function('require','exports',compile)((id:string)=>stubs[id]??require(id),component);
 const render=()=>renderToStaticMarkup(React.createElement(component.ProjectResourceProjectionPage,{organizationId:'asteria',projectId}));
 const html=render();
 assert.equal(enabled,true);
 assert.match(html,new RegExp('data-fixed-project="'+projectId+'"'));
 assert.match(html,/Required level for open needs · <strong>N0<\/strong>/);
 assert.match(html,/View staffing needs for this skill/);
 const action=projectSkillStaffingNeeds('asteria',projectId,skillId,[need],[link]);
 assert.ok(action);
 const destination=new URL(action.href,'https://local.test');
 assert.equal(destination.pathname,'/asteria/rh/charge');
 assert.deepEqual(Object.fromEntries(destination.searchParams),{charge_view:'needs',projectId,staffingSkillId:skillId});
 assert.equal(action.requiredLevel,0);
 assert.match(html,/<a href="\/asteria\/rh\/charge\?charge_view=needs&amp;projectId=/);
 assert.equal(projectSkillStaffingNeeds('asteria',projectId,skillId,[{...need,project_id:other}],[link]),null);
 assert.equal(projectSkillStaffingNeeds('asteria',projectId,skillId,[{...need,staffing_status:'closed'}],[link]),null);
 assert.equal(projectSkillStaffingNeeds('asteria',projectId,skillId,[need],[{...link,required_level:null}])?.requiredLevel,null);
 tenant={...goodTenant,allowedModules:['projects']};
 assert.match(render(),/Skills unavailable/);
 assert.doesNotMatch(render(),/Canonical skill|View staffing needs/);
 tenant={...goodTenant,active:{id:'other-tenant',slug:'nexa'}};
 assert.doesNotMatch(render(),/Controls engineering|View staffing needs/);
 assert.equal(enabled,false);
 tenant=goodTenant;
 query={...query,isFetching:true};
 assert.doesNotMatch(render(),/View staffing needs/);
 query={...query,isFetching:false};
 search.append('resource_skill',skillId);
 const ambiguous=render();
 assert.match(ambiguous,/Skill unavailable in this project/);
 assert.doesNotMatch(ambiguous,/Canonical skill|View staffing needs/);
 search.delete('resource_skill');
 query={...query,data:{...value,skills:{...projected,needs:[]}}};
 assert.match(render(),/No open staffing need for this project/);
 language='FR';
 assert.match(render(),/Aucun besoin Staffing ouvert sur ce projet/);
 assert.match(source,/readProjectStaffingResponse\(\s*await fetch\([^\n]+\),\s*projectId/);
});
