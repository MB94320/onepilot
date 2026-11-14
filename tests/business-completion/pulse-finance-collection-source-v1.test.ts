import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as collections from '../../src/lib/business/assistantFinanceCollections.ts';
import * as facts from '../../src/lib/business/assistantProjectFacts.ts';
import * as topics from '../../src/lib/business/assistantTopics.ts';
import * as context from '../../src/lib/business/assistantPreparationContext.ts';
import * as authorization from '../../src/lib/finance/authorization.ts';
import * as pilotRoutes from '../../src/lib/server/authorization/pilotRoutes.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const id=(suffix:number)=>`20542402-17a3-43a8-920f-72489ef0e${String(suffix).padStart(3,'0')}`;
const org='org-collection',tenant=id(1),project=id(2),period=id(3),otherTenant=id(4),otherProject=id(5);
const projectRow={id:project,organization_id:tenant,code:'PRJ-2',name:'Project read fixture',currency:'USD'};
const openPeriod={id:period,project_id:project,organization_id:tenant,archived_at:null,period_start:'2026-11-01',
 invoice_reference:'INV-42',invoice_due_date:'2026-11-12',invoiced_amount:900,collected_amount:200,outstanding_amount:700,
 collection_status:'reminded',comment:'sensitive comment',dispute_reason:'sensitive reason'};
const absentPeriod={...openPeriod,id:id(6),invoice_reference:null,invoice_due_date:null,invoiced_amount:0,collected_amount:0,outstanding_amount:0};
const unknownPeriod={...openPeriod,id:id(7),invoice_reference:'INV-Unknown',invoice_due_date:null,invoiced_amount:null,collected_amount:null,outstanding_amount:null};
const todaysDate='2026-11-14';
const moduleAccess=['documents','projects','finance'];

function load<T>(file:string,dependencies:Record<string,unknown>):T{
 const source=readFileSync(file,'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(compiled.diagnostics?.length,0);
 const fallback=createRequire(import.meta.url);
 const exports={};
 new Function('require','exports',compiled.outputText)((key:string)=>dependencies[key]??(key.startsWith('@/')?{}:fallback(key)),exports);
 return exports as T;
}

test('the collections excerpt uses the Finance receivable contract and leaves currency/date and coverage explicit',async()=>{
 const closed={...openPeriod,id:id(8),collection_status:'collected',collected_amount:900};
 const source=collections.pulseCollectionExcerpt([unknownPeriod,absentPeriod,closed,openPeriod],101,tenant,project,'usd',todaysDate);
 assert.deepEqual(source,{tenant,project,currency:'USD',asOf:todaysDate,partial:true,rows:[
  {id:period,periodStart:'2026-11-01',reference:'INV-42',dueDate:'2026-11-12',balance:700,dueState:'overdue'},
  {id:id(7),periodStart:'2026-11-01',reference:'INV-Unknown',dueDate:null,balance:null,dueState:'unknown_balance'},
 ]});
 for(const incorrect of [{...openPeriod,organization_id:otherTenant},{...openPeriod,project_id:otherProject},{...openPeriod,archived_at:'2026-11-01'}]){
  assert.equal(collections.pulseCollectionExcerpt([openPeriod,incorrect],2,tenant,project,'USD',todaysDate),null);
 }
 assert.equal(collections.pulseCollectionExcerpt([openPeriod,openPeriod],2,tenant,project,'USD',todaysDate),null);
 assert.equal(collections.pulseCollectionExcerpt([],null,tenant,project,null,todaysDate)?.partial,true);
 const signal=new AbortController();
 const actual=await collections.readPulseCollectionSource(org,tenant,project,signal.signal,async(input,options)=>{
  assert.equal(input,`/api/organizations/${org}/documents/assistant-collections?project=${project}`);
  assert.deepEqual(options,{cache:'no-store',credentials:'same-origin',signal:signal.signal});
  return Response.json(source);
 });
 const link=new URL(actual.rows[0].href,'https://workspace.invalid');
 assert.equal(link.pathname,`/${org}/finance/recouvrement`);
 for(const [key,value] of Object.entries({finance_project:project,finance_period:period,finance_record:period,finance_year:'2026'}))assert.equal(link.searchParams.get(key),value);
 await assert.rejects(collections.readPulseCollectionSource(org,tenant,project,signal.signal,async()=>Response.json({...source,tenant:otherTenant})),/PULSE_COLLECTION_UNAVAILABLE/);
 await assert.rejects(collections.readPulseCollectionSource(org,tenant,project,signal.signal,async()=>{
  signal.abort();return Response.json(source);
 }),{name:'AbortError'});
});

test('negative recorded amounts remain as unverifiable periods and never inflate a balance',()=>{
 const cases=[{collected_amount:-200}, {collected_amount:-200,outstanding_amount:null}, {invoiced_amount:-900},{outstanding_amount:-700}];
 for(const amounts of cases){
  const row={...openPeriod,...amounts};
  const source=collections.pulseCollectionExcerpt([row],1,tenant,project,'USD',todaysDate);
  assert.equal(source?.partial,true);
  assert.equal(source?.rows.length,1);
  assert.equal(source?.rows[0].id,period);
  assert.equal(source?.rows[0].balance,null);
  assert.equal(source?.rows[0].dueState,'unknown_balance');
 }
});

test('GET uses the authorized Project reference when the detailed projection is unavailable',async()=>{
 type Options={modules?:string[];guardDenies?:boolean;financeDenies?:boolean;projectDenies?:boolean;projectGuardStatus?:number;
  foreignProjectGuard?:boolean;foreignProjectRow?:boolean;foreignRow?:boolean;orgId?:string;params?:string};
 class Denied extends Error{
  readonly status:number;
  constructor(status:number){super('Denied');this.status=status;}
 }
 async function execute(options:Options={}){
  const calls:string[]=[];
  const eqs:unknown[]=[];
  const db={
   rpc(name:string,args:Record<string,unknown>){
    calls.push(name);
    if(name==='p6_project_record_detail')return {abortSignal:async()=>({error:{code:'PGRST202',message:'Project detail function unavailable'},data:null})};
    assert.equal(name,'p6one_authorize');
    if(args.p_module_key==='finance'){
     assert.deepEqual(args,{p_organization_id:tenant,p_module_key:'finance',p_permission_key:'READ'});
     return Promise.resolve({data:!options.financeDenies,error:null});
    }
    assert.deepEqual(args,{p_organization_id:tenant,p_module_key:'projects',p_permission_key:'READ',p_scope_key:'project',p_scope_id:project});
    calls.push('project-rpc');
    return {abortSignal:async()=>({error:null,data:!options.projectDenies})};
   },
   from(table:string){
    calls.push(table);
    const query={
     select(columns:string){assert.doesNotMatch(columns,/^\*$/);return query;},
     eq(field:string,value:string){eqs.push([table,field,value]);return query;},
     is(field:string,value:null){assert.equal(field,'archived_at');assert.equal(value,null);return query;},
     order(){return query;},
     limit(value:number){assert.equal(value,collections.pulseCollectionPeriodLimit);return query;},
     abortSignal(signal:AbortSignal){assert.ok(signal instanceof AbortSignal);return table==='project_projects'?query:
      Promise.resolve({data:[options.foreignRow?{...openPeriod,project_id:otherProject}:openPeriod],count:110,error:null});},
     maybeSingle(){return Promise.resolve({data:options.foreignProjectRow?{...projectRow,organization_id:otherTenant}:projectRow,error:null});},
    };
    return query;
   },
  };
  const route=load<{GET:(request:Request,context:{params:Promise<{orgId:string}>})=>Promise<Response>}>(
   'src/app/api/organizations/[orgId]/documents/assistant-collections/route.ts',{
    'next/server':{NextResponse:Response},'@/lib/business/assistantFinanceCollections':collections,'@/lib/business/assistantProjectFacts':facts,
    '@/lib/server/authorization/pilotRoutes':pilotRoutes,'@/lib/finance/authorization':authorization,
    '@/lib/server/auth/uiContext':{getUiContext:async()=>({tenants:[{id:tenant,slug:org}],allowedModules:options.modules??moduleAccess})},
    '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:Denied,requireOrganizationAccess:async(input:Record<string,unknown>)=>{
     if(input.module==='finance'){
      calls.push('app-guard');
      assert.deepEqual(input,{orgId:tenant,module:'finance',submodule:'finance.collections',action:'view',authorizeMembershipRoles:false});
      if(options.guardDenies)throw new Denied(403);
      return {organizationId:tenant};
     }
     calls.push('project-guard');
     assert.deepEqual(input,{orgId:tenant,...pilotRoutes.PILOT_ROUTE_POLICIES.projectDetail,resource:{type:'project',id:project}});
     if(options.projectGuardStatus)throw new Denied(options.projectGuardStatus);
     return {organizationId:options.foreignProjectGuard?otherTenant:tenant};
    }},'@/lib/supabase/server':{createClient:async()=>db},
   });
  const response=await route.GET(new Request(`https://workspace.invalid/api?${options.params??`project=${project}`}`),{params:Promise.resolve({orgId:options.orgId??org})});
  return {response,calls,eqs};
 }
 const allowed=await execute();
 assert.equal(allowed.response.status,200);
 assert.equal(allowed.response.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(allowed.eqs,[['project_projects','organization_id',tenant],['project_projects','id',project],
  ['project_financial_periods','organization_id',tenant],['project_financial_periods','project_id',project]]);
 assert.ok(allowed.calls.indexOf('app-guard')<allowed.calls.indexOf('project_financial_periods'));
 assert.deepEqual(allowed.calls.filter(call=>['project-guard','project-rpc','project_projects','project_financial_periods'].includes(call)),
  ['project-guard','project-rpc','project_projects','project_financial_periods']);
 assert.ok(!allowed.calls.includes('p6_project_record_detail'));
 const body=await allowed.response.json();
 assert.equal(body.partial,true);
 assert.equal(body.rows[0].reference,'INV-42');
 assert.doesNotMatch(JSON.stringify(body),/sensitive|invoiced_amount|collected_amount/);
 for(const rejected of [{modules:['documents','projects']},{financeDenies:true},{guardDenies:true},{projectDenies:true},{projectGuardStatus:403},
  {projectGuardStatus:404},{foreignProjectGuard:true},{foreignProjectRow:true},{orgId:'foreign'}]){
  const result=await execute(rejected);
  assert.equal(result.response.status,403);
  assert.ok(!result.calls.includes('project_financial_periods'));
 }
 const expired=await execute({projectGuardStatus:401});
 assert.equal(expired.response.status,401);
 assert.ok(!expired.calls.includes('project_financial_periods'));
 assert.equal((await execute({params:`project=${project}&project=${otherProject}`})).response.status,400);
 assert.equal((await execute({foreignRow:true})).response.status,503);
});

test('mounted Pulse Finance collection hides stale data or an unauthorized source, then renders scoped FR/EN deadlines',async()=>{
 const shape=collections.pulseCollectionExcerpt([openPeriod,unknownPeriod],100,tenant,project,'USD',todaysDate);
 const source=await collections.readPulseCollectionSource(org,tenant,project,new AbortController().signal,async()=>Response.json(shape));
 const panel=({children,title,action}:React.PropsWithChildren<{title?:string;action?:React.ReactNode}>)=>React.createElement('section',null,title,children,action);
 const link=({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children);
 const projectFacts={projectId:project,code:'PRJ-2',name:projectRow.name};
 function render(options:{language?:string;modules?:string[];pending?:boolean;refetching?:boolean;denied?:boolean;tenantSlug?:string}={}){
  let enabled=false;
  const search=new URLSearchParams({assistant_domain:'finance',assistant_intent:'finance-collection',assistant_project:'PRJ-2',assistant_project_read:'open'});
  const {P6AssistantPreparation}=load<{P6AssistantPreparation:React.ComponentType<{orgId:string}>}>('src/components/platform/P6AssistantPreparation.tsx',{
   'next/link':{default:link},'next/navigation':{useSearchParams:()=>search},
   '@tanstack/react-query':{useQuery:({queryKey:[key],enabled:active}:{queryKey:string[];enabled:boolean})=>{
    if(key==='assistant-project-facts')return {isSuccess:true,isFetching:options.pending,data:{facts:projectFacts,engineConfigured:true}};
    if(key==='assistant-finance-collection-source'){
     enabled=Boolean(active);
     return options.denied?{isError:true,error:Error('PULSE_COLLECTION_DENIED'),data:source}:{isSuccess:true,isFetching:options.refetching,data:source};
    }
    return {};
   },useMutation:()=>assert.fail('Finance preview cannot call inference')},
   '@/components/p6/P6Primitives':{P6Button:'button',P6CoverageNotice:panel,P6PropertyGrid:()=>null},
   '@/components/hr/HrReferenceUi':{HrSectionCard:panel},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>options.language??'EN'},
   '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>)=>[readWorkspaceQuery(search,defaults),()=>{}]},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:tenant,slug:options.tenantSlug??org},allowedModules:options.modules??moduleAccess})},
   '@/lib/business/assistantPreparationContext':context,'@/lib/business/assistantTopics':topics,'@/lib/business/assistantProjectFacts':facts,
   '@/lib/business/assistantFinanceCollections':collections,'@/lib/p6-ui/formatters':formatters,
   '@/lib/business/documentVersionPulseNavigation':{documentVersionPulseCopy:()=>({})},
   '@/lib/business/documentReferences':{normalizeDocumentIdentifier:()=>null},
   '@/lib/business/assistantDocumentSearch':{assistantDocumentPage:()=>({})},
   '@/lib/business/assistantCommerceSource':{pulseCommerceRead:()=>false},
   '@/lib/business/assistantAuditSource':{pulseAuditRead:()=>false},
  });
  const html=renderToStaticMarkup(React.createElement(P6AssistantPreparation,{orgId:org}));
  return {html,enabled};
 }
 const en=render();
 assert.equal(en.enabled,true);
 assert.match(en.html,/Collection deadlines/);
 assert.match(en.html,/Excerpt of accessible periods/);
 assert.match(en.html,/INV-42/);
 assert.match(en.html,new RegExp(`finance_record=${period}`));
 assert.match(en.html,/Balance unavailable/);
 assert.match(render({language:'FR'}).html,/Échéances de recouvrement/);
 assert.match(render({denied:true}).html,/You do not have access to collection sources/);
 for(const item of [{denied:true},{pending:true},{refetching:true},{modules:['documents','projects']},{tenantSlug:'foreign'}]){
  const blocked=render(item);
  assert.doesNotMatch(blocked.html,/INV-42|INV-Unknown/);
  if(!item.denied&&!item.refetching)assert.equal(blocked.enabled,false);
 }
});
