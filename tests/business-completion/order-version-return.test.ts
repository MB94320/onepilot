import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as continuity from '../../src/lib/business/commerceContinuity.ts';
import * as versionRead from '../../src/lib/business/orderVersionRead.ts';
import * as orders from '../../src/lib/business/orders.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';

const org='asteria-industries';
const order='11111111-1111-4111-8111-111111111111';
const quote='22222222-2222-4222-8222-222222222222';
const costing='33333333-3333-4333-8333-333333333333';
const missing='44444444-4444-4444-8444-444444444444';
const versions=Array.from({length:21},(_,index)=>({id:`55555555-5555-4555-8555-${String(index).padStart(12,'0')}`,
 order_id:order,version:21-index,costing_version_id:costing,quote_id:quote,quote_reference:'QU-001',costing_version:3,
 lines:[],scope:`Scope ${21-index}`,commercial_terms:{},totals:{saleMinor:0,currency:'EUR'},variance:{status:'MATCH',items:[]},status:'PUBLISHED',canPublish:false}));
const oldVersion=versions[10];
const page=(offset:number)=>({order:{id:order,title:'Test order',reference:'ORD-001',amount:0,currency:'EUR'},versionsTotal:versions.length,
 versions:versions.slice(offset,offset+10),quoteOptions:[],canCreate:false});

const compile=(path:string)=>ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const sheet=compile('src/components/p6/P6OrderSheet.tsx');
const copyCode=compile('src/components/p6/p6OrderSheetCopy.ts');
const fallback=createRequire(import.meta.url);

type Query={queryKey:readonly unknown[];queryFn:(input:{signal:AbortSignal})=>Promise<unknown>};
type Result={data?:Awaited<ReturnType<typeof versionRead.readOrderVersionPage<ReturnType<typeof page>>>>;isSuccess?:boolean;error?:Error;isFetching?:boolean;isPlaceholderData?:boolean;isPending?:boolean};

function mount(restored:URL,language:'EN'|'FR',result:Result,fetcher?:typeof fetch){
 const callbacks:Query[]=[];
 const changes:[string,number][]=[];
 const copyExports:Record<string,unknown>={};
 new Function('require','exports',copyCode)((id:string)=>id==='@/lib/business/orders'?orders:fallback(id),copyExports);
 const dependencies:Record<string,unknown>={
  'next/link':{default:({children,href}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
  '@tanstack/react-query':{useQuery:(input:Query)=>{callbacks.push(input);return input.queryKey[3]==='reference-costing'?{}:result;},useQueryClient:()=>({})},
  '@/components/golden/GoldenPage':{useGoldenDiscardChanges:()=>({request:()=>{},confirmation:null})},
  '@/lib/business/orders':orders,'@/lib/p6-ui/formatters':formatters,'@/lib/business/commerceContinuity':continuity,'@/lib/business/orderVersionRead':versionRead,
  './p6OrderSheetCopy':copyExports,'./p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  './P6DataTable':{P6DataTable:()=>null},'./P6CommercialTerms':{P6CommercialTerms:()=>null},'./P6BusinessBadge':{P6SemanticBadge:()=>null},
  './P6Primitives':{
   P6Button:({children,disabled}:React.PropsWithChildren<{disabled?:boolean}>)=>React.createElement('button',{disabled},children),
   P6Drawer:({children,subtitle}:React.PropsWithChildren<{subtitle?:string}>)=>React.createElement('section',null,subtitle,children),
   P6EmptyState:({title,description,action}:{title:string;description:string;action:React.ReactNode})=>React.createElement('section',null,title,description,action),
  },
 };
 const exported:Record<string,React.ComponentType<Record<string,unknown>>>={};
 new Function('require','exports','fetch',sheet)((id:string)=>dependencies[id]??(id.startsWith('.')||id.startsWith('@/')?{}:fallback(id)),exported,fetcher);
 const html=renderToStaticMarkup(React.createElement(exported.P6OrderSheet,{orgId:org,orderId:order,
  orderVersionId:restored.searchParams.get('orderVersionId')??'',orderVersionOffset:restored.searchParams.get('orderVersionOffset')??'',
  onOrderVersionChange:(id:string,offset:number)=>changes.push([id,offset]),onClose:()=>{},command:async()=>assert.fail('read-only test'),
 }));
 return {html,query:callbacks[0],changes};
}

test('the order mounted from an older quote link recovers the exact displaced version after F5',async()=>{
 const sourceHref=continuity.commerceOrderQuoteHref(org,quote,order,oldVersion.id,0,costing);
 assert.ok(sourceHref);
 const restored=new URL(continuity.commerceQuoteOrderReturnHref(org,new URL(sourceHref,'https://onepilot.invalid').searchParams)??'','https://onepilot.invalid');
 const calls:number[]=[];
 const pending=mount(restored,'EN',{isPending:true},async(input,init)=>{
  const url=new URL(String(input),'https://onepilot.invalid');
  assert.equal(url.pathname,`/api/organizations/${org}/business`);
  assert.equal(url.searchParams.get('orderDocument'),order);
  assert.equal(url.searchParams.get('module'),'commerce');
  assert.equal(init?.cache,'no-store');
  assert.equal(init?.credentials,'same-origin');
  const offset=Number(url.searchParams.get('offset'));
  calls.push(offset);
  return Response.json(page(offset));
 });
 assert.match(pending.html,/Loading the order/);
 assert.doesNotMatch(pending.html,/ORD-001/);
 const result=await pending.query.queryFn({signal:new AbortController().signal}) as NonNullable<Result['data']>;
 assert.deepEqual(calls,[0,10]);
 assert.equal(result.offset,10);
 const mounted=mount(restored,'EN',{isSuccess:true,data:result});
 assert.match(mounted.html,/ORD-001/);
 assert.match(mounted.html,/Scope 11/);
 assert.match(mounted.html,/21 versions/);
 assert.match(mounted.html,new RegExp(`value="${oldVersion.id}" selected=""`));
 assert.match(mounted.html,/sourceOrderOffset=10/);
 assert.doesNotMatch(mounted.html,/Scope 21/);
});

test('historical and stale responses never substitute a neighbouring version',async()=>{
 const signal=new AbortController().signal;
 const resolved=await versionRead.readOrderVersionPage(order,missing,20,async(offset)=>page(offset),signal);
 const request=new URL(`https://onepilot.invalid/?orderVersionId=${missing}&orderVersionOffset=20`);
 const html=mount(request,'FR',{isSuccess:true,data:resolved}).html;
 assert.match(html,/Version de commande indisponible/);
 assert.doesNotMatch(html,/Scope 1|Ouvrir le devis/);
 assert.doesNotMatch(mount(request,'EN',{isSuccess:true,data:resolved,isFetching:true}).html,/ORD-001/);
 assert.doesNotMatch(mount(request,'EN',{isSuccess:true,data:resolved,isPlaceholderData:true}).html,/ORD-001/);
 for(const bad of [{...page(10),order:{...page(10).order,id:'other'}},{...page(10),versionsTotal:20},
  {...page(10),versions:[page(0).versions[0],...page(10).versions.slice(1)]}]){
  await assert.rejects(versionRead.readOrderVersionPage(order,oldVersion.id,0,async(offset)=>offset===0?page(0):bad,signal),/ORDER_VERSION_SOURCE_UNAVAILABLE/);
 }
 const dead=new AbortController();
 await assert.rejects(versionRead.readOrderVersionPage(order,oldVersion.id,0,async(offset)=>{dead.abort();return page(offset);},dead.signal),{name:'AbortError'});
});
