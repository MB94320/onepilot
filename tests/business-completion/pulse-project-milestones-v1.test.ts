import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as milestone from '../../src/lib/business/assistantProjectMilestones.ts';
import * as project from '../../src/lib/business/assistantProjectFacts.ts';
import * as documentAuthority from '../../src/lib/business/documentExportAuthority.ts';
import * as context from '../../src/lib/business/assistantPreparationContext.ts';
import * as topics from '../../src/lib/business/assistantTopics.ts';
import * as documentReferences from '../../src/lib/business/documentReferences.ts';
import * as documentSearch from '../../src/lib/business/assistantDocumentSearch.ts';
import * as versionNavigation from '../../src/lib/business/documentVersionPulseNavigation.ts';
import * as formats from '../../src/lib/p6-ui/formatters.ts';
import {readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const id=(suffix:number)=>'00000000-0000-4000-8000-'+String(suffix).padStart(12,'0');
const org='demo-planning',tenant=id(1),projectId=id(2),foreign=id(3);
const milestoneId=id(4);
const planned={id:milestoneId,organization_id:tenant,project_id:projectId,archived_at:null,code:'J-004',name:'Detailed plan',
 planned_date:'2026-11-13',forecast_date:'2026-11-15',actual_date:null,critical:true,evidence_url:'private-file',description:'private-note'};
const done={...planned,id:id(5),code:'J-005',name:'Delivery signoff',forecast_date:null,actual_date:'2026-11-12',critical:false};
const compile=(path:string)=>ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{
 module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,
}}).outputText;
const route=compile('src/app/api/organizations/[orgId]/documents/assistant-milestones/route.ts');
const component=compile('src/components/platform/P6AssistantPreparation.tsx');
const fallback=createRequire(import.meta.url);
const sourceUrl=`/api/organizations/${org}/documents/assistant-milestones?project=${projectId}`;

test('Pulse proves the project identity and preserves real dates, zero and incomplete coverage',()=>{
 assert.equal(milestone.pulseMilestoneProjectId({projectId,code:'PRJ-7'},'PRJ-7'),projectId);
 assert.equal(milestone.pulseMilestoneProjectId({projectId,code:'PRJ-7'},projectId),projectId);
 assert.equal(milestone.pulseMilestoneProjectId({projectId,code:'OTHER'},'PRJ-7'),null);
 assert.equal(milestone.pulseMilestoneProjectId({projectId:foreign,code:'PRJ-7'},projectId),null);
 const source=milestone.pulseProjectMilestoneSource([planned,done],2,tenant,projectId);
 assert.deepEqual(source,{organizationId:tenant,projectId,total:2,complete:true,rows:[
  {id:milestoneId,code:'J-004',title:'Detailed plan',plannedDate:'2026-11-13',forecastDate:'2026-11-15',actualDate:null,critical:true},
  {id:id(5),code:'J-005',title:'Delivery signoff',plannedDate:'2026-11-13',forecastDate:null,actualDate:'2026-11-12',critical:false},
 ]});
 assert.equal(milestone.pulseProjectMilestoneSource([],0,tenant,projectId)?.complete,true);
 assert.equal(milestone.pulseProjectMilestoneSource([],null,tenant,projectId)?.complete,false);
 assert.equal(milestone.pulseProjectMilestoneSource([planned],104,tenant,projectId)?.complete,false);
 assert.equal(milestone.pulseProjectMilestoneSource([{...planned,forecast_date:'2026-02-30'}],1,tenant,projectId)?.rows[0].forecastDate,null);
 for(const bad of [[{...planned,organization_id:foreign}],[{...planned,project_id:foreign}],
  [{...planned,archived_at:'2026-11-11'}],[planned,planned]]){
  assert.equal(milestone.pulseProjectMilestoneSource(bad,bad.length,tenant,projectId),null);
 }
});

type RouteOptions={session?:boolean;modules?:string[];contextTenant?:string;guardDenied?:boolean;decision?:boolean;rowProject?:string;milestones?:typeof planned[];query?:string};
async function runRoute(options:RouteOptions={}){
 const calls:unknown[][]=[];
 class AuthorizationError extends Error {status=403;}
 const confirmed={module:'projects',submodule:'portefeuille projets',action:'view'};
 const request=new Request('https://test.invalid'+sourceUrl+(options.query??''));
 function read(table:string){
  const records=options.milestones??[planned,done];
  const query={
   select(fields:string,options?:object){calls.push(['select',table,fields,options]);return query;},
   eq(column:string,value:string){calls.push(['eq',table,column,value]);return query;},
   is(column:string,value:null){calls.push(['is',table,column,value]);return query;},
   order(order:string){calls.push(['order',table,order]);return query;},
   limit(max:number){assert.equal(max,milestone.pulseProjectMilestoneLimit);return query;},
   abortSignal(signal:AbortSignal){
    assert.equal(signal,request.signal);
    return table==='project_milestones'?Promise.resolve({data:records,count:records.length,error:null}):query;
   },
   async maybeSingle(){return {data:{id:options.rowProject??projectId,organization_id:tenant},error:null};},
  };
  calls.push(['from',table]);
  return query;
 }
 const deps:Record<string,unknown>={
  'next/server':{NextResponse:Response},'@/lib/business/assistantProjectFacts':project,
  '@/lib/business/assistantProjectMilestones':milestone,'@/lib/business/documentExportAuthority':documentAuthority,
  '@/lib/server/auth/uiContext':{getUiContext:async()=>options.session===false?null:{
   tenants:[{id:tenant,slug:options.contextTenant??org}],allowedModules:options.modules??['documents','projects'],
  }},
  '@/lib/server/authorization/pilotRoutes':{PILOT_ROUTE_POLICIES:{projectDetail:confirmed}},
  '@/lib/server/authorization/requireOrganizationAccess':{
   OrganizationAuthorizationError:AuthorizationError,
   requireOrganizationAccess:async(scope:unknown)=>{
    calls.push(['guard',scope]);
    if(options.guardDenied)throw new AuthorizationError();
    return {organizationId:tenant};
   },
  },
  '@/lib/supabase/server':{createClient:async()=>({from:read,rpc:(name:string,argument:unknown)=>({
   abortSignal:(signal:AbortSignal)=>{assert.equal(signal,request.signal);calls.push(['rpc',name,argument]);return {data:options.decision??true,error:null};},
  })})},
 };
 const exported={} as {GET:(request:Request,route:{params:Promise<{orgId:string}>})=>Promise<Response>};
 new Function('require','exports',route)((key:string)=>deps[key]??assert.fail(key),exported);
 const response=await exported.GET(request,{params:Promise.resolve({orgId:org})});
 return {response,calls};
}

test('the runtime handler enforces tenant and scoped project READ before reading the exact active milestone register',async()=>{
 const allowed=await runRoute();
 assert.equal(allowed.response.status,200);
 assert.equal(allowed.response.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(allowed.calls[0],['guard',{orgId:tenant,module:'projects',submodule:'portefeuille projets',action:'view',resource:{type:'project',id:projectId}}]);
 assert.deepEqual(allowed.calls[1],['rpc','p6one_authorize',{p_organization_id:tenant,p_module_key:'projects',p_permission_key:'READ',p_scope_key:'project',p_scope_id:projectId}]);
 assert.deepEqual(allowed.calls.filter(call=>call[0]==='eq'||call[0]==='is'),[
  ['eq','project_projects','organization_id',tenant],['eq','project_projects','id',projectId],['is','project_projects','archived_at',null],
  ['eq','project_milestones','organization_id',tenant],['eq','project_milestones','project_id',projectId],['is','project_milestones','archived_at',null],
 ]);
 assert.doesNotMatch(JSON.stringify(await allowed.response.json()),/private-file|private-note/);
 for(const [options,status] of [[{session:false},401],[{contextTenant:'foreign'},403],
  [{modules:['projects']},403],[{modules:['documents']},403],[{guardDenied:true},403],[{decision:false},403],
  [{rowProject:foreign},403],[{query:'&project='+foreign},400]] as const){
  const rejected=await runRoute({...options,modules:'modules' in options?[...options.modules]:undefined});
  assert.equal(rejected.response.status,status);
  assert.ok(!rejected.calls.some(call=>call[0]==='from'&&call[1]==='project_milestones'));
  assert.doesNotMatch(JSON.stringify(await rejected.response.json()),/Detailed plan/);
 }
 const broken=await runRoute({milestones:[{...planned,project_id:foreign}]});
 assert.equal(broken.response.status,503);
});

test('the active Pulse intention reads and links only fresh milestones and localizes dates and failures without inference',async()=>{
 const confirmed=project.assistantProjectDirectoryFacts({id:projectId,code:'PRJ-7',name:'Production line',start_date:null,end_date:null},false);
 const summary=milestone.pulseProjectMilestoneSource([planned,done],2,tenant,projectId);
 assert.ok(summary);
 const source=summary;
 const endpoint=sourceUrl;
 const invalidFetch:typeof fetch=async()=>assert.fail('Unexpected request');
 type Query={queryKey:readonly unknown[];enabled?:boolean;queryFn:(input:{signal:AbortSignal})=>Promise<unknown>};
 type Summary=typeof source;
 type Selection={isSuccess?:boolean;isFetchedAfterMount?:boolean;isFetching?:boolean;isError?:boolean;error?:Error;data?:Summary};
 const layout=({children,action,title}:React.PropsWithChildren<{action?:React.ReactNode;title?:string}>)=>React.createElement('section',null,title,children,action);
 const link=({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children);
 function render(language='EN',result:Selection={isSuccess:true,isFetchedAfterMount:true,data:source},options:{
  switched?:boolean;foreign?:boolean;projectAllowed?:boolean;confirmed?:boolean;request?:typeof fetch;wrongProject?:boolean;
 }={}){
  const params=new URLSearchParams({assistant_domain:'project',assistant_intent:'project-milestones',assistant_project:'PRJ-7',assistant_project_read:'open'});
  let query:Query|undefined;
  const deps:Record<string,unknown>={
   'next/link':{default:link},'next/navigation':{useSearchParams:()=>params},
   '@tanstack/react-query':{useQuery:(request:Query)=>{
    if(request.queryKey[0]==='assistant-project-facts')return {isSuccess:true,isFetchedAfterMount:options.confirmed!==false,data:{
     facts:options.wrongProject?{...confirmed,code:'PRJ-8'}:confirmed,engineConfigured:true}};
    if(request.queryKey[0]==='assistant-project-milestones'){query=request;return result;}
    return {};
   },useMutation:()=>assert.fail('Milestone source lookup is read-only')},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:tenant,slug:options.foreign?'foreign':org},
    allowedModules:options.projectAllowed===false?['documents']:['documents','projects'],switching:options.switched})},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>)=>[readWorkspaceQuery(params,defaults),()=>{}]},
   '@/components/p6/P6Primitives':{P6Button:'button',P6CoverageNotice:layout,P6PropertyGrid:({items}:{items:{label:string;value:React.ReactNode}[]})=>
    React.createElement('dl',null,...items.flatMap(({label,value})=>[
     React.createElement('dt',{key:label},label),React.createElement('dd',{key:label+'-value'},value),
    ]))},
   '@/components/hr/HrReferenceUi':{HrSectionCard:layout},
   '@/lib/business/assistantPreparationContext':context,'@/lib/business/assistantTopics':topics,'@/lib/business/assistantProjectFacts':project,
   '@/lib/business/assistantProjectMilestones':{...milestone,readPulseProjectMilestoneSource:(a:string,b:string,c:string,signal:AbortSignal)=>
    milestone.readPulseProjectMilestoneSource(a,b,c,signal,options.request??invalidFetch)},
   '@/lib/business/assistantCommerceSource':{pulseCommerceRead:()=>false},'@/lib/business/assistantAuditSource':{pulseAuditRead:()=>false},
   '@/lib/business/documentVersionPulseNavigation':versionNavigation,'@/lib/business/documentReferences':documentReferences,
   '@/lib/business/assistantDocumentSearch':documentSearch,'@/lib/p6-ui/formatters':formats,
  };
  const exported={} as {P6AssistantPreparation:React.ComponentType<{orgId:string}>};
  new Function('require','exports',component)((key:string)=>deps[key]??(key.startsWith('@/')?{}:fallback(key)),exported);
  const html=renderToStaticMarkup(React.createElement(exported.P6AssistantPreparation,{orgId:org}));
  return {html,query};
 }
 const good=render('EN',undefined,{request:async(input,init)=>{
  assert.equal(input,endpoint);
  assert.equal(init?.cache,'no-store');
  assert.equal(init?.credentials,'same-origin');
  assert.ok(init?.signal);
  return Response.json(source);
 }});
 assert.ok(good.query?.enabled);
 assert.deepEqual(good.query.queryKey,['assistant-project-milestones',tenant,org,projectId]);
 const signal=new AbortController().signal;
 assert.deepEqual(await good.query.queryFn({signal}),source);
 assert.match(good.html,/Project milestones.*J-004 · Detailed plan/);
 assert.ok(good.html.includes(`/${org}/projects/${projectId}?view=planning&amp;planningMilestone=${milestoneId}`));
 assert.match(good.html,/Forecast date.*Actual date/);
 assert.match(render('FR').html,/Jalons du projet.*Jalon critique.*Date planifiée.*Date prévisionnelle.*Date réelle/);
 assert.doesNotMatch(good.html,/private-file|private-note/);
 for(const options of [{switched:true},{foreign:true},{projectAllowed:false},{confirmed:false},{wrongProject:true}]){
  const withheld=render('EN',undefined,options);
  assert.equal(withheld.query?.enabled,false);
  assert.doesNotMatch(withheld.html,/Detailed plan|planningMilestone=/);
 }
 assert.doesNotMatch(render('EN',{isSuccess:true,data:source}).html,/Detailed plan/);
 assert.match(render('FR',{isError:true,error:Error('PULSE_MILESTONES_DENIED'),data:source}).html,/Vous n’avez pas accès aux jalons de ce projet/);
 assert.doesNotMatch(render('EN',{isError:true,error:Error('PULSE_MILESTONES_DENIED'),data:source}).html,/Detailed plan|planningMilestone=/);
 assert.match(render('EN',{isSuccess:true,isFetchedAfterMount:true,data:{...source,rows:[],total:0,complete:true}}).html,/There are no accessible milestones/);
 assert.match(render('EN',{isSuccess:true,isFetchedAfterMount:true,data:{...source,rows:[],total:null,complete:false}}).html,/Coverage is partial/);
 await assert.rejects(milestone.readPulseProjectMilestoneSource(org,tenant,projectId,signal,async()=>Response.json({...source,projectId:foreign})),/PULSE_MILESTONES_UNAVAILABLE/);
 await assert.rejects(milestone.readPulseProjectMilestoneSource(org,tenant,projectId,signal,async()=>new Response(null,{status:403})),/PULSE_MILESTONES_DENIED/);
});
