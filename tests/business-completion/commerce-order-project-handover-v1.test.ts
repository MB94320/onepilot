import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as continuity from '../../src/lib/business/commerceContinuity.ts';
import * as orders from '../../src/lib/business/orders.ts';
import * as history from '../../src/lib/business/orderVersionRead.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import * as pilotRoutes from '../../src/lib/server/authorization/pilotRoutes.ts';

const id=(suffix:number)=>`20542402-17a3-43a8-920f-72489ef0e${String(suffix).padStart(3,'0')}`;
const org='demo-commerce',tenant=id(1),order=id(2),opportunity=id(3),project=id(4),version=id(5),otherOrder=id(6),otherVersion=id(7),foreignTenant=id(8),quote=id(9),costing=id(10);
const versionData={id:version,order_id:order,version:1,quote_id:quote,quote_reference:'QUOTE-17',costing_version_id:costing,costing_version:1,status:'PUBLISHED',canPublish:false,
 lines:[],scope:'Exact signed order',commercial_terms:{},totals:{saleMinor:100, currency:'EUR'},variance:{status:'MATCH',items:[]}};
const orderData={order:{id:order,title:'Order',reference:'ORDER-17',amount:1},versions:[versionData],versionsTotal:1,quoteOptions:[],canCreate:false};
const routePath='src/app/api/organizations/[orgId]/business/route.ts';
const sheetPath='src/components/p6/P6OrderSheet.tsx';

function load<T>(file:string,dependencies:Record<string,unknown>):T{
 const source=readFileSync(file,'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(compiled.diagnostics?.length,0);
 const fallback=createRequire(import.meta.url);
 const exports={};
 new Function('require','exports',compiled.outputText)((key:string)=>dependencies[key]??(key.startsWith('@/')?{}:fallback(key)),exports);
 return exports as T;
}

type FixtureOptions={commerceOff?:boolean;projectsOff?:boolean;wrongOrder?:boolean;unreadableOrder?:boolean;otherOrderHandover?:boolean;
 wrongOpportunity?:boolean;foreignProject?:boolean;invalidVersion?:boolean;authorizationThrows?:boolean;rpcDenies?:boolean;duplicateOrder?:boolean};
async function loadOrder(options:FixtureOptions={}){
 const calls:string[]=[];
 const filters:unknown[]=[];
 const db={
  rpc(name:string,args:Record<string,unknown>){
   calls.push(name);
   if(name==='p6_order_detail'){
    assert.deepEqual(args,{p_tenant:tenant,p_order:order,p_offset:0});
    return Promise.resolve(options.unreadableOrder?{error:{message:'TENANT_DENIED'}}:
     {error:null,data:{...orderData,order:{...orderData.order,id:options.wrongOrder?otherOrder:order}}});
   }
   assert.equal(name,'p6one_authorize');
   assert.deepEqual(args,{p_organization_id:tenant,p_module_key:'projects',p_permission_key:'READ',p_scope_key:'project',p_scope_id:project});
   return {abortSignal:async()=>({data:!options.rpcDenies,error:null})};
  },
  from(table:string){
   calls.push(table);
   const query={
    select(columns:string){
     if(table==='project_projects')assert.equal(columns,'id,organization_id,snapshotOpportunityId:source_snapshot->>opportunity_id,handoverOrderId:source_snapshot->handover->>order_id,handoverVersionId:source_snapshot->handover->>order_version_id');
     return query;
    },
    eq(field:string,value:string){filters.push([table,field,value]);return query;},
    is(field:string,value:null){assert.equal(field,'archived_at');assert.equal(value,null);return query;},
    abortSignal(signal:AbortSignal){assert.ok(signal instanceof AbortSignal);return query;},
    async maybeSingle(){
     return {error:null,data:table==='commercial_documents'?{opportunity_id:opportunity}:
      {id:project,organization_id:options.foreignProject?foreignTenant:tenant,snapshotOpportunityId:options.wrongOpportunity?id(20):opportunity,
       handoverOrderId:options.otherOrderHandover?otherOrder:order,handoverVersionId:options.invalidVersion?'legacy':version}};
    },
   };
   return query;
  },
 };
 const route=load<{GET:(request:Request,context:{params:Promise<{orgId:string}>})=>Promise<Response>}>(routePath,{
  'next/server':{NextResponse:Response},'@/lib/business/commerceContinuity':continuity,
  '@/lib/business/command':{businessErrors:{TENANT_DENIED:'Tenant denied',ENTITLEMENT_DENIED:'Entitlement denied',VALIDATION_ERROR:'Invalid input'}},
  '@/lib/business/avv':{avvErrors:{}},'@/lib/business/ptf':{ptfBusinessErrors:{},ptfClientErrors:{}},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>({tenants:[{id:tenant,slug:org}],allowedModules:options.commerceOff?['projects']:options.projectsOff?['commerce']:['commerce','projects']})},
  '@/lib/server/authorization/pilotRoutes':pilotRoutes,
  '@/lib/server/authorization/requireOrganizationAccess':{requireOrganizationAccess:async(input:unknown)=>{
   calls.push('project-guard');
   assert.deepEqual(input,{orgId:tenant,...pilotRoutes.PILOT_ROUTE_POLICIES.projectDetail,resource:{type:'project',id:project}});
   if(options.authorizationThrows)throw Error('GRANT_DENIED');
   return {organizationId:tenant};
  }},'@/lib/supabase/server':{createClient:async()=>db},
 });
 const url=`https://workspace.invalid/api?module=commerce&orderDocument=${order}${options.duplicateOrder?`&orderDocument=${otherOrder}`:''}`;
 const response=await route.GET(new Request(url),{params:Promise.resolve({orgId:org})});
 const body=await response.json();
 return {status:response.status,body,calls,filters};
}

test('the actual order GET corroborates handover provenance and Projects READ without exposing the project snapshot',async()=>{
 const ok=await loadOrder();
 assert.equal(ok.status,200);
 assert.deepEqual(ok.body.handover,{projectId:project,versionId:version});
 assert.equal(ok.body.sourceOpportunityId,opportunity);
 assert.deepEqual(ok.filters,[['commercial_documents','organization_id',tenant],['commercial_documents','id',order],['commercial_documents','document_type','order'],
  ['project_projects','organization_id',tenant],['project_projects','opportunity_id',opportunity],['project_projects','source_type','opportunity'],['project_projects','source_id',opportunity]]);
 assert.deepEqual(ok.calls,['p6_order_detail','commercial_documents','project_projects','project-guard','p6one_authorize']);
 for(const options of [{projectsOff:true},{otherOrderHandover:true},{wrongOpportunity:true},{foreignProject:true},{invalidVersion:true},{authorizationThrows:true},{rpcDenies:true}]){
  const rejected=await loadOrder(options);
  assert.equal(rejected.status,200);
  assert.equal(rejected.body.handover,null);
  assert.equal(rejected.body.sourceOpportunityId,opportunity);
  assert.doesNotMatch(JSON.stringify(rejected.body),new RegExp(project));
  if(options.projectsOff)assert.ok(!rejected.calls.includes('project_projects'));
 }
 for(const options of [{wrongOrder:true},{unreadableOrder:true},{commerceOff:true},{duplicateOrder:true}]){
  const rejected=await loadOrder(options);
  assert.ok(rejected.status>=400);
  assert.ok(!rejected.calls.includes('project_projects'));
 }
});

test('the mounted order sheet opens only the confirmed published transfer version and hides stale or denied destinations',async()=>{
 const {body}=await loadOrder();
 const styles={goldenSecondaryButtonClassName:'golden-link',goldenInputClassName:'golden-input',useGoldenDiscardChanges:()=>({})};
 const copy=load<typeof import('../../src/components/p6/p6OrderSheetCopy.ts')>('src/components/p6/p6OrderSheetCopy.ts',{'@/lib/business/orders':orders});
 type Options={language?:'FR'|'EN';selected?:string;alternate?:boolean;draft?:boolean;fresh?:boolean;denied?:boolean;fetching?:boolean;wrongTenant?:boolean;switching?:boolean};
 function render(options:Options={}){
  const selection:unknown[][]=[];
  const displayed={...versionData,id:options.alternate?otherVersion:version,status:options.draft?'DRAFT':'PUBLISHED'};
  const Button=({children,onClick}:React.PropsWithChildren<{onClick?:()=>void}>)=>{
   if(children===copy.orderSheetCopy[options.language??'EN'].openTransferredVersion)selection.push([onClick]);
   return React.createElement('button',null,children);
  };
  const wrapper=({children}:React.PropsWithChildren)=>React.createElement('section',null,children);
  const Link=({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children);
  const {P6OrderSheet}=load<{P6OrderSheet:React.ComponentType<Record<string,unknown>>}>(sheetPath,{
   'next/link':{default:Link},'@tanstack/react-query':{useQueryClient:()=>({}),useQuery:()=>({isSuccess:true,isFetchedAfterMount:options.fresh!==false,isFetching:options.fetching,
    data:{page:{...body,handover:options.denied?null:body.handover,versions:[displayed]},offset:10}})},
   '@/lib/business/orders':orders,'@/lib/business/commerceContinuity':continuity,'@/lib/business/orderVersionRead':history,'@/lib/p6-ui/formatters':formatters,
   '@/components/golden/GoldenPage':styles,'./p6OrderSheetCopy':copy,'./p6SelectorLanguage':{useP6SelectorLanguage:()=>options.language??'EN'},
   './P6TenantContext':{useP6Tenant:()=>({active:{id:tenant,slug:options.wrongTenant?'foreign':org},allowedModules:['commerce','projects'],switching:options.switching})},
   './P6Primitives':{P6Button:Button,P6Drawer:wrapper,P6EmptyState:wrapper},'./P6DataTable':{P6DataTable:()=>null},
   './P6BusinessForm':{P6BusinessForm:wrapper},'./P6BusinessBadge':{P6SemanticBadge:()=>null},'./P6CommercialTerms':{P6CommercialTerms:()=>null},'./P6DateInput':{},
  });
  const changes:unknown[][]=[];
  const html=renderToStaticMarkup(React.createElement(P6OrderSheet,{orgId:org,orderId:order,orderVersionId:options.selected??'',orderVersionOffset:'10',
   onClose:()=>{},onOrderVersionChange:(...next:unknown[])=>changes.push(next),command:()=>assert.fail('read workflow did not require a mutation')}));
  return {html,changes,open:selection[0]?.[0] as (()=>void)|undefined};
 }
 const destination=`/${org}/projects/${project}`;
 assert.ok(render().html.includes(destination));
 assert.match(render({language:'FR'}).html,/Ouvrir le projet issu de cette version/);
 const other=render({alternate:true});
 assert.doesNotMatch(other.html,new RegExp(destination));
 assert.match(other.html,/Open the transferred version/);
 assert.ok(other.open);
 other.open();
 assert.deepEqual(other.changes,[[version,10]]);
 for(const options of [{fresh:false},{fetching:true},{denied:true},{draft:true},{selected:otherVersion},{wrongTenant:true},{switching:true}]){
  assert.doesNotMatch(render(options).html,new RegExp(destination));
 }
 assert.match(render({denied:true}).html,/No handover to an accessible project was confirmed/);
});
