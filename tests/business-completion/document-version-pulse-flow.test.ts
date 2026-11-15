import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as jsxRuntime from 'react/jsx-runtime';
import ts from 'typescript';
import * as sourceContext from '../../src/lib/business/assistantPreparationContext.ts';
import * as topics from '../../src/lib/business/assistantTopics.ts';
import * as project from '../../src/lib/business/assistantProjectFacts.ts';
import * as commerce from '../../src/lib/business/assistantCommerceSource.ts';
import * as audit from '../../src/lib/business/assistantAuditSource.ts';
import * as search from '../../src/lib/business/assistantDocumentSearch.ts';
import * as references from '../../src/lib/business/documentReferences.ts';
import * as links from '../../src/lib/business/documentContextLinks.ts';
import * as versionNavigation from '../../src/lib/business/documentVersionPulseNavigation.ts';
import * as generatedDocuments from '../../src/lib/business/commerceGeneratedDocuments.ts';
import * as numberFormats from '../../src/lib/p6-ui/formatters.ts';
import {readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const document='11111111-1111-4111-8111-111111111111';
const version='22222222-2222-4222-8222-222222222222';
const sibling='33333333-3333-4333-8333-333333333333';
const otherDocument='55555555-5555-4555-8555-555555555555';
const orgId='one-tenant';
const tenantId='44444444-4444-4444-8444-444444444444';
const documents=[{id:document,code:'Q-42',title:'Approved quote',status:'approved'}];
const versions=[{id:version,number:4,status:'ACTIVE',createdAt:'2026-11-01T11:00:00Z'},
 {id:sibling,number:3,status:'ACTIVE',createdAt:'2026-10-23T11:00:00Z'}];
const read=(path:string)=>readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
const compile=(path:string)=>ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const pulseCode=compile('src/components/platform/P6AssistantPreparation.tsx');
const historyCode=compile('src/components/p6/P6DocumentVersionHistory.tsx');

type Query={queryKey:readonly unknown[];enabled?:boolean;queryFn:(args:{signal:AbortSignal})=>Promise<unknown>};
type Result={data?:unknown;isSuccess?:boolean;isFetchedAfterMount?:boolean;isError?:boolean;error?:Error;isFetching?:boolean;isPlaceholderData?:boolean};
const complete=(data:unknown):Result=>({isSuccess:true,data});
const container=({title,children,action}:React.PropsWithChildren<{title?:string;action?:React.ReactNode}>)=>
 React.createElement('section',{'aria-label':title},children,action);
const link=({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children);

type QuestionInput={value:string;onChange:(event:{target:{value:string}})=>void};
type PaginationState={page:number;pages:number;count:number};
function renderPulse(href:string,language='EN',options:{allowed?:boolean;tenant?:string;catalogue?:Result;review?:Result;versions?:Result;fetch?:typeof fetch;draftState?:unknown[]}={}){
 const address=new URL(href,'https://test.invalid');
 const captured:Query[]=[];
 let question:QuestionInput|undefined;
 let pagination:PaginationState|undefined;
 let stateIndex=0;
 const fallback=createRequire(import.meta.url);
 const deps:Record<string,unknown>={
  'next/link':{default:link},'next/navigation':{useSearchParams:()=>address.searchParams},
  '@tanstack/react-query':{useQuery:(query:Query)=>{
   captured.push(query);
   if(query.queryKey[0]==='assistant-document-search')return options.catalogue??complete(search.assistantDocumentSearch(documents,'Q-42',document));
   if(query.queryKey[0]==='assistant-document-review')return options.review??{};
   if(query.queryKey[0]==='document-versions')return options.versions??complete(versions);
   return {};
  },useMutation:()=>assert.fail('The document workflow must not run an inference mutation')},
  '@/components/p6/P6Primitives':{P6Button:'button',P6CoverageNotice:container,P6PropertyGrid:()=>null},
  '@/components/hr/HrReferenceUi':{HrSectionCard:container},
  '@/components/p6/P6TableToolbar':{P6Pagination:(props:PaginationState)=>{pagination=props;return null;}},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>)=>[readWorkspaceQuery(address.searchParams,defaults),()=>{}]},
  '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:tenantId,slug:options.tenant??orgId},allowedModules:options.allowed===false?[]:['documents']})},
  '@/lib/business/assistantPreparationContext':sourceContext,'@/lib/business/assistantTopics':topics,
  '@/lib/business/assistantProjectFacts':project,'@/lib/business/assistantCommerceSource':commerce,'@/lib/business/assistantAuditSource':audit,
  '@/lib/business/documentReferences':references,'@/lib/business/documentContextLinks':links,
  '@/lib/business/assistantDocumentSearch':search,'@/lib/business/documentVersionPulseNavigation':versionNavigation,
  '@/lib/business/commerceGeneratedDocuments':generatedDocuments,
  '@/lib/p6-ui/formatters':numberFormats,
 };
 const draftState=options.draftState;
 if(draftState)deps.react={...React,useState:(initial:unknown)=>{
  const index=stateIndex++;
  if(!(index in draftState))draftState[index]=initial;
  return [draftState[index],(value:unknown)=>{draftState[index]=value;}];
 }};
 deps['react/jsx-runtime']={...jsxRuntime,jsx:(type:Parameters<typeof jsxRuntime.jsx>[0],props:object,key?:string)=>{
  if(type==='textarea')question=props as QuestionInput;
  return jsxRuntime.jsx(type,props,key);
 }};
 const load=(code:string)=>{
  const componentExports:Record<string,React.ComponentType<Record<string,unknown>>>={};
  new Function('require','exports','fetch',code)((id:string)=>deps[id]??(id.startsWith('@/')?{}:fallback(id)),componentExports,
   options.fetch??(()=>assert.fail('Unexpected fetch during render')));
  return componentExports;
 };
 const {P6DocumentVersionHistory}=load(historyCode);
 deps['@/components/p6/P6DocumentVersionHistory']={P6DocumentVersionHistory};
 const {P6AssistantPreparation}=load(pulseCode);
 const html=renderToStaticMarkup(React.createElement(P6AssistantPreparation,{orgId}));
 return {captured,html,P6DocumentVersionHistory,question,pagination};
}

test('a GED review version requires fresh queue and version reads and restores the exact filtered review after F5',async()=>{
 const filters={query:'Revue portefeuille',status:'review',owner:'missing'};
 const href=versionNavigation.documentReviewVersionPulseHref(orgId,document,version,filters);
 assert.ok(href);
 const queue=[
  {id:document,code:'Q-42',title:'Exact review record',status:'review',file:'private master reference'},
  {id:otherDocument,code:'Q-43',title:'Other accessible review record',status:'pending'},
 ];
 const requests:string[]=[];
 const fetcher:typeof fetch=async(input,init)=>{
  requests.push(String(input));
  assert.equal(init?.cache,'no-store');
  assert.equal(init?.credentials,'same-origin');
  assert.equal(init?.method,undefined);
  if(String(input)===`/api/organizations/${orgId}/documents/review-queue`)return Response.json({documents:queue});
  assert.equal(String(input),references.documentVersionRequestPath(tenantId,document,'catalogue'));
  return Response.json({versions});
 };
 const initial=renderPulse(href,'EN',{fetch:fetcher});
 assert.equal(initial.captured.some(query=>query.queryKey[0]==='document-versions'),false);
 const queueRead=initial.captured.find(query=>query.queryKey[0]==='assistant-document-review');
 assert.ok(queueRead?.enabled);
 const signal=new AbortController().signal;
 const review={...complete(await queueRead.queryFn({signal})),isFetchedAfterMount:true};
 const selected=renderPulse(href,'FR',{review,fetch:fetcher});
 assert.match(selected.html,/Exact review record/);
 assert.match(selected.html,/Version source confirmée/);
 assert.match(selected.html,/>Version 4<\/span>/);
 assert.doesNotMatch(selected.html,/Other accessible review record|>Version 3<\/span>|private master reference/);
 const versionsRead=selected.captured.find(query=>query.queryKey[0]==='document-versions');
 assert.ok(versionsRead);
 assert.deepEqual(versionsRead.queryKey,['document-versions',tenantId,'catalogue',document]);
 assert.deepEqual(await versionsRead.queryFn({signal}),versions);
 assert.deepEqual(requests,[`/api/organizations/${orgId}/documents/review-queue`,references.documentVersionRequestPath(tenantId,document,'catalogue')]);
 const back=versionNavigation.pulseDocumentReviewVersionReturnHref(orgId,document,version,filters);
 assert.ok(back&&selected.html.includes(back.replaceAll('&','&amp;')));
 const params=new URL(back,'https://test.invalid').searchParams;
 assert.deepEqual(Object.fromEntries(params),{ged_view:'review',ged_origin:'pulse-review',ged_document:document,ged_pulse_review_document:document,
  ged_review_q:filters.query,ged_review_status:filters.status,ged_review_owner:filters.owner,ged_version:version});
 assert.equal(links.readDocumentCatalogueVersion(params).id,version);
 assert.match(renderPulse(href,'EN',{review}).html,/Back to the version in the review queue/);
 for(const blocked of [
  renderPulse(href,'EN',{review:{...review,isFetching:true}}),renderPulse(href,'EN',{review:{...review,isFetchedAfterMount:false}}),
  renderPulse(href,'EN',{review:{...review,data:[queue[1]]}}),
  renderPulse(href,'EN',{review:{...review,data:[queue[0],queue[0]]}}),
  renderPulse(href,'EN',{review,tenant:'foreign'}),renderPulse(href,'EN',{review,allowed:false}),
  renderPulse(href+`&assistant_search_document=${otherDocument}`,'EN',{review}),
  renderPulse(href+`&assistant_review_version=${sibling}`,'EN',{review}),
 ]){
  assert.equal(blocked.captured.some(query=>query.queryKey[0]==='document-versions'),false);
  assert.doesNotMatch(blocked.html,/Confirmed source version|ged_version=/);
 }
 const denied=renderPulse(href,'EN',{review,versions:{isError:true,error:Error('forbidden')}});
 assert.match(denied.html,/You do not have access to this document version history/);
 assert.doesNotMatch(denied.html,/Confirmed source version|ged_document=|ged_version=/);
 assert.doesNotMatch(renderPulse(href,'FR',{review,versions:complete([versions[1]])}).html,/Version source confirmée|ged_version=/);
});

test('the fresh document and version reads show distinct levels and return to the exact selected version',async()=>{
 const href=versionNavigation.documentVersionPulseHref(orgId,'Q-42',document,version);
 assert.ok(href);
 const expected=`/${orgId}/documents/bibliotheque?ged_document=${document}&ged_q=Q-42&ged_origin=pulse-search&ged_pulse_q=Q-42&ged_pulse_search_document=${document}&ged_version=${version}&ged_pulse_version=${version}`;
 const fetcher:typeof fetch=async(input,init)=>{
  const url=String(input);
  assert.equal(init?.cache,'no-store');
  assert.equal(init?.credentials,'same-origin');
  assert.equal(init?.method,undefined);
  if(url===`/api/organizations/${orgId}/documents/catalog`)return Response.json({rows:documents});
  assert.equal(url,references.documentVersionRequestPath(tenantId,document,'catalogue'));
  return Response.json({versions});
 };
 const rendered=renderPulse(href,'EN',{fetch:fetcher});
 assert.match(rendered.html,/Approved quote/);
 assert.match(rendered.html,/Confirmed source version/);
 assert.match(rendered.html,/>Version 4<\/span>/);
 assert.doesNotMatch(rendered.html,/>Version 3<\/span>/);
 assert.match(rendered.html,/This read does not include file contents/);
 assert.ok(rendered.html.includes(expected.replaceAll('&','&amp;')));
 const catalogueRead=rendered.captured.find(query=>query.queryKey[0]==='assistant-document-search');
 const versionsRead=rendered.captured.find(query=>query.queryKey[0]==='document-versions');
 assert.ok(catalogueRead?.enabled&&versionsRead);
 assert.deepEqual(versionsRead.queryKey,['document-versions',tenantId,'catalogue',document]);
 const signal=new AbortController().signal;
 assert.deepEqual(await catalogueRead.queryFn({signal}),search.assistantDocumentSearch(documents,'Q-42',document));
 assert.deepEqual(await versionsRead.queryFn({signal}),versions);
 const returnUrl=new URL(expected,'https://test.invalid');
 assert.equal(links.readDocumentCatalogueVersion(returnUrl.searchParams).id,version);
 const returnToPulse=links.readDocumentPulseReturn(orgId,returnUrl.searchParams,false);
 const selectionProps={orgId,documentId:document,selectedVersionId:version,onSelectVersion:()=>{},
  renderVerifiedSelection:(row:{id:string})=>React.createElement(link,{href:versionNavigation.documentPulseVersionContinuation(returnToPulse,returnUrl.searchParams,document,row.id)??''},'Pulse')};
 const history=renderToStaticMarkup(React.createElement(rendered.P6DocumentVersionHistory,selectionProps));
 assert.match(history,/aria-label="Open exact version 4" aria-pressed="true"/);
 assert.match(history,/aria-label="Open exact version 3" aria-pressed="false"/);
 assert.ok(history.includes(href.replaceAll('&','&amp;')));
 const refusedHistory=renderPulse(href,'EN',{versions:{isError:true,error:new Error('forbidden')}}).P6DocumentVersionHistory;
 assert.doesNotMatch(renderToStaticMarkup(React.createElement(refusedHistory,selectionProps)),/assistant_search_version=/);
 const docOnly=renderPulse(links.documentPulseSearchHref(orgId,'Q-42',1,document),'FR');
 assert.match(docOnly.html,/Approved quote/);
 assert.doesNotMatch(docOnly.html,/Version source confirmée/);
 assert.equal(docOnly.captured.some(query=>query.queryKey[0]==='document-versions'),false);
});

test('a renamed source survives a fresh paginated search without appearing in the results or exposing a private file',async()=>{
 const renamed={...documents[0],code:'REF-101',title:'Renamed approved quote',download_url:'private-stored-file'};
 const matches=Array.from({length:21},(_,index)=>({
  id:`66666666-6666-4666-8666-${String(index+1).padStart(12,'0')}`,code:`Q-42-${index+1}`,title:`Catalogue hit ${index+1}`,
 }));
 const freshRows=[renamed,...matches];
 const pagedHref=`${links.documentPulseSearchHref(orgId,'Q-42',2,document)}&assistant_search_version=${version}`;
 const fetcher:typeof fetch=async(input,init)=>{
  assert.equal(init?.cache,'no-store');
  assert.equal(init?.credentials,'same-origin');
  if(String(input)===`/api/organizations/${orgId}/documents/catalog`)return Response.json({rows:freshRows});
  assert.equal(String(input),references.documentVersionRequestPath(tenantId,document,'catalogue'));
  return Response.json({versions});
 };
 const snapshot=renderPulse(pagedHref,'EN',{fetch:fetcher});
 const catalogueRead=snapshot.captured.find(query=>query.queryKey[0]==='assistant-document-search');
 assert.ok(catalogueRead?.enabled);
 const signal=new AbortController().signal;
 const catalogue=complete(await catalogueRead.queryFn({signal}));
 const exact=renderPulse(pagedHref,'EN',{catalogue,fetch:fetcher});
 assert.match(exact.html,/This accessible record no longer matches the current search/);
 assert.match(exact.html,/Renamed approved quote/);
 assert.match(exact.html,/21 accessible record\(s\) found/);
 assert.match(exact.html,/Catalogue hit 21/);
 assert.doesNotMatch(exact.html,/>Q-42-20 · Catalogue hit 20<|private-stored-file/);
 assert.deepEqual(exact.pagination&&{count:exact.pagination.count,page:exact.pagination.page,pages:exact.pagination.pages},
  {count:21,page:1,pages:2});
 const versionsRead=exact.captured.find(query=>query.queryKey[0]==='document-versions');
 assert.ok(versionsRead);
 assert.deepEqual(versionsRead.queryKey,['document-versions',tenantId,'catalogue',document]);
 assert.deepEqual(await versionsRead.queryFn({signal}),versions);
 assert.match(exact.html,/Confirmed source version/);
 const back=versionNavigation.pulseDocumentVersionReturnHref(orgId,document,version,'Q-42',2);
 assert.ok(back&&exact.html.includes(back.replaceAll('&','&amp;')));
 const backParams=new URL(back,'https://test.invalid').searchParams;
 const backToPulse=links.readDocumentPulseReturn(orgId,backParams,false);
 assert.equal(versionNavigation.documentPulseVersionContinuation(backToPulse,backParams,document,version),pagedHref);
 backParams.set('ged_version',sibling);
 const changedVersion=versionNavigation.documentPulseVersionSearchLink(backToPulse,backParams,document,sibling);
 assert.ok(changedVersion);
 assert.equal(changedVersion.resume,false);
 const changed=renderPulse(changedVersion.href,'FR',{catalogue,fetch:fetcher});
 assert.match(changed.html,/Cette fiche accessible ne correspond plus à la recherche courante/);
 assert.match(changed.html,/>Version 3<\/span>/);
 assert.doesNotMatch(changed.html,/>Version 4<\/span>/);
 assert.equal(changed.pagination?.page,1);
 const siblingBack=versionNavigation.pulseDocumentVersionReturnHref(orgId,document,sibling,'Q-42',2);
 assert.ok(siblingBack&&changed.html.includes(siblingBack.replaceAll('&','&amp;')));
 const denied=renderPulse(pagedHref,'FR',{catalogue,versions:{isError:true,error:new Error('forbidden')}});
 assert.match(denied.html,/Cette fiche accessible ne correspond plus à la recherche courante/);
 assert.match(denied.html,/Renamed approved quote/);
 assert.doesNotMatch(denied.html,new RegExp(`Version source confirmée|ged_version=|ged_document=${document}`));
 const duplicate=renderPulse(pagedHref,'EN',{catalogue:complete(search.assistantDocumentSearch([...freshRows,renamed],'Q-42',document))});
 assert.match(duplicate.html,/The original record could not be confirmed in the accessible catalogue/);
 assert.doesNotMatch(duplicate.html,/Renamed approved quote|ged_version=/);
 assert.equal(duplicate.captured.some(query=>query.queryKey[0]==='document-versions'),false);
});

test('foreign tenant, unloaded catalogue and ambiguous selections cannot request versions; version denial never returns a file or sibling',async()=>{
 const href=versionNavigation.documentVersionPulseHref(orgId,'Q-42',document,version);
 assert.ok(href);
 for(const render of [renderPulse(href,'FR',{tenant:'foreign'}),renderPulse(href,'FR',{allowed:false}),
  renderPulse(href,'FR',{catalogue:{...complete(search.assistantDocumentSearch(documents,'Q-42',document)),isFetching:true}}),
  renderPulse(href,'FR',{catalogue:complete({rows:[],total:0})}),renderPulse(href+`&assistant_search_version=${sibling}`,'FR')]){
   assert.equal(render.captured.some(query=>query.queryKey[0]==='document-versions'),false);
   assert.doesNotMatch(render.html,/Retour à la version dans la GED|ged_version=/);
 }
 const denied=renderPulse(href,'EN',{versions:{isError:true,error:new Error('forbidden')},fetch:async()=>new Response(null,{status:403})});
 assert.match(denied.html,/You do not have access to this document version history/);
 assert.doesNotMatch(denied.html,/Confirmed source version|ged_document=|ged_version=/);
 const query=denied.captured.find(item=>item.queryKey[0]==='document-versions');
 assert.ok(query);
 await assert.rejects(query.queryFn({signal:new AbortController().signal}),/forbidden/);
 for(const data of [[versions[1]],[versions[0],versions[0]]]){
  const missing=renderPulse(href,'FR',{versions:complete(data)}).html;
  assert.match(missing,/La version demandée n’est pas accessible/);
  assert.doesNotMatch(missing,/Version source confirmée|ged_version=/);
 }
 const page=read('src/components/platform/DocumentToolsPage.tsx');
 assert.match(page,/canOpenVersionInPulse=mode==='library'&&!isReview&&catalogueSelectionReady/);
 assert.match(page,/renderVerifiedSelection=\{version=>\{[\s\S]*const pulseHref=canOpenVersionInPulse&&pulseSourceQuery\?/);
 assert.match(page,/documentVersionPulseHref\(orgId,pulseSourceQuery,String\(selected.id\),version.id\)/);
 assert.match(page,/documentPulseVersionSearchLink\(pulseReturnHref,searchParams,String\(selected.id\),version.id\)/);
 assert.match(page,/searchLink\?\.resume\?versionCopy\.resume:versionCopy\.open/);
 assert.match(page,/\{contextReturn&&\(!versionAddressPresent\|\|!pulseReturn\)&&<Link/);
});

test('Pulse keeps a question draft attached to its exact GED record and version through navigation',()=>{
 const first=versionNavigation.documentVersionPulseHref(orgId,'Q-42',document,version);
 const anotherVersion=versionNavigation.documentVersionPulseHref(orgId,'Q-42',document,sibling);
 const anotherDocument=versionNavigation.documentVersionPulseHref(orgId,'Q-42',otherDocument,version);
 assert.ok(first&&anotherVersion&&anotherDocument);
 const draft='Which change was approved on this specific version?';
 const draftState:unknown[]=[];
 const opened=renderPulse(first,'EN',{draftState});
 assert.ok(opened.question);
 assert.match(opened.html,/Your question remains a local draft and is never sent to an analysis engine/);
 opened.question.onChange({target:{value:draft}});
 assert.equal(renderPulse(first,'EN',{draftState}).question?.value,draft);
 const versionChanged=renderPulse(anotherVersion,'EN',{draftState});
 assert.ok(versionChanged.question);
 assert.notEqual(versionChanged.question.value,draft);
 assert.match(versionChanged.html,/>Version 3<\/span>/);
 const newCatalogue=search.assistantDocumentSearch([...documents,{...documents[0],id:otherDocument}], 'Q-42',otherDocument);
 const documentChanged=renderPulse(anotherDocument,'FR',{draftState,catalogue:complete(newCatalogue)});
 assert.ok(documentChanged.question);
 assert.notEqual(documentChanged.question.value,draft);
 assert.match(documentChanged.html,/brouillon local et aucun moteur d’analyse ne la reçoit/);
 assert.equal(renderPulse(first,'EN',{draftState}).question?.value,draft);
 const reload=renderPulse(first,'EN',{draftState:[]});
 assert.notEqual(reload.question?.value,draft);
 assert.match(reload.html,/Confirmed source version|ged_version=/);
 const denied=renderPulse(first,'EN',{draftState,allowed:false});
 assert.equal(denied.question,undefined);
 assert.doesNotMatch(denied.html,/Which change was approved|ged_version=/);
 assert.equal(denied.captured.some(query=>query.queryKey[0]==='document-versions'),false);
});
