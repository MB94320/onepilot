import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as navigation from '../../src/lib/business/ptfDocumentNavigation.ts';
import * as editor from '../../src/lib/business/ptfEditorCopy.ts';
import {formatP6DateTime} from '../../src/lib/p6-ui/formatters.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {comparePtfContent} from '../../src/lib/business/ptf.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const org='asteria-industries';
const quote='11111111-1111-4111-8111-111111111111';
const document='22222222-2222-4222-8222-222222222222';
const version='33333333-3333-4333-8333-333333333333';
const other='44444444-4444-4444-8444-444444444444';
const record={id:document,module_key:'commerce',category:'p6one_ptf_generated'};
const docs=[{id:document,ptfVersionId:version,generatedAt:'2026-01-01'}];

test('GED records carry the exact proposal, quote and document without claiming a GED version',()=>{
 const href=navigation.ptfCatalogueHref(org,quote,document,version,20);
 assert.ok(href);
 const ged=new URL(href,'https://p6one.invalid');
 assert.equal(ged.pathname,`/${org}/documents/bibliotheque`);
 assert.equal(ged.searchParams.get('ged_document'),document);
 assert.equal(ged.searchParams.has('ged_version'),false);
 const back=navigation.ptfCatalogueReturnHref(org,record,ged.searchParams);
 assert.ok(back);
 const reloaded=new URL(back,'https://p6one.invalid');
 assert.equal(reloaded.pathname,`/${org}/commerce/workflow`);
 assert.deepEqual(navigation.readPtfDocumentContext(new URL(reloaded.href).searchParams),{present:true,source:{quote,document,version,offset:20}});
 assert.equal(navigation.ptfCatalogueReturnHref(org,{...record,id:other},ged.searchParams),null);
 assert.equal(navigation.ptfCatalogueReturnHref(org,{...record,category:'lot6b_generated'},ged.searchParams),null);
 ged.searchParams.append('ged_ptf_quote',other);
 assert.equal(navigation.ptfCatalogueReturnHref(org,record,ged.searchParams),null);
 reloaded.searchParams.delete('ptfVersionId');
 assert.equal(navigation.readPtfDocumentContext(reloaded.searchParams).source,null);
});

test('GED confirms the source relationship by fresh Commerce READ and refuses revocation, mismatch, duplicates and cancellation',async()=>{
 const ged=new URL(navigation.ptfCatalogueHref(org,quote,document,version,0)??'','https://p6one.invalid');
 const href=navigation.ptfCatalogueReturnHref(org,record,ged.searchParams);
 assert.ok(href);
 const signal=new AbortController().signal;
 assert.equal(await navigation.confirmPtfCatalogueReturn(org,href,signal,async(input,init)=>{
  const url=new URL(String(input),'https://p6one.invalid');
  assert.equal(url.pathname,`/api/organizations/${org}/business`);
  assert.equal(url.searchParams.get('ptfQuote'),quote);
  assert.equal(url.searchParams.get('offset'),'0');
  assert.equal(init?.signal,signal);
  assert.equal(init?.cache,'no-store');
  return Response.json({ptfV1:true,generatedDocuments:docs});
 }),href);
 for(const payload of [[],[{...docs[0],ptfVersionId:other}],[...docs,...docs]]){
  await assert.rejects(navigation.confirmPtfCatalogueReturn(org,href,signal,async()=>Response.json({ptfV1:true,generatedDocuments:payload})),/PTF_VERSION_UNAVAILABLE/);
 }
 await assert.rejects(navigation.confirmPtfCatalogueReturn(org,href,signal,async()=>new Response(null,{status:403})),/PTF_VERSION_UNAVAILABLE/);
 const abort=new AbortController();
 await assert.rejects(navigation.confirmPtfCatalogueReturn(org,href,abort.signal,async()=>{
  abort.abort();return Response.json({ptfV1:true,generatedDocuments:docs});
 }),{name:'AbortError'});
});

test('the active proposal return opens the exact approved version after fresh bounded paging',async()=>{
 const rows=Array.from({length:12},(_,index)=>({id:index===10?version:`55555555-5555-4555-8555-${String(index).padStart(12,'0')}`,status:'APPROVED'}));
 const calls:number[]=[];
 const page=(offset:number)=>({ptfV1:true,total:rows.length,versions:rows.slice(offset,offset+10),generatedDocuments:docs});
 const signal=new AbortController().signal;
 const source={document,version,offset:0};
 const result=await navigation.readPtfDocumentVersion(source,async(offset)=>{calls.push(offset);return page(offset);},signal);
 assert.deepEqual(calls,[0,10]);
 assert.equal(result.offset,10);
 for(const altered of [{...page(10),generatedDocuments:[]},{...page(10),versions:[{id:version,status:'DRAFT'},rows[11]]},{...page(10),total:11}]){
  await assert.rejects(navigation.readPtfDocumentVersion(source,async(offset)=>offset===0?page(0):altered,signal),/PTF_VERSION_UNAVAILABLE/);
 }
 const registry=readFileSync('src/components/p6/P6CommercialDocuments.tsx','utf8');
 const drawer=readFileSync('src/components/p6/P6PtfSheet.tsx','utf8');
 const catalogue=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(registry,/requested==='quote'&&ptfEnabled\?readPtfDocumentContext\(searchParams\)/);
 assert.match(registry,/<P6PtfSheet[^>]+source=\{ptfContext.source\}/);
 assert.match(catalogue,/catalogueSelectionReady&&allowedModules.includes\('commerce'\)&&allowedModules.includes\('documents'\)\s*\?ptfCatalogueReturnHref/);
 assert.match(catalogue,/ptfReturnCandidate&&ptfReturnQuery.isSuccess&&!ptfReturnQuery.isFetching&&!ptfReturnQuery.isPlaceholderData/);
 assert.match(drawer,/enabled:documentReady&&Boolean\(source.document&&source.version\)/);
 assert.match(drawer,/documentReady&&sourceQuery.isSuccess&&!sourceQuery.isFetching&&!sourceQuery.isPlaceholderData/);
 assert.match(drawer,/document&&sourceSelection\?/);
 assert.match(drawer,/documentId=\{document.id\} kind="PTF_CLIENT_PROPOSAL"/);
});

test('the source drawer renders the exact approved PDF action in each locale and discards stale or denied results',()=>{
 const source=readFileSync('src/components/p6/P6PtfSheet.tsx','utf8');
 const script=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const fallback=createRequire(import.meta.url);
 const page={ptfV1:true,generatedDocuments:docs,currentIdentity:{reference:'DEV-221'},total:12,versions:[
  {id:version,version:2,status:'APPROVED',identity_snapshot:{reference:'DEV-221'},content:{}},
 ]};
 function render(language:'FR'|'EN',options:{allowed?:boolean;fetching?:boolean;denied?:boolean}={}){
  const dependencies:Record<string,unknown>={
   '@tanstack/react-query':{useQueryClient:()=>({}),useQuery:({queryKey,enabled}:{queryKey:string[];enabled:boolean})=>{
    if(!queryKey.includes('source-document'))return {};
    assert.equal(enabled,options.allowed!==false);
    return {isSuccess:!options.denied,isFetching:options.fetching,data:{page,offset:10}};
   }},
   '@/lib/business/ptfDocumentNavigation':navigation,'@/lib/p6-ui/formatters':{formatP6DateTime},
   '@/lib/business/ptfEditorCopy':{...editor,getPtfEditorChapters:()=>[]},
   '@/lib/business/ptf':{ptfChapters:[],ptfMissingFields:()=>[]},
   './p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   './P6TenantContext':{useP6Tenant:()=>({active:{id:'fixture',slug:org},allowedModules:options.allowed===false?['documents']:['commerce','documents']})},
   './P6Primitives':{
    P6Drawer:({children,subtitle,footer}:React.PropsWithChildren<{subtitle?:string;footer?:React.ReactNode}>)=>React.createElement('section',null,subtitle,children,footer),
    P6Button:'button',P6EmptyState:({title}:{title:string})=>React.createElement('p',null,title),
   },
   './P6GeneratedDocumentButton':{P6GeneratedDocumentButton:({catalogueHref,documentId}:{catalogueHref:string;documentId:string})=>React.createElement('a',{href:catalogueHref},documentId)},
  };
  const exported:Record<string,React.ComponentType<Record<string,unknown>>>={};
  new Function('require','exports',script)((key:string)=>dependencies[key]??(key.startsWith('.')||key.startsWith('@/')?{}:fallback(key)),exported);
  return renderToStaticMarkup(React.createElement(exported.P6PtfSheet,{orgId:org,quoteId:quote,source:{document,version,offset:0}}));
 }
 const good=render('EN');
 assert.match(good,/PDF of the approved version V2/);
 assert.match(good,/DEV-221/);
 assert.ok(good.includes(`ged_ptf_document=${document}`));
 assert.match(good,/ged_ptf_offset=10/);
 assert.match(render('FR'),/PDF de la version approuvée V2/);
 for(const html of [render('EN',{allowed:false}),render('EN',{denied:true}),render('EN',{fetching:true})]){
  assert.doesNotMatch(html,/DEV-221|ged_ptf_document|approved version V2/);
 }
});

test('the regular quote proposal restores and compares exact history versions after reload without using the GED cursor',async()=>{
 const source=readFileSync('src/components/p6/P6PtfSheet.tsx','utf8');
 const script=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const fallback=createRequire(import.meta.url);
 const older={id:other,version:2,status:'DRAFT',identity_snapshot:{reference:'DEV-221'},content:{object:'Older scope'}};
 const newer={id:version,version:3,status:'VALIDATED',identity_snapshot:{reference:'DEV-221'},content:{object:'Confirmed scope'}};
 const page={ptfV1:true,total:24,versions:[newer,older],canWrite:false,canApprove:false};
 const registry='documentSearch=DEV-221&documentOffset=25&ptfQuoteId='+quote;
 const firstUrl=new URLSearchParams(registry+'&ptfHistoryOffset=10&ptfHistoryVersionId='+version);
 type ChoiceEvent={target:{value:string}};
 type Handler=(event:ChoiceEvent)=>void;
 type Query={queryKey:readonly unknown[];enabled:boolean;queryFn:(input:{signal:AbortSignal})=>Promise<unknown>};
 const compose=({children,title,subtitle,action}:React.PropsWithChildren<{title?:string;subtitle?:string;action?:React.ReactNode}>)=>
  React.createElement('section',null,title,subtitle,children,action);
 function render(params:URLSearchParams,{language='EN',allowed=true,denied=false,fresh=true,data=page}:{
  language?:'EN'|'FR';allowed?:boolean;denied?:boolean;fresh?:boolean;data?:typeof page;
 }={}){
  const controls=new Map<string,Handler>(),queries:Query[]=[],reads:URL[]=[];
  let url=params.toString();
  const capture=(factory:typeof jsxRuntime.jsx)=>(type:React.ElementType,props:{children?:React.ReactNode;value?:string;onClick?:Handler;onChange?:Handler},key?:React.Key)=>{
    if(type==='button'&&typeof props.children==='string'&&props.onClick)controls.set(props.children,props.onClick);
    if(type==='select'&&props.onChange&&typeof props.value==='string')controls.set('select:'+props.value,props.onChange);
    return factory(type,props,key);
  };
  const dependencies:Record<string,unknown>={
   'react/jsx-runtime':{...jsxRuntime,jsx:capture(jsxRuntime.jsx),jsxs:capture(jsxRuntime.jsxs)},
   '@tanstack/react-query':{useQueryClient:()=>({}),useQuery:(request:Query)=>{
    queries.push(request);
    return request.queryKey.includes('source-document')?{}:{isSuccess:!denied,isError:denied,isFetchedAfterMount:fresh,data};
   }},
   '@/lib/business/ptfDocumentNavigation':navigation,'@/lib/p6-ui/formatters':formatters,
   '@/lib/business/ptfEditorCopy':{...editor,getPtfEditorChapters:()=>[]},
   '@/lib/business/ptf':{ptfChapters:[],ptfMissingFields:()=>[],comparePtfContent},
   './p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   './P6TenantContext':{useP6Tenant:()=>({active:{id:'fixture',slug:org},allowedModules:allowed?['commerce','documents']:['documents']})},
   './P6Primitives':{P6Drawer:compose,P6Button:'button',P6EmptyState:compose,P6CoverageNotice:compose},
   './P6BusinessBadge':{P6SemanticBadge:compose},
   './P6DataTable':{P6DataTable:({label,rows}:{label:string;rows:{before:string;after:string}[]})=>
    React.createElement('p',null,label,...rows.map(row=>row.before+' / '+row.after))},
  };
  const request:typeof fetch=async(input,init)=>{
   reads.push(new URL(String(input),'https://p6one.invalid'));
   assert.equal(init?.cache,'no-store');
   assert.equal(init?.credentials,'same-origin');
   return Response.json(data);
  };
  const exports:Record<string,React.ComponentType<Record<string,unknown>>>={};
  new Function('require','exports','fetch',script)((key:string)=>dependencies[key]??(key.startsWith('.')||key.startsWith('@/')?{}:fallback(key)),exports,request);
  const html=renderToStaticMarkup(React.createElement(exports.P6PtfSheet,{
   orgId:org,quoteId:quote,source:{document:null,version:null,offset:0},history:navigation.readPtfHistoryContext(params),
   onHistoryChange:(next:navigation.PtfHistorySelection)=>{url=mergeWorkspaceQuery(params,navigation.ptfHistoryContext,navigation.ptfHistoryQuery(next));},
  }));
  return {html,controls,queries,reads,updated:()=>new URLSearchParams(url)};
 }
 const opened=render(firstUrl);
 assert.match(opened.html,/Proposal version/);
 assert.equal(opened.queries[0].enabled,true);
 await opened.queries[0].queryFn({signal:new AbortController().signal});
 assert.equal(opened.reads[0]?.pathname,'/api/organizations/'+org+'/business');
 assert.equal(opened.reads[0]?.searchParams.get('ptfQuote'),quote);
 assert.equal(opened.reads[0]?.searchParams.get('offset'),'10');
 const compare=opened.controls.get('select:');
 assert.ok(compare);
 compare({target:{value:other}});
 const restored=opened.updated();
 assert.deepEqual(navigation.readPtfHistoryContext(restored),{offset:10,versionId:version,compareId:other});
 assert.equal(restored.get('documentSearch'),'DEV-221');
 assert.equal(restored.get('documentOffset'),'25');
 assert.equal(restored.has('ptfVersionId'),false);
 const reloaded=render(new URLSearchParams(restored.toString()));
 assert.match(reloaded.html,/Changes V2 → V3/);
 assert.match(reloaded.html,/Older scope \/ Confirmed scope/);
 assert.match(render(restored,{language:'FR'}).html,/Écarts V2 → V3/);
 const switchVersion=reloaded.controls.get('select:'+version);
 assert.ok(switchVersion);
 switchVersion({target:{value:other}});
 assert.deepEqual(navigation.readPtfHistoryContext(reloaded.updated()),{offset:10,versionId:other,compareId:null});
 const olderPage=reloaded.controls.get('Older versions');
 assert.ok(olderPage);
 olderPage({target:{value:''}});
 assert.deepEqual(navigation.readPtfHistoryContext(reloaded.updated()),{offset:20,versionId:null,compareId:null});

 const staleComparison=render(restored,{data:{...page,versions:[newer]}});
 assert.match(staleComparison.html,/Comparison unavailable/);
 assert.doesNotMatch(staleComparison.html,/Older scope|Changes V/);
 const staleVersion=render(restored,{data:{...page,versions:[older]}});
 assert.match(staleVersion.html,/Proposal version unavailable/);
 assert.doesNotMatch(staleVersion.html,/Older scope|DEV-221|Changes V/);
 const duplicate=new URLSearchParams(restored);
 duplicate.append('ptfHistoryVersionId',other);
 const malformed=render(duplicate);
 assert.equal(malformed.queries[0].enabled,false);
 assert.match(malformed.html,/Proposal version unavailable/);
 const withoutPermission=render(restored,{allowed:false});
 assert.equal(withoutPermission.queries[0].enabled,false);
 assert.match(withoutPermission.html,/Proposal history unavailable/);
 for(const denied of [withoutPermission,render(restored,{denied:true}),render(restored,{fresh:false}),malformed]){
  assert.doesNotMatch(denied.html,/Older scope|Confirmed scope|DEV-221|Changes V/);
 }
 const register=readFileSync('src/components/p6/P6CommercialDocuments.tsx','utf8');
 assert.match(register,/<P6PtfSheet[^>]+history=\{ptfHistory\} onHistoryChange=\{setPtfHistory\}/);
 assert.match(register,/updateContext\(\{\.\.\.ptfDocumentContext,\.\.\.ptfHistoryContext,ptfQuoteId:quote\?\?''\}\)/);
});
