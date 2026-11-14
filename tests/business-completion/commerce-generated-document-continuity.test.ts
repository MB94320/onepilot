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
 assert.match(ged,/commerceReturnHref=mode==='library'&&!isReview&&selected&&catalogueSelectionReady/);
 assert.match(ged,/\{commerceReturn\}.*\{pulseSourceHref&&/);
 const registry=read('src/components/p6/P6CommercialDocuments.tsx');
 assert.match(registry,/openCostingSheet=.*updateContext\(\{costingQuoteId,costingVersionId:'',costingDocumentId:''/);
 assert.match(registry,/closeCostingSheet=.*updateContext\(\{costingQuoteId:'',costingVersionId:'',costingDocumentId:''/);
 assert.match(registry,/onClearSourceVersion=\{\(\)=>updateContext\(\{costingVersionId:'',costingDocumentId:''\}\)\}/);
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
