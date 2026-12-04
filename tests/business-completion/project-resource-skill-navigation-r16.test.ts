import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {staffingWorkspaceViews} from '../../src/lib/projects/staffingWorkspaceNavigation.ts';
import ts from 'typescript';
import {projectResourceSourceState} from '../../src/lib/projects/projectResourceSourceState.ts';
import {projectResourceProjectionReturnHref} from '../../src/lib/projects/projectDetailNavigation.ts';
import {projectSkillStaffingNeeds,staffingProjectResourceReturnHref} from '../../src/lib/hr/staffingSkillNavigation.ts';
import {staffingRecordId} from '../../src/lib/hr/staffingRecordNavigation.ts';
import {projectStaffingReadCopy,readProjectStaffingResponse} from '../../src/lib/projects/projectStaffingRead.ts';
import {nexaFounderScope,nexaStaffingProject} from '../../src/lib/hr/nexaFounderRecords.ts';
import * as capacity from '../../src/lib/projects/staffingCapacityTotals.ts';
import {test} from 'node:test';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {p6CopyDataText} from '../../src/lib/p6-ui/copyData.ts';
import {exportDeniedMessage,type P6ExportPolicy} from '../../src/lib/p6-ui/exportAuthorization.ts';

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
 const value:{project:{id:string;code:string};skills:typeof projected|null;assignments:[];workload:{workloadChart:object;canExportWorkload:boolean}|null;workloadWarning:string|null;skillsWarning?:string}={project:{id:projectId,code:'AST-042'},skills:projected,assignments:[],workload:null,workloadWarning:null};
 const compile=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const require=createRequire(import.meta.url);
 const component={} as typeof import('../../src/components/projects/ProjectResourceProjectionPage');
 let query={isSuccess:true,isFetching:false,isPending:false,error:null,data:value};
 const goodTenant={active:{id:'tenant-a',slug:'asteria'},allowedModules:['projects','resources'],loading:false,switching:false,error:false,isFounder:false,canOpenDemo:false};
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
  '@/lib/projects/projectResourceSourceState':{projectResourceSourceState},
  '@/components/golden/GoldenPage':{},
  '@tanstack/react-query':{useQuery:(options:{enabled:boolean})=>{enabled=options.enabled;return query;}},
  '@/components/layout/BusinessLocalNav':{BusinessWorkflowNav:()=>React.createElement('nav',null,'Business navigation')},
  '@/components/p6/P6Primitives':{
   P6PageHeader:({helpAction,...props}:Parameters<typeof block>[0]&{helpAction?:React.ReactNode})=>block({...props,children:helpAction}),
   P6HeaderHelp:block,
   P6PageShell:({composition,children}:React.PropsWithChildren<{composition:{header:React.ReactNode;selector:React.ReactNode}}>)=>
    React.createElement('main',null,composition.header,composition.selector,children),
   P6Drawer:block,P6EmptyState:block,P6Loading:block,P6Button:block,
  },
  '@/components/p6/P6ExportPolicy':{P6ExportPolicyProvider:block},
  '@/lib/projects/projectResourceExport':{requestProjectResourceExportAuthority:()=>Promise.resolve()},
  '@/components/p6/P6LocalSectionSelect':{P6WorkflowSelector:()=>React.createElement('span',null,'Resource view selector')},
  '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:()=>[Object.fromEntries(search),()=>{}]},
  '@/lib/projects/staffingCapacityTotals':capacity,
  '@/lib/hr/nexaFounderRecords':{nexaFounderScope,nexaStaffingProject},
  './ProjectStaffingCapacityTotals':{ProjectStaffingCapacityTotals:({showPeriodChart,projectWorkloadOnly,initialStart,initialEnd}:{
   showPeriodChart:boolean;projectWorkloadOnly:boolean;initialStart:string;initialEnd:string;
  })=>React.createElement('section',null,projectWorkloadOnly?`Project workload only ${initialStart||'unset'} ${initialEnd||'unset'}`
   :showPeriodChart?'Scoped totals with period chart':'Scoped totals')},
  './ProjectResourceWorkloadChart':{ProjectResourceWorkloadChart:({source,projection,canExport}:{
   source:ReturnType<typeof projectResourceSourceState>;projection?:object;canExport:boolean;
  })=>React.createElement('section',null,source.title,source.description,projection?'Canonical workload detail':null,canExport?'Authorized export':null)},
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
 query={...query,data:{...value,skills:null,skillsWarning:'RESOURCE_SKILLS_UNAVAILABLE'}};
 const partial=render();
 assert.match(partial,/Skills unavailable/);
 assert.doesNotMatch(partial,/Skill unavailable in this project|Canonical skill|View staffing needs/);
 assert.match(partial,/Retry protected read/);
 assert.equal(search.get('resource_skill'),skillId);
 query={...query,data:value};
 const action=projectSkillStaffingNeeds('asteria',projectId,skillId,[need],[link]);
 assert.ok(action);
 const destination=new URL(action.href,'https://local.test');
 assert.equal(destination.pathname,'/asteria/rh/charge');
 assert.equal(destination.searchParams.get('projectId'),projectId);
 assert.equal(destination.searchParams.get('staffingSkillId'),skillId);
 assert.equal(destination.searchParams.get('staffingNeedId'),need.id);
 assert.ok(destination.searchParams.has('staffingProjectResourceReturn'));
 assert.equal(action.requiredLevel,0);
 assert.match(html,/<a href="\/asteria\/rh\/charge\?charge_view=needs&amp;projectId=/);
 assert.equal(projectSkillStaffingNeeds('asteria',projectId,skillId,[{...need,project_id:other}],[link]),null);
 assert.equal(projectSkillStaffingNeeds('asteria',projectId,skillId,[{...need,staffing_status:'closed'}],[link]),null);
 assert.equal(projectSkillStaffingNeeds('asteria',projectId,skillId,[need],[{...link,required_level:null}])?.requiredLevel,null);
 tenant={...goodTenant,allowedModules:['projects']};
 assert.match(render(),/Project workload only unset unset/);
 assert.equal(enabled,false);
 assert.doesNotMatch(render(),/Retry protected read|Canonical skill|View staffing needs|Resource view selector/);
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

 language='EN';
 search.set('resource_projection','capacity');
 search.set('capacity_from','2026-11-01');
 search.set('capacity_to','2026-11-05');
 query={...query,data:{...value,workload:{workloadChart:{},canExportWorkload:true}}};
 const ready=render();
 assert.match(ready,/Business navigation/);
 assert.match(ready,/Reading project resources/);
 assert.match(ready,/Scoped totals<\/section><section>Canonical workload detailAuthorized export/);
 assert.doesNotMatch(ready,/Scoped totals with period chart/);

 query={...query,data:{...value,workloadWarning:'RESOURCE_CAPACITY_ABSENCES_UNAVAILABLE'}};
 const partialCapacity=render();
 assert.match(partialCapacity,/Scoped totals with period chart/);
 assert.match(partialCapacity,/Detailed chart unavailable/);
 assert.doesNotMatch(partialCapacity,/Canonical workload detail|Authorized export/);

 tenant={...goodTenant,allowedModules:['projects']};
 const restricted=render();
 assert.match(restricted,/Project workload only 2026-11-01 2026-11-05/);
 assert.equal(enabled,false);
 assert.doesNotMatch(restricted,/AST-042|Scoped totals|Canonical workload detail|Authorized export/);
 search.set('resource_summary','staffing');
 const scoped=render();
 assert.match(scoped,/Project workload only 2026-11-01 2026-11-05/);
 assert.doesNotMatch(scoped,/Canonical workload detail|Authorized export/);
 search.append('capacity_from','2026-11-02');
 assert.match(render(),/Project workload only unset unset/);
 assert.equal(enabled,false);
});

test('the scoped staffing component uses the exact aggregate endpoint and rejects the full resource projection',async()=>{
 const org='asteria',projectId='55555555-5555-4555-8555-555555555555';
 const periodStart='2026-11-01',periodEnd='2026-11-05';
 const scoped={scope:'project_staffing',periodStart,periodEnd,status:'complete',assignedHours:8,undercoverageHours:4};
 const full={periodStart,periodEnd,status:'complete',contractualHours:30,absenceHours:6,netHours:24,
  assignedHours:8,availableHours:16,undercoverageHours:4};
 type Query={queryKey:readonly unknown[];enabled:boolean;queryFn:(input:{signal:AbortSignal})=>Promise<unknown>};
 type Visual=React.PropsWithChildren<{copyData:string;authorizeExpand:(signal:AbortSignal)=>Promise<void>;betweenActions:React.ReactNode}>;
 type Row={measure:string;hours:number;from:string;to:string};
 const queries:Query[]=[];
 const policies:P6ExportPolicy[]=[];
 const actions:Visual[]=[];
 const exports:{data:Row[];columns:{key:string;value:(row:Row)=>unknown}[]}[]=[];
 let returned:unknown=scoped;
 let queryData:unknown;
 let status=200;
 const calls:string[]=[];
 const mountFetch=async(input:string,options:RequestInit)=>{
  calls.push(input);
  assert.equal(options.cache,'no-store');
  assert.equal(options.credentials,'same-origin');
  return Response.json(returned,{status});
 };
 const empty=()=>null;
 const body=({children}:React.PropsWithChildren)=>React.createElement(React.Fragment,null,children);
 const components:Record<string,unknown>={
  '@tanstack/react-query':{useQuery:(form:Query)=>{queries.push(form);return {data:queryData};}},
  'recharts':{},
  '@/components/hr/ResourceKpiCard':{ResourceKpiCard:empty},
  '@/components/golden/GoldenPage':{GoldenFilterPanel:body},
  '@/components/p6/P6ChartCard':{P6ChartCard:empty},
  '@/components/p6/P6DateInput':{P6DateInput:empty},
  '@/components/p6/P6ExportPolicy':{P6ExportPolicyProvider:({value,children}:React.PropsWithChildren<{value:P6ExportPolicy}>)=>{
   policies.push(value);return body({children});
  }},
  '@/components/p6/P6FullscreenSurface':{P6FullscreenSurface:body},
  '@/components/p6/P6ViewSwitcher':{P6ViewSwitcher:empty},
  '@/components/p6/P6DataTable':{P6DataTable:({rows,columns,canCopy,canExport}:{
   rows:Row[];columns:(typeof exports)[number]['columns'];canCopy:boolean;canExport:boolean;
  })=>{
   assert.equal(canCopy,false);
   assert.equal(canExport,false);
   return React.createElement('table',null,React.createElement('tbody',null,rows.map(row=>
    React.createElement('tr',{key:row.measure},columns.map(column=>React.createElement('td',{key:column.key},String(column.value(row))))))));
  }},
  './ProjectVisualActions':{default:(props:Visual)=>{actions.push(props);return props.betweenActions;}},
  '@/components/ui/DataExportMenu':{default:(props:(typeof exports)[number])=>{exports.push(props);return null;}},
  '@/components/p6/P6Primitives':{P6Button:empty,P6CoverageNotice:empty,P6KpiGrid:body,P6SectionCard:body},
  '@/lib/p6-ui/formatters':{formatP6Date:empty,formatP6Number:empty},
  '@/lib/p6-ui/copyData':{p6CopyDataText},
  '@/lib/p6-ui/exportAuthorization':{exportDeniedMessage},
  '@/lib/projects/staffingCapacityTotals':capacity,
  '@/lib/projects/staffingWorkspaceNavigation':{staffingWorkspaceViews},
 };
 const transpiled=ts.transpileModule(readFileSync('src/components/projects/ProjectStaffingCapacityTotals.tsx','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
 }).outputText;
 const exported={} as typeof import('../../src/components/projects/ProjectStaffingCapacityTotals');
 const fallback=createRequire(import.meta.url);
 new Function('require','exports','fetch',transpiled)((id:string)=>components[id]??fallback(id),exported,mountFetch);
 const component=exported.ProjectStaffingCapacityTotals;
 const props={organizationId:org,projectId,english:true,initialStart:periodStart,initialEnd:periodEnd};
 const noPeriod=renderToStaticMarkup(React.createElement(component,{...props,projectWorkloadOnly:true,initialStart:'',initialEnd:''}));
 renderToStaticMarkup(React.createElement(component,{...props,projectWorkloadOnly:true}));
 renderToStaticMarkup(React.createElement(component,props));
 assert.equal(queries[0].enabled,false);
 assert.match(noPeriod,/Enter a valid period of at most 93 days/);
 assert.notDeepEqual(queries[1].queryKey,queries[2].queryKey);
 const request={signal:new AbortController().signal};
 const endpoint=`/api/organizations/${org}/projects/${projectId}/staffing?view=capacity-totals&from=${periodStart}&to=${periodEnd}`;
 queryData=await queries[1].queryFn(request);
 assert.deepEqual(queryData,{kind:'scoped',totals:scoped});
 assert.deepEqual(calls,[endpoint]);
 renderToStaticMarkup(React.createElement(component,{...props,projectWorkloadOnly:true}));
 assert.equal(policies.length,1);
 const policy=policies[0];
 assert.ok(policy.allowed&&policy.copy?.allowed);
 assert.equal(actions[0].copyData,`Measure\tHours\tFrom\tTo\nAssigned workload\t8\t${periodStart}\t${periodEnd}\nUnfilled demand\t4\t${periodStart}\t${periodEnd}`);
 const menu=exports[0];
 assert.deepEqual(menu.columns.map(column=>column.key),['measure','hours','from','to']);
 assert.deepEqual(menu.data.map(row=>menu.columns.map(column=>column.value(row))),
  [['Assigned workload',8,periodStart,periodEnd],['Unfilled demand',4,periodStart,periodEnd]]);
 const authorizeAll=[policy.authorize,policy.copy.authorize,()=>actions[0].authorizeExpand(request.signal)];
 await Promise.all(authorizeAll.map(authorize=>authorize()));
 assert.deepEqual(calls,[endpoint,endpoint,endpoint,endpoint]);
 for(const stale of [full,{...scoped,assignedHours:9},{...scoped,periodEnd:'2026-11-06'},{...scoped,employeeId:'hidden'}]){
  returned=stale;
  for(const authorize of authorizeAll)await assert.rejects(authorize(),{message:exportDeniedMessage});
 }
 const table=()=>renderToStaticMarkup(React.createElement(component,{...props,projectWorkloadOnly:true,
  scopedDisplay:{view:'table',onChange:()=>{}}}));
 const tableHtml=table();
 assert.match(tableHtml,/<td>Assigned workload<\/td><td>8<\/td>/);
 assert.match(tableHtml,/<td>Unfilled demand<\/td><td>4<\/td>/);
 assert.doesNotMatch(tableHtml,/absence|contractual capacity|remaining availability/i);
 assert.deepEqual(queries.at(-1)?.queryKey,queries[1].queryKey);
 assert.equal(policies.length,2);
 returned=full;
 await assert.rejects(queries[1].queryFn(request),/unavailable/);
 queryData=await queries[2].queryFn(request);
 assert.deepEqual(queryData,{kind:'full',totals:full});
 assert.doesNotMatch(table(),/<table|Absence deduction|Contractual capacity/);
 renderToStaticMarkup(React.createElement(component,props));
 assert.equal(policies.length,2);
 status=403;
 for(const authorize of authorizeAll)await assert.rejects(authorize(),{message:exportDeniedMessage});
 await assert.rejects(queries[1].queryFn(request),/denied/);
});

test('Project skill return keeps the canonical project and skill and validates the current visible requirement',()=>{
 const project='55555555-5555-4555-8555-555555555555',other='77777777-7777-4777-8777-777777777777';
 const skill='11111111-1111-4111-8111-111111111111',needId='99999999-9999-4999-8999-999999999999';
 const need={id:needId,project_id:project,title:'Controls engineering',staffing_status:'open'};
 const link={staffing_need_id:needId,canonical_skill_id:skill,required_level:2};
 const action=projectSkillStaffingNeeds('orion',project,skill,[need],[link],new URLSearchParams({
  returnView:'planning',ganttScale:'month',matrix_dimension:'required',target:'https://untrusted.test',
 }));
 assert.ok(action);
 const query=new URL(action.href,'https://local.test').searchParams;
 assert.equal(query.get('staffingNeedId'),needId);
 const resolved=staffingProjectResourceReturnHref('orion',project,skill,query,[need],[link]);
 assert.ok(resolved);
 const url=new URL(resolved,'https://local.test');
 assert.equal(url.pathname,`/orion/projects/${project}/ressources`);
 assert.deepEqual(Object.fromEntries(url.searchParams),{
  ganttScale:'month',returnView:'planning',matrix_dimension:'required',resource_projection:'skills',resource_skill:skill,
 });
 assert.equal(staffingProjectResourceReturnHref('orion',other,skill,query,[need],[link]),null);
 assert.equal(staffingProjectResourceReturnHref('orion',project,skill,query,[{...need,staffing_status:'closed'}],[link]),null);
 assert.equal(staffingProjectResourceReturnHref('orion',project,skill,query,[need],[]),null);
 query.append('staffingProjectResourceReturn',query.get('staffingProjectResourceReturn')!);
 assert.equal(staffingProjectResourceReturnHref('orion',project,skill,query,[need],[link]),null);
 const second={...need,id:other};
 const multiple=projectSkillStaffingNeeds('orion',project,skill,[need,second],[link,{...link,staffing_need_id:other}]);
 assert.ok(multiple);
 assert.equal(new URL(multiple.href,'https://local.test').searchParams.has('staffingNeedId'),false);
});
