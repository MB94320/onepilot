import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {createRequire} from 'node:module';
import { test } from "node:test";
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as catalogueFilters from '../../src/components/platform/documentCatalogueFilters.ts';
import * as documentReferences from '../../src/lib/business/documentReferences.ts';
import * as contextLinks from '../../src/lib/business/documentContextLinks.ts';
import * as versionNavigation from '../../src/lib/business/documentVersionPulseNavigation.ts';
import * as financeContext from '../../src/lib/finance/documentNavigation.ts';
import * as toolsCopy from '../../src/components/platform/documentToolsCopy.ts';
import * as formats from '../../src/lib/p6-ui/formatters.ts';
import {normalizeSearch} from '../../src/lib/p6-ui/search.ts';
import * as workspaceQuery from '../../src/lib/p6-ui/workspaceQuery.ts';
import {documentReviewCatalogueRecord,documentReviewQueueScope} from '../../src/components/platform/documentCatalogueFilters.ts';
import type {DocumentReviewEntry} from '../../src/lib/business/documentReferences.ts';

const page = readFileSync("src/components/platform/DocumentToolsPage.tsx", "utf8");
const {readWorkspaceQuery,mergeWorkspaceQuery}=workspaceQuery;

test("review records reopen only from the authorized canonical catalogue", () => {
  const openReviewRecord = page.match(/function openReviewRecord\(row:DocumentReviewEntry\) \{[\s\S]*?\n  \}/)?.[0] ?? "";
  assert.match(page, /function openReviewRecord\(row:DocumentReviewEntry\)/);
  assert.match(openReviewRecord, /if\(!reviewSelectionReady\)\{setReviewOpenError\(reviewRecordLabels\.unavailable\);return;\}/);
  assert.match(openReviewRecord, /const document=documentReviewCatalogueRecord\(row\.id,reviewRows,selectionRows\)/);
  assert.match(openReviewRecord, /if\(!document\)\{setReviewOpenError\(reviewRecordLabels\.missing\);return;\}/);
  assert.match(openReviewRecord, /setSelected\(document\)/);
  assert.doesNotMatch(openReviewRecord, /ged_view|setColumnFilters|documentCatalogueScopeDefaults|setSelected\(row\)/);
});

test('review links accept only one matching catalogue and queue record with the same current status',()=>{
  const entry:DocumentReviewEntry={id:'b',code:'P-02',title:'Procedure',status:'review'};
  const other:DocumentReviewEntry={id:'a',code:'P-01',title:'Charter',status:'pending'};
  const catalogue=[{...entry,owner_name:'Owner'},{...other,owner_name:'Other'}];
  assert.deepEqual(documentReviewCatalogueRecord('b',[other,entry],catalogue),catalogue[0]);
  assert.equal(documentReviewCatalogueRecord('b',[other],catalogue),null);
  assert.equal(documentReviewCatalogueRecord('b',[entry,entry],catalogue),null);
  assert.equal(documentReviewCatalogueRecord('b',[entry],[catalogue[0],catalogue[0]]),null);
  assert.equal(documentReviewCatalogueRecord('b',[entry],[{...catalogue[0],status:'published'}]),null);
  assert.equal(documentReviewCatalogueRecord('b',[entry],[{...catalogue[0],status:'pending'}]),null);
  assert.equal(documentReviewCatalogueRecord('b',[other,entry],[catalogue[1]]),null);
  assert.equal(documentReviewCatalogueRecord('',[other,entry],catalogue),null);
  assert.deepEqual(documentReviewQueueScope([other,entry],'Charter','pending').rows,[other]);
  assert.deepEqual(documentReviewCatalogueRecord('b',[other,entry],catalogue),catalogue[0],
    'a view filter does not change review membership');
});

test('F5 deep links in review require settled current sources and the exact record',()=>{
  assert.match(page,/const requestedDocumentId=requestedDocumentValues\.length===1\?requestedDocumentValues\[0\]\.trim\(\):''/);
  assert.match(page,/const reviewReady=reviewQuery\.isSuccess&&!reviewQuery\.isFetching&&!reviewQuery\.isPlaceholderData/);
  assert.match(page,/const reviewSelectionReady=reviewReady&&catalogueSelectionReady/);
  assert.match(page,/reviewSelectionReady\?documentReviewCatalogueRecord\(requestedDocumentId,reviewRows,selectionRows\):null/);
  assert.match(page,/isReview\?reviewSelected:catalogueSelectionReady\?selectionRows\.find/);
  assert.match(page,/reviewSelectionRequested&&!selected/);
  assert.match(page,/La fiche ne figure plus dans la file de revue/);
  assert.match(page,/The record is no longer in the review queue/);
});

test("opening and closing a review record preserves the review URL, search and filters", () => {
  const selectRecord = page.match(/function setSelected\(row:DocumentToolsRow\|null\) \{[\s\S]*?\n  \}/)?.[0] ?? "";
  assert.match(selectRecord, /setWorkspace\(\{ged_document:row\?String\(row\.id\):"",ged_version:"",ged_compare_version:""\}\)/);
  assert.doesNotMatch(selectRecord, /ged_view|ged_q|setColumnFilters/);
  assert.match(page, /const backToList=isReview\?reviewCopy\.back:detailCopy\.backToResults/);
  assert.match(page, /onClick=\{\(\)=>setSelected\(null\)\}>\{backToList\}/);
  assert.match(page, /onClick=\{\(\)=>openReviewRecord\(row\)\}/);
  assert.match(page, /back:'Back to review queue'/);
  assert.match(page, /back:'Retour à la file de revue'/);
});

test("the review queue does not expose unrelated catalogue filters or fail silently", () => {
  const scope=page.slice(page.indexOf('    scope: isReview'),page.indexOf('    selector:'));
  const [review,catalogue]=scope.split('</div>) : catalogueReady');
  assert.match(review,/P6FilterBar search=\{workspace\.ged_review_q\}/);
  assert.doesNotMatch(review,/catalogueScopeRef|setModuleKey|setPhase|setFormat/);
  assert.match(catalogue,/<div ref=\{catalogueScopeRef\}><P6FilterBar/);
  assert.match(page, /reviewOpenError&&<div[^>]*>[\s\S]*?<p role="alert">\{reviewOpenError\}<\/p>[\s\S]*?refreshReviewSources/);
  assert.match(page, /The record could not be confirmed in both the authorized review queue and catalogue/);
  assert.match(page, /Impossible de confirmer la fiche dans la file de revue et le catalogue autorisés/);
});


test('the mounted GED review moves between authorized records, preserves filters and drops the previous version',()=>{
 const script=ts.transpileModule(page,{compilerOptions:{
  module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true,
 }}).outputText;
 const fallback=createRequire(import.meta.url);
 const orgId='asteria';
 const id=(suffix:number)=>'00000000-0000-4000-8000-'+String(suffix).padStart(12,'0');
 const version=id(51);
 const queue:DocumentReviewEntry[]=[
  {id:id(1),code:'GED-01',title:'Procédure Alpha',status:'review'},
  {id:id(2),code:'GED-02',title:'Procédure devenue incohérente',status:'review'},
  {id:id(3),code:'GED-03',title:'Procédure Beta',status:'review'},
  {id:id(4),code:'GED-04',title:'Procédure Gamma',status:'pending'},
 ];
 const catalogue=[queue[0],{...queue[1],status:'approved'},queue[2],queue[3]];
 const defaults={...documentReferences.documentCatalogueWorkspaceDefaults,...catalogueFilters.documentReviewScopeDefaults};
 const initial=new URLSearchParams({ged_view:'review',ged_review_q:'procédure',ged_review_status:'review',ged_q:'finance',
  ged_document:id(1),ged_version:version,ged_compare_version:id(52)});
 type Props={children?:React.ReactNode;action?:React.ReactNode;title?:React.ReactNode;description?:React.ReactNode};
 const section=({children,action,title,description}:Props)=>React.createElement('section',null,title,description,action,children);
 const link=({href,children}:{href:string;children:React.ReactNode})=>React.createElement('a',{href},children);
 function render(params:URLSearchParams,language='FR',flags:{tenant?:string;switching?:boolean;allowed?:boolean;stale?:boolean;versionConfirmed?:boolean}={}){
  const patches:Partial<typeof defaults>[]=[];
  const buttons=new Map<string,{disabled?:boolean;click:()=>void}>();
  let reviewEnabled=false;
  type VersionCursor={documentId:string;selectedVersionId:string|null};
  let versionRead:VersionCursor|null=null;
  const aliases:Record<string,unknown>={
   react:{...React,use:()=>({orgId})},
   '@tanstack/react-query':{useQueryClient:()=>({}),useQuery:({queryKey:[key],enabled}:{queryKey:string[];enabled?:boolean})=>{
    if(key==='document-tools')return {isSuccess:true,data:{rows:catalogue}};
    if(key==='document-review-queue'){reviewEnabled=Boolean(enabled);return {isSuccess:true,isFetching:flags.stale,data:queue};}
    return {isSuccess:true,data:false};
   }},
   'next/link':link,'next/navigation':{useSearchParams:()=>params},recharts:{},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:'tenant-a',slug:flags.tenant??orgId},
    allowedModules:flags.allowed===false?[]:['documents'],switching:flags.switching})},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(scope:typeof defaults)=>[readWorkspaceQuery(params,scope),(patch:Partial<typeof defaults>)=>patches.push(patch)]},
   '@/components/p6/P6Primitives':{
    P6PageShell:({children,composition}:Props&{composition:Record<string,React.ReactNode>})=>React.createElement('main',null,...Object.values(composition),children),
    P6PageHeader:section,P6KpiCard:section,P6KpiGrid:section,P6CoverageNotice:section,P6EmptyState:section,
    P6EntityCard:section,P6FilterBar:section,P6Drawer:section,P6PropertyGrid:section,
    P6Button:({children,onClick,disabled}:Props&{onClick?:()=>void;disabled?:boolean})=>{
     if(typeof children==='string'&&onClick)buttons.set(children,{disabled,click:onClick});
     return React.createElement('button',{type:'button',disabled},children);
    },
   },
   '@/components/golden/GoldenTable':{GoldenTable:section},
   '@/components/hr/HrReferenceUi':{HrSectionCard:section,HrStatusBadge:section},
   '@/components/projects/ProjectVisualActions':section,'@/components/ui/DataExportMenu':section,'@/components/ui/PageHelp':section,
   '@/components/p6/P6ExportPolicy':{P6ExportPolicyProvider:section},'@/components/p6/P6ColumnFilter':{P6ColumnFilter:section},
   '@/components/p6/P6ViewSwitcher':{P6ViewSwitcher:section},'@/components/p6/P6LocalSectionSelect':{P6WorkflowSelector:section},
   '@/components/p6/P6SemanticBadge':{P6SemanticBadge:section},
   '@/components/p6/P6DocumentVersionHistory':{P6DocumentVersionHistory:(props:VersionCursor&{renderVerifiedSelection:(row:documentReferences.DocumentVersionRead)=>React.ReactNode})=>{
    versionRead={documentId:props.documentId,selectedVersionId:props.selectedVersionId};
    const selection=flags.versionConfirmed&&props.selectedVersionId?props.renderVerifiedSelection({
     id:props.selectedVersionId,number:1,status:'ACTIVE',createdAt:'2026-11-12T00:00:00Z',
    }):null;
    return React.createElement('div',{id:'version-history'},selection);
   }},
   '@/lib/supabase/client':{createClient:()=>({})},
   '@/lib/p6-ui/domainLabels':{domainLabel:(value:string)=>value},'@/lib/p6-ui/search':{normalizeSearch},'@/lib/p6-ui/workspaceQuery':workspaceQuery,
   '@/lib/p6-ui/formatters':formats,'@/lib/business/documentReferences':documentReferences,'@/lib/business/documentContextLinks':contextLinks,
   '@/lib/business/documentVersionPulseNavigation':versionNavigation,'@/lib/finance/documentNavigation':financeContext,
   './documentCatalogueFilters':catalogueFilters,'@/components/platform/documentToolsCopy':toolsCopy,
  };
  const exports={} as {default:React.ComponentType<{params:Promise<{orgId:string}>;mode:string}>};
  new Function('require','exports',script)((key:string)=>aliases[key]??(key.startsWith('@/')||key.startsWith('.')?{}:fallback(key)),exports);
  const html=renderToStaticMarkup(React.createElement(exports.default,{params:Promise.resolve({orgId}),mode:'library'}));
  return {html,reviewEnabled,versionRead,patches,buttons};
 }

 const first=render(initial);
 assert.equal(first.reviewEnabled,true);
 assert.deepEqual(first.versionRead,{documentId:id(1),selectedVersionId:version});
 assert.match(first.html,/Fiche 1 sur 3 dans la file filtrée/);
 assert.doesNotMatch(first.html,/assistant_review_version=/);
 const verified=render(initial,'FR',{versionConfirmed:true});
 const pulse=versionNavigation.documentReviewVersionPulseHref(orgId,id(1),version,{query:'procédure',status:'review',owner:''});
 assert.ok(pulse&&verified.html.includes(pulse.replaceAll('&','&amp;')));
 assert.match(verified.html,/Lire cette version dans la revue P6ONE Pulse/);
 assert.doesNotMatch(render(initial,'EN',{versionConfirmed:true,tenant:'nexa'}).html,/assistant_review_version=/);
 assert.equal(first.buttons.get('Fiche précédente')?.disabled,true);
 const next=first.buttons.get('Fiche suivante');
 assert.ok(next&&!next.disabled);
 next.click();
 assert.deepEqual(first.patches,[{ged_document:id(3),ged_version:'',ged_compare_version:''}]);
 const newAddress=new URLSearchParams(mergeWorkspaceQuery(initial,defaults,first.patches[0]));
 assert.equal(newAddress.get('ged_q'),'finance');
 assert.equal(newAddress.get('ged_review_q'),'procédure');
 assert.equal(newAddress.get('ged_review_status'),'review');
 assert.equal(newAddress.has('ged_version'),false);
 assert.equal(newAddress.has('ged_compare_version'),false);
 const resumed=render(newAddress,'EN');
 assert.deepEqual(resumed.versionRead,{documentId:id(3),selectedVersionId:null});
 assert.match(resumed.html,/Record 3 of 3 in the filtered queue/);
 assert.equal(resumed.buttons.get('Next record')?.disabled,true);
 const previous=resumed.buttons.get('Previous record');
 assert.ok(previous&&!previous.disabled);
 previous.click();
 assert.deepEqual(resumed.patches,[{ged_document:id(1),ged_version:'',ged_compare_version:''}]);
 const outside=new URLSearchParams(newAddress);
 outside.set('ged_review_status','pending');
 assert.match(render(outside,'EN').html,/This record is outside the current review filters/);
 assert.equal(render(outside,'EN').buttons.has('Next record'),false);
 for(const flags of [{tenant:'nexa'},{switching:true},{allowed:false},{stale:true}]){
  const blocked=render(newAddress,'EN',flags);
  assert.equal(blocked.versionRead,null);
  assert.equal(blocked.buttons.has('Previous record'),false);
  assert.doesNotMatch(blocked.html,/Procédure Beta/);
 }
 assert.equal(render(newAddress,'EN',{tenant:'nexa'}).reviewEnabled,false);
 assert.equal(render(newAddress,'EN',{allowed:false}).reviewEnabled,false);
 assert.match(render(newAddress,'EN',{allowed:false}).html,/You do not have permission to read the document review queue/);
});
