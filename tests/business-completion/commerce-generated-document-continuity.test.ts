import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React, {type ReactNode} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as documents from '../../src/lib/business/commerceGeneratedDocuments.ts';
import * as continuity from '../../src/lib/business/commerceContinuity.ts';
import * as costing from '../../src/lib/business/costing.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';

const org='one-tenant';
const quote='00000000-0000-4000-8000-000000000001';
const order='00000000-0000-4000-8000-000000000002';
const orderVersion='00000000-0000-4000-8000-000000000003';
const version='00000000-0000-4000-8000-000000000004';
const documentId='00000000-0000-4000-8000-000000000005';
const otherDocument='00000000-0000-4000-8000-000000000006';
const requestId='00000000-0000-4000-8000-000000000007';
const otherVersion='00000000-0000-4000-8000-000000000008';
const row={id:documentId,kind:'CLIENT_PROPOSAL',costingVersionId:version,generatedAt:'2026-01-01T10:00:00Z',classification:'CLIENT'};
const read=(file:string)=>readFileSync(new URL(`../../${file}`,import.meta.url),'utf8');

test('the exact stored PDF from an authorized quote version opens its fiche and restores order and costing cursors',()=>{
 const start=continuity.commerceOrderQuoteHref(org,quote,order,orderVersion,20,version);
 assert.ok(start);
 const fromOrder=new URL(start,'https://example.test').searchParams;
 const stored=documents.costingGeneratedDocuments([row,{...row,id:otherDocument,costingVersionId:otherVersion}],version);
 assert.deepEqual(stored,[row]);
 const href=documents.commerceGeneratedCatalogueHref(org,stored[0].id,quote,version,fromOrder);
 assert.ok(href);
 const fiche=new URL(href,'https://example.test');
 assert.equal(fiche.pathname,`/${org}/documents/bibliotheque`);
 assert.equal(fiche.searchParams.get('ged_document'),documentId);
 assert.equal(fiche.searchParams.has('ged_version'),false);
 const catalogueRow={id:documentId,module_key:'commerce',category:'lot6b_generated'};
 assert.equal(documents.commerceGeneratedCatalogueReturnHref(org,catalogueRow,fiche.searchParams),`${start}&costingDocumentId=${documentId}`);
 assert.equal(documents.commerceGeneratedCatalogueReturnHref(org,{...catalogueRow,id:otherDocument},fiche.searchParams),null);
 assert.equal(documents.commerceGeneratedCatalogueReturnHref(org,{...catalogueRow,module_key:'quality'},fiche.searchParams),null);
 fiche.searchParams.append('ged_commerce_order',order);
 assert.equal(documents.commerceGeneratedCatalogueReturnHref(org,catalogueRow,fiche.searchParams),null);
 assert.deepEqual(documents.costingGeneratedDocuments([row,row,{...row,id:otherDocument,classification:'INTERNAL'}],version),[]);
});

const compiled=ts.transpileModule(read('src/components/p6/P6CostingSheet.tsx'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
}).outputText;

function renderSource(language:'FR'|'EN',search:URLSearchParams,result:{data:unknown;isSuccess:boolean;isFetching?:boolean;isPlaceholderData?:boolean}) {
 const fallback=createRequire(import.meta.url);
 const dependencies:Record<string,unknown>={
  'next/link':{default:({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
  'next/navigation':{useSearchParams:()=>search},
  '@tanstack/react-query':{useQuery:({queryKey}:{queryKey:string[]})=>queryKey.includes('source')?result:{},useQueryClient:()=>({})},
  '@/lib/business/costing':costing,
  '@/lib/business/commerceContinuity':continuity,
  '@/lib/business/commerceGeneratedDocuments':documents,
  '@/lib/p6-ui/formatters':formatters,
  './P6DataTable':{P6DataTable:()=>null},
  './p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  './P6GeneratedDocumentButton':{P6GeneratedDocumentButton:({documentId,catalogueHref}:{documentId:string;catalogueHref:string})=>React.createElement('a',{href:catalogueHref},documentId)},
  './P6Primitives':{
   P6Button:'button',
   P6Drawer:({title,subtitle,actions,children}:React.PropsWithChildren<{title:string;subtitle?:string;actions?:ReactNode}>)=>React.createElement('section',null,title,subtitle,actions,children),
   P6EmptyState:({title,description}:{title:string;description:string})=>React.createElement('p',null,title,' ',description),
  },
 };
 const exports:{P6CostingSheet?:React.ComponentType<Record<string,unknown>>}={};
 new Function('require','exports',compiled)((id:string)=>dependencies[id]??(id.startsWith('.')||id.startsWith('@/')?{}:fallback(id)),exports);
 assert.ok(exports.P6CostingSheet);
 return renderToStaticMarkup(React.createElement(exports.P6CostingSheet,{orgId:org,quoteId:quote,sourceVersionId:version}));
}

test('the active source drawer renders localized PDF links and precise absent, denied and loading states',()=>{
 const source={quote:{id:quote,reference:'QU-135'},versions:[{id:version,version:2,quote_version:1,lines:[],scope:'Exact scope'}],generatedDocuments:[row]};
 const start=continuity.commerceOrderQuoteHref(org,quote,order,orderVersion,20,version);
 assert.ok(start);
 const search=new URL(start,'https://example.test').searchParams;
 const html=renderSource('EN',search,{data:source,isSuccess:true});
 assert.match(html,/Documents stored in the catalogue/);
 assert.match(html,/Return to the order version/);
 assert.match(html,new RegExp(`ged_document=${documentId}`));
 assert.doesNotMatch(html,/ged_version=/);
 const empty=renderSource('FR',search,{data:{...source,generatedDocuments:[]},isSuccess:true});
 assert.match(empty,/Aucun document généré accessible pour cette version/);
 assert.doesNotMatch(empty,/ged_document=/);
 search.set('costingDocumentId',otherDocument);
 const denied=renderSource('EN',search,{data:source,isSuccess:true});
 assert.match(denied,/Source version unavailable/);
 assert.doesNotMatch(denied,/Exact scope|QU-135|ged_document=|Browse quote versions|Return to the order version/);
 search.set('costingDocumentId',documentId);
 const direct=renderSource('EN',search,{data:source,isSuccess:true});
 assert.match(direct,new RegExp(`ged_document=${documentId}`));
 const loading=renderSource('EN',search,{data:source,isSuccess:true,isFetching:true});
 assert.match(loading,/Reading the source version/);
 assert.doesNotMatch(loading,/QU-135|ged_document=/);
 const placeholder=renderSource('EN',search,{data:source,isSuccess:true,isPlaceholderData:true});
 assert.match(placeholder,/Source version unavailable/);
 assert.doesNotMatch(placeholder,/QU-135|ged_document=|Return to the order version/);
 const ged=read('src/components/platform/DocumentToolsPage.tsx');
 assert.match(ged,/commerceReturnCandidate=mode==='library'&&!isReview&&selected&&catalogueSelectionReady&&allowedModules.includes\('commerce'\)&&allowedModules.includes\('documents'\)/);
 assert.match(ged,/queryFn:\(\{signal\}\)=>confirmCommerceGeneratedCatalogueReturn\(orgId,commerceReturnCandidate\?\?'',signal\)/);
 assert.match(ged,/commerceReturnHref=commerceReturnCandidate&&commerceReturnQuery.isSuccess&&!commerceReturnQuery.isFetching&&!commerceReturnQuery.isPlaceholderData/);
 assert.match(ged,/\{commerceReturn\}.*\{pulseSourceHref&&/);
 const registry=read('src/components/p6/P6CommercialDocuments.tsx');
 assert.match(registry,/openCostingSheet=.*updateContext\(\{costingQuoteId,costingVersionId:'',costingDocumentId:''/);
 assert.match(registry,/closeCostingSheet=.*updateContext\(\{costingQuoteId:'',costingVersionId:'',costingDocumentId:''/);
 assert.match(registry,/onClearSourceVersion=\{\(\)=>updateContext\(\{costingVersionId:'',costingDocumentId:''\}\)\}/);
});

test('GED offers the return to a stored costing PDF only after the authorized quote projection confirms its exact source',async()=>{
 const fromOrder=continuity.commerceOrderQuoteHref(org,quote,order,orderVersion,20,version);
 assert.ok(fromOrder);
 const outgoing=documents.commerceGeneratedCatalogueHref(org,documentId,quote,version,new URL(fromOrder,'http://localhost').searchParams);
 assert.ok(outgoing);
 const reloaded=new URL(outgoing,'http://localhost');
 const href=documents.commerceGeneratedCatalogueReturnHref(org,{id:documentId,module_key:'commerce',category:'lot6b_generated'},new URL(reloaded.href).searchParams);
 assert.ok(href);
 const controller=new AbortController();
 const exact={quote:{id:quote},generatedDocuments:[row],versions:[{id:otherVersion}]};
 assert.equal(await documents.confirmCommerceGeneratedCatalogueReturn(org,href,controller.signal,async(info,init)=>{
  const url=new URL(String(info),'http://localhost');
  assert.equal(url.pathname,`/api/organizations/${org}/business`);
  assert.deepEqual(Object.fromEntries(url.searchParams),{module:'commerce',costingQuote:quote,offset:'0'});
  assert.equal(init?.cache,'no-store');
  assert.equal(init?.credentials,'same-origin');
  assert.ok(init?.signal);
  return Response.json(exact);
 }),`${fromOrder}&costingDocumentId=${documentId}`);
 for(const result of [
  {...exact,quote:{id:order}},
  {...exact,generatedDocuments:[]},
  {...exact,generatedDocuments:[{...row,costingVersionId:otherVersion}]},
  {...exact,generatedDocuments:[{...row,classification:'INTERNAL'}]},
  {...exact,generatedDocuments:[row,row]},
 ])await assert.rejects(documents.confirmCommerceGeneratedCatalogueReturn(org,href,controller.signal,async()=>Response.json(result)),/COSTING_DOCUMENT_SOURCE_UNAVAILABLE/);
 await assert.rejects(documents.confirmCommerceGeneratedCatalogueReturn(org,href,controller.signal,async()=>new Response(null,{status:403})),/COSTING_DOCUMENT_SOURCE_UNAVAILABLE/);
 await assert.rejects(documents.confirmCommerceGeneratedCatalogueReturn('other-organization',href,controller.signal,async()=>assert.fail('Wrong tenant cannot be read')),/COSTING_DOCUMENT_SOURCE_UNAVAILABLE/);
 await assert.rejects(documents.confirmCommerceGeneratedCatalogueReturn(org,href,controller.signal,async()=>{
  controller.abort();return Response.json(exact);
 }),{name:'AbortError'});
});

const pdf=(id=documentId)=>new Response('%PDF-1.7',{headers:{'Content-Type':'application/pdf','X-Document-Id':id}});

test('the PDF client uses the requested exact GET or governed POST and closes on denial, wrong content and a mismatched file',async()=>{
 const base={orgId:org,language:'EN',kind:'CLIENT_PROPOSAL' as const};
 const result=await documents.requestCommercialGeneratedPdf({...base,documentId},async(input,init)=>{
  assert.equal(input,`/api/organizations/${org}/generated-documents?documentId=${documentId}`);
  assert.deepEqual(init,{cache:'no-store'});
  return pdf();
 });
 assert.equal(await result.blob.text(),'%PDF-1.7');
 assert.equal(result.fileName,`p6one-client_proposal-${documentId}.pdf`);
 await documents.requestCommercialGeneratedPdf({...base,costingId:version,requestId},async(input,init)=>{
  assert.equal(input,`/api/organizations/${org}/generated-documents`);
  assert.equal(init?.method,'POST');
  assert.deepEqual(JSON.parse(String(init?.body)),{costingId:version,kind:'CLIENT_PROPOSAL',requestId,reason:'Génération proposition client'});
  return pdf();
 });
 await assert.rejects(documents.requestCommercialGeneratedPdf({...base,costingId:version,requestId},async()=>new Response('denied',{status:403})),/document is unauthorized/);
 await assert.rejects(documents.requestCommercialGeneratedPdf({...base,documentId},async()=>pdf(otherDocument)),/requested PDF is unavailable/);
 await assert.rejects(documents.requestCommercialGeneratedPdf({...base,documentId},async()=>new Response('<html/>',{headers:{'Content-Type':'text/html','X-Document-Id':documentId}})),/requested PDF is unavailable/);
});

test('the mounted Commerce PDF control downloads once in the active scope and drops delayed bytes after leaving it',async()=>{
 const source=read('src/components/p6/P6GeneratedDocumentButton.tsx');
 const script=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(script.diagnostics?.length,0);
 const fallback=createRequire(import.meta.url);
 type ActionProps={orgId:string;kind:documents.CommercialGeneratedDocumentKind;documentId?:string;costingId?:string};
 type ButtonProps={loading:boolean;onClick:()=>Promise<void>;children:ReactNode};
 let signal:AbortSignal|undefined;
 let complete:(response:Response)=>void=()=>assert.fail('No pending request');
 let requests=0;
 const downloadNames:string[]=[];
 const fetcher:typeof fetch=async(input,options)=>{
  requests++;
  signal=options?.signal??undefined;
  assert.ok(signal);
  assert.match(String(input),/\/generated-documents\?documentId=00000000-0000-4000-8000-000000000005$/);
  assert.equal(options?.cache,'no-store');
  return new Promise(resolve=>{complete=resolve;});
 };
 let language:'FR'|'EN'='EN';
 let layoutCleanup:(()=>void)|undefined;
 let refIndex=0;
 let stateIndex=0;
 let states:unknown[]=[];
 let refs:{current:unknown}[]=[];
 const buttonSymbol=Symbol('P6Button');
 const runtime={
  useLayoutEffect:(effect:()=>()=>void)=>{layoutCleanup=effect();},
  useRef:(current:unknown)=>refs[refIndex++]??(refs[refIndex-1]={current}),
  useState:(initial:unknown)=>{
   const index=stateIndex++;
   if(!(index in states))states[index]=initial;
   return [states[index],(value:unknown)=>{states[index]=value;}];
  },
 };
 const deps:Record<string,unknown>={
  react:runtime,
  'next/link':{default:()=>null},
  '@/lib/business/documentReferences':{documentCataloguePath:()=>'/documents'},
  '@/lib/business/commerceGeneratedDocuments':{...documents,requestCommercialGeneratedPdf:(options:Parameters<typeof documents.requestCommercialGeneratedPdf>[0])=>documents.requestCommercialGeneratedPdf(options,fetcher)},
  '@/components/golden/GoldenPage':{},'./P6Primitives':{P6Button:buttonSymbol},
  './p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
 };
 const exported={} as {P6GeneratedDocumentButton:(props:ActionProps)=>React.ReactElement<ActionProps>};
 const document={createElement:(tag:string)=>{
  assert.equal(tag,'a');
  return {href:'',download:'',click(){downloadNames.push(this.download);}};
 }};
 new Function('require','exports','document','setTimeout',script.outputText)((id:string)=>deps[id]??fallback(id),exported,document,(cleanup:()=>void)=>cleanup());
 const props:ActionProps={orgId:org,kind:'CLIENT_PROPOSAL',documentId};
 const element=exported.P6GeneratedDocumentButton(props);
 for(const changed of [{orgId:'other-tenant'},{documentId:otherDocument},{kind:'TECHNICAL_SHEET' as const},{costingId:otherVersion}]){
  assert.notEqual(element.key,exported.P6GeneratedDocumentButton({...props,...changed}).key);
 }
 function renderAction(){
  refIndex=0;
  stateIndex=0;
  const action=element.type as (props:ActionProps)=>React.ReactElement<{children:React.ReactElement<ButtonProps>[]}>;
  return action(element.props).props.children;
 }
 const english=renderAction();
 assert.equal(english[0].type,buttonSymbol);
 assert.equal(english[0].props.children,'Download · Client proposal PDF');
 const pending=english[0].props.onClick();
 await english[0].props.onClick();
 assert.equal(requests,1);
 assert.equal(renderAction()[0].props.loading,true);
 complete(pdf());
 await pending;
 assert.deepEqual(downloadNames,[`p6one-client_proposal-${documentId}.pdf`]);
 assert.equal(renderAction()[0].props.loading,false);

 language='FR';
 const french=renderAction();
 assert.equal(french[0].props.children,'Télécharger · Proposition client PDF');
 const denied=french[0].props.onClick();
 complete(new Response(null,{status:403}));
 await denied;
 assert.equal(renderAction()[2].props.children,'Le document n’est pas autorisé ou la session a expiré.');
 assert.equal(downloadNames.length,1);

 const leaving=renderAction()[0].props.onClick();
 assert.equal(signal?.aborted,false);
 assert.ok(layoutCleanup);
 layoutCleanup();
 assert.equal(signal?.aborted,true);
 complete(pdf());
 await leaving;
 assert.equal(downloadNames.length,1);
 states=[];
 refs=[];
 assert.equal(renderAction()[0].props.loading,false);
});
