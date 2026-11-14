import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as documentNavigation from '../../src/lib/finance/documentNavigation.ts';
import * as documentReferences from '../../src/lib/business/documentReferences.ts';
import * as contextLinks from '../../src/lib/business/documentContextLinks.ts';
import * as versionPulseNavigation from '../../src/lib/business/documentVersionPulseNavigation.ts';
import * as catalogueFilters from '../../src/components/platform/documentCatalogueFilters.ts';
import * as toolsCopy from '../../src/components/platform/documentToolsCopy.ts';
import * as workspaceQuery from '../../src/lib/p6-ui/workspaceQuery.ts';
import * as formats from '../../src/lib/p6-ui/formatters.ts';
import {normalizeSearch} from '../../src/lib/p6-ui/search.ts';
const {financeDocumentContextRows,financeDocumentLibraryHref,getFinanceDocumentContextCopy}=documentNavigation;

const documentId='11111111-1111-4111-8111-111111111111';
const versionId='22222222-2222-4222-8222-222222222222';

test('Finance Documents opens the exact authorized GED fiche and version after reload',()=>{
 const href=financeDocumentLibraryHref('asteria industries',new URLSearchParams({
  ged_layout:'table',ged_q:'  Facture Atlas  ',ged_document:documentId.toUpperCase(),ged_version:versionId,
  next:'https://example.invalid',returnTo:'/admin',
 }));
 const url=new URL(href,'http://localhost');
 assert.equal(url.pathname,'/asteria%20industries/documents/bibliotheque');
 assert.deepEqual(Object.fromEntries(url.searchParams),{
  ged_module:'finance',ged_origin:'finance-documents',ged_layout:'table',ged_q:'Facture Atlas',
  ged_document:documentId,ged_version:versionId,
 });
 assert.equal(url.searchParams.has('next'),false);
 assert.equal(url.searchParams.has('returnTo'),false);
});

test('ambiguous or invalid fiche/version requests cannot silently widen to a selected record',()=>{
 const repeated=new URLSearchParams();
 repeated.append('ged_document',documentId);
 repeated.append('ged_document',documentId);
 repeated.append('ged_version',versionId);
 repeated.append('ged_version',versionId);
 const target=new URL(financeDocumentLibraryHref('asteria',repeated),'http://localhost');
 assert.deepEqual(target.searchParams.getAll('ged_document'),['invalid','invalid']);
 assert.deepEqual(target.searchParams.getAll('ged_version'),['invalid','invalid']);

 const invalid=new URL(financeDocumentLibraryHref('asteria',new URLSearchParams({ged_document:'../admin',ged_version:versionId})),'http://localhost');
 assert.deepEqual(invalid.searchParams.getAll('ged_document'),['invalid']);
 assert.equal(invalid.searchParams.get('ged_version'),versionId);
 const versionWithoutFiche=new URL(financeDocumentLibraryHref('asteria',new URLSearchParams({ged_version:versionId})),'http://localhost');
 assert.equal(versionWithoutFiche.searchParams.has('ged_version'),false);
});

test('Finance context resolves fiche identifiers only inside the canonical Finance document slice',()=>{
 const rows=[
  {id:documentId,module_key:'finance'},
  {id:'quality-document',module_key:'quality'},
  {id:'unscoped-document',module_key:null},
 ];
 assert.deepEqual(financeDocumentContextRows(rows),[rows[0]]);
});

test('the active route crosses Finance then Documents guards and exposes a bilingual governed return',()=>{
 const page=readFileSync('src/app/[orgId]/(protected)/finance/documents/route.ts','utf8');
 const financeLayout=readFileSync('src/app/[orgId]/(protected)/finance/layout.tsx','utf8');
 const documentsLayout=readFileSync('src/app/[orgId]/(protected)/documents/layout.tsx','utf8');
 const catalogue=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(page,/getUiContext\(orgId\)/);
 assert.match(page,/context\.tenants\.some\(\(\{id,slug\}\)=>id===orgId\|\|slug===orgId\)/);
 assert.match(page,/!context\.allowedModules\.includes\('finance'\)/);
 assert.match(page,/financeDocumentLibraryHref\(orgId,request\.nextUrl\.searchParams\)/);
 assert.match(page,/status:307/);
 assert.match(page,/TENANT_DENIED/);
 assert.match(page,/MODULE_DENIED/);
 assert.match(page,/status:503/);
 assert.match(financeLayout,/moduleKey="finance"/);
 assert.match(documentsLayout,/moduleKey="documents"/);
 assert.match(catalogue,/mode==='library'.*financeOrigin\.length===1&&financeOrigin\[0\]==='finance-documents'/);
 assert.match(catalogue,/allowedModules\.includes\('finance'\)/);
 assert.match(catalogue,/active\.id===orgId\|\|active\.slug===orgId/);
 assert.match(catalogue,/contextReturn=pulseReturn\?\?/);
 assert.match(catalogue,/financeContextCopy\.description/);
 assert.match(catalogue,/selectionRows=financeContext\?financeDocumentContextRows\(rows\):rows/);
 assert.match(catalogue,/documentCatalogueSelectionState\(requestedDocumentId,selectionRows,catalogueSelectionReady\)/);
 assert.equal(getFinanceDocumentContextCopy('FR').back,'Retour à Finance');
 assert.equal(getFinanceDocumentContextCopy('EN').back,'Back to Finance');
});

test('the Finance alias sends the governed redirect and fails closed before any GED navigation',async()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/finance/documents/route.ts','utf8');
 const script=ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 let context:unknown=null;
 const references:string[]=[];
 const modules:Record<string,unknown>={
  '@/lib/finance/documentNavigation':{financeDocumentLibraryHref},
  '@/lib/server/auth/uiContext':{getUiContext:async(reference:string)=>{
   references.push(reference);
   if(context instanceof Error)throw context;
   return context;
  }},
 };
 const exports={} as {GET:(request:{nextUrl:URL},context:{params:Promise<{orgId:string}>})=>Promise<Response>};
 new Function('require','exports',script)((id:string)=>modules[id],exports);
 const request=(orgId='asteria',search='')=>exports.GET({nextUrl:new URL('http://localhost/'+orgId+'/finance/documents'+search)},{params:Promise.resolve({orgId})});
 assert.equal((await request()).headers.get('location'),'/login');
 const tenants=[{id:'tenant-id',slug:'asteria'}];
 context={tenants,allowedModules:['documents']};
 assert.equal((await request()).headers.get('location'),'/access-denied?code=MODULE_DENIED');
 context={tenants,allowedModules:['finance']};
 assert.equal((await request('nexa')).headers.get('location'),'/access-denied?code=TENANT_DENIED');
 const result=await request('asteria','?ged_layout=table&ged_q=Atlas');
 assert.equal(result.status,307);
 assert.equal(result.headers.get('location'),'/asteria/documents/bibliotheque?ged_module=finance&ged_origin=finance-documents&ged_layout=table&ged_q=Atlas');
 assert.equal(result.headers.get('cache-control'),'no-store');
 context=Error('TENANT_DENIED');
 assert.equal((await request('nexa')).headers.get('location'),'/access-denied?code=TENANT_DENIED');
 context=Error('SOURCE_OF_TRUTH_UNAVAILABLE');
 const unavailable=await request();
 assert.equal(unavailable.status,503);
 assert.equal(unavailable.headers.get('location'),null);
 assert.deepEqual(references,['asteria','asteria','nexa','asteria','nexa','asteria']);
});

test('the mounted library keeps Finance selection, counts, cards, review and export aligned after resetting filters',async(t)=>{
 const filename='src/components/platform/DocumentToolsPage.tsx';
 const source=readFileSync(filename,'utf8');
 const javascript=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const historyModule=ts.transpileModule(readFileSync('src/components/p6/P6DocumentVersionHistory.tsx','utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const fallback=createRequire(import.meta.url);
 const organization='asteria';
 const records=[
  {id:documentId,code:'FIN-101',title:'Facture Atlas',module_key:'finance',status:'review'},
  {id:versionId,code:'QLT-102',title:'Rapport Pavo',module_key:'quality',status:'pending'},
 ];
 const section=({children}:{children?:React.ReactNode})=>React.createElement('section',null,children);
 const text=({title,description,action,children}:{title?:string;description?:string;action?:React.ReactNode;children?:React.ReactNode})=>React.createElement('section',null,title,description,action,children);
 const link=({href,children}:{href:string;children:React.ReactNode})=>React.createElement('a',{href},children);
 type VersionRead={data?:documentReferences.DocumentVersionRead[];isSuccess?:boolean;isError?:boolean;error?:Error};
 type VersionHistoryProps={documentId:string;onSelectVersion?:(version:string)=>void};
 function render(url:string,language:'FR'|'EN'='EN',financeAllowed=true,catalogueError=false,versionRead?:VersionRead){
  const search=new URL(url,'http://localhost').searchParams;
  const state={exportIds:[] as string[],counts:[] as number[],tableIds:[] as string[],reset:null as Partial<typeof documentReferences.documentCatalogueWorkspaceDefaults>|null};
  let reset:(()=>void)|undefined;
  let selectVersion:VersionHistoryProps['onSelectVersion'];
  const aliases:Record<string,unknown>={
   react:{...React,use:()=>({orgId:organization})},
   '@tanstack/react-query':{useQueryClient:()=>({}),useQuery:({queryKey:[name]}:{queryKey:string[]})=>{
    if(name==='document-tools')return catalogueError?{isError:true}:{data:{rows:records},isSuccess:true};
    if(name==='document-review-queue')return {data:records,isSuccess:true};
    if(name==='document-versions')return versionRead??{};
    return {isSuccess:true,data:true};
   }},
   'next/link':link,'next/navigation':{useSearchParams:()=>search},recharts:{},
   '@/components/golden/GoldenTable':{GoldenTable:({rows}:{rows:typeof records})=>{
    state.tableIds=rows.map(row=>row.id);
    return React.createElement('div',null,...rows.map(row=>row.title));
   }},
   '@/components/hr/HrReferenceUi':{HrSectionCard:({children,right}:{children?:React.ReactNode;right?:React.ReactNode})=>React.createElement('article',null,right,children),HrStatusBadge:section},
   '@/components/projects/ProjectVisualActions':({betweenActions}:{betweenActions:React.ReactNode})=>betweenActions,
   '@/components/ui/DataExportMenu':({data}:{data:typeof records})=>{state.exportIds=data.map(row=>row.id);return null;},
   '@/components/ui/PageHelp':section,
   '@/components/p6/P6ExportPolicy':{P6ExportPolicyProvider:section},
   '@/components/p6/P6Primitives':{P6PageShell:({composition,children}:{composition:Record<string,React.ReactNode>;children:React.ReactNode})=>
    React.createElement('main',null,...Object.values(composition),children),
    P6PageHeader:({actions}:{actions?:React.ReactNode})=>React.createElement('header',null,actions),
    P6CoverageNotice:text,P6EmptyState:text,P6EntityCard:text,P6Drawer:text,P6PropertyGrid:section,
    P6KpiCard:({value}:{value:string})=>React.createElement('output',null,value),P6KpiGrid:section,P6Button:section,
    P6FilterBar:({totalCount,resultCount,onReset,children}:{totalCount:number;resultCount:number;onReset:()=>void;children:React.ReactNode})=>{
     state.counts=[resultCount,totalCount];reset=onReset;return React.createElement('aside',null,children);
    }},
   '@/components/p6/P6ColumnFilter':{P6ColumnFilter:section},'@/components/p6/P6ViewSwitcher':{P6ViewSwitcher:section},
   '@/components/p6/P6LocalSectionSelect':{P6WorkflowSelector:section},'@/components/p6/P6SemanticBadge':{P6SemanticBadge:section},
   '@/components/p6/P6DocumentVersionHistory':{P6DocumentVersionHistory:(props:VersionHistoryProps)=>{
    selectVersion=props.onSelectVersion;
    return versionRead?React.createElement(versions.P6DocumentVersionHistory,props):
     React.createElement('div',{'data-version-history':props.documentId});
   }},
   '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>)=>[workspaceQuery.readWorkspaceQuery(search,defaults), (update:Partial<typeof documentReferences.documentCatalogueWorkspaceDefaults>)=>{state.reset=update;}]},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:'tenant-a',slug:organization},allowedModules:financeAllowed?['documents','finance']:['documents']})},
   '@/lib/supabase/client':{createClient:()=>({})},'@/lib/p6-ui/domainLabels':{domainLabel:(value:string)=>value},
   '@/lib/finance/documentNavigation':documentNavigation,'@/lib/p6-ui/workspaceQuery':workspaceQuery,'@/lib/p6-ui/search':{normalizeSearch},'@/lib/p6-ui/formatters':formats,
   '@/lib/business/documentReferences':documentReferences,'@/lib/business/documentContextLinks':contextLinks,'@/lib/business/documentVersionPulseNavigation':versionPulseNavigation,
   './documentCatalogueFilters':catalogueFilters,'@/components/platform/documentToolsCopy':toolsCopy,
  };
  const exported={} as {default:React.ComponentType<{params:Promise<{orgId:string}>;mode:string}>};
  const resolve=(id:string)=>aliases[id]??(id.startsWith('@/')||id.startsWith('.')?{}:fallback(id));
  const versions={} as {P6DocumentVersionHistory:React.ComponentType<VersionHistoryProps>};
  if(versionRead)new Function('require','exports',historyModule)(resolve,versions);
  new Function('require','exports',javascript)(resolve,exported);
  const html=renderToStaticMarkup(React.createElement(exported.default,{params:Promise.resolve({orgId:organization}),mode:'library'}));
  return {html,state,reset,selectVersion};
 }
 const href=financeDocumentLibraryHref(organization,new URLSearchParams({ged_layout:'table',ged_q:'Atlas',ged_document:documentId}));
 const selected=render(href);
 assert.deepEqual(selected.state.counts,[1,1]);
 assert.deepEqual(selected.state.tableIds,[documentId]);
 assert.deepEqual(selected.state.exportIds,[documentId]);
 assert.match(selected.html,new RegExp(`data-version-history="${documentId}"`));
 assert.match(selected.html,/href="\/asteria\/finance">Back to Finance/);
 assert.match(selected.html,/href="\/asteria\/documents\/bibliotheque">Open the full accessible library/);
 assert.equal(typeof selected.reset,'function');
 selected.reset?.();
 assert.ok(selected.state.reset);
 const changed=workspaceQuery.mergeWorkspaceQuery(new URL(href,'http://localhost').searchParams,documentReferences.documentCatalogueWorkspaceDefaults,selected.state.reset);
 const afterReset=render('?'+changed,'FR');
 assert.deepEqual(afterReset.state.counts,[1,1]);
 assert.deepEqual(afterReset.state.exportIds,[documentId]);
 assert.doesNotMatch(afterReset.html,/Rapport Pavo/);
 assert.match(afterReset.html,/Ouvrir toute la bibliothèque accessible/);
 const foreign=render(financeDocumentLibraryHref(organization,new URLSearchParams({ged_document:versionId})));
 assert.match(foreign.html,/Record inaccessible/);
 assert.doesNotMatch(foreign.html,/Rapport Pavo|data-version-history/);
 assert.match(foreign.html,/Facture Atlas/);
 const review=render(`${href}&ged_view=review`);
 assert.deepEqual(review.state.tableIds,[documentId]);
 assert.doesNotMatch(review.html,/Rapport Pavo/);
 assert.match(render(`${href}&ged_view=review`,'EN',true,true).html,/Review queue unavailable/);
 assert.doesNotMatch(render(href,'EN',false).html,/Back to Finance/);
 assert.match(render('/asteria/documents/bibliotheque').html,/Rapport Pavo/);

 await t.test('selecting another confirmed version keeps the exact Pulse record, original search and page after a reload',()=>{
  const selectedVersion='33333333-3333-4333-8333-333333333333';
  const read:VersionRead={isSuccess:true,data:[
   {id:versionId,number:2,status:'ACTIVE',createdAt:'2026-11-01T11:00:00Z'},
   {id:selectedVersion,number:1,status:'ACTIVE',createdAt:'2026-10-23T11:00:00Z'},
  ]};
  const origin=versionPulseNavigation.pulseDocumentVersionReturnHref(organization,documentId,versionId,'ancienne facture',2);
  assert.ok(origin);
  const initial=render(origin,'EN',true,false,read);
  assert.match(initial.html,/Back to this version in P6ONE Pulse/);
  assert.match(initial.html,/aria-label="Open exact version 1" aria-pressed="false"/);
  assert.ok(initial.selectVersion);
  initial.selectVersion(selectedVersion);
  assert.deepEqual(initial.state.reset,{ged_version:selectedVersion,ged_compare_version:''});
  const address=new URL(origin,'https://test.invalid');
  const selectedQuery=workspaceQuery.mergeWorkspaceQuery(address.searchParams,documentReferences.documentCatalogueWorkspaceDefaults,initial.state.reset);
  const href='?'+selectedQuery;
  const actual=render(href,'FR',true,false,read);
  const target=contextLinks.documentPulseSearchHref(organization,'ancienne facture',2,documentId)+`&assistant_search_version=${selectedVersion}`;
  assert.ok(actual.html.includes(target.replaceAll('&','&amp;')));
  assert.match(actual.html,/Consulter cette version dans P6ONE Pulse/);
  assert.doesNotMatch(actual.html,/Revenir à cette version dans P6ONE Pulse/);
  assert.doesNotMatch(render(href,'EN',true,false,{isError:true,error:Error('forbidden')}).html,/assistant_search_version=|Review this version in P6ONE Pulse/);
  assert.doesNotMatch(render(href,'EN',true,true,read).html,/assistant_search_version=|Review this version in P6ONE Pulse/);
 });
});
