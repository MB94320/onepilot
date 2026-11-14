import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as context from '../../src/lib/business/assistantPreparationContext.ts';
import * as topics from '../../src/lib/business/assistantTopics.ts';
import * as search from '../../src/lib/business/assistantDocumentSearch.ts';
import * as links from '../../src/lib/business/documentContextLinks.ts';
import * as refs from '../../src/lib/business/documentReferences.ts';
import * as projectFacts from '../../src/lib/business/assistantProjectFacts.ts';
import {readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const source=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');

test('a failed governed review read exposes an explicit retry without changing context',()=>{
 assert.match(source,/enabled:reviewOpen&&canReadDocuments/);
 assert.match(source,/review\.isError\?<div className="space-y-2"><p role="alert">\{reviewErrorLabel\(review\.error,copy\)\}<\/p><P6Button variant="ghost" onClick=\{\(\)=>void review\.refetch\(\)\}>\{copy\.retry\}<\/P6Button><\/div>/);
 assert.match(source,/queryKey:\['assistant-document-review',tenant\?\.id\]/);
 const errorBranch=source.slice(source.indexOf('review.isError?'),source.indexOf(':entries.length===0?'));
 assert.doesNotMatch(errorBranch,/(?:updateWorkspace|\bfetch\(|mutate\()/);
});

test('review and catalogue retries share explicit FR and EN copy',()=>{
 assert.match(source,/retry:'Réessayer'/);
 assert.match(source,/retry:'Retry'/);
 assert.match(source,/documentSearch\.refetch\(\)\}>\{copy\.retry\}/);
 assert.match(source,/review\.refetch\(\)\}>\{copy\.retry\}/);
});

test('the mounted review resumes one exact fiche, drops it on removal, and retries invalid source results without navigation',async()=>{
 const org='asteria';
 const id='abcd0000-0000-4000-8000-000000000001',other='abcd0000-0000-4000-8000-000000000002';
 const docs=[{id,code:'DOC-1',title:'Exact returned record',status:'review'},{id:other,code:'DOC-2',title:'Second record',status:'pending'}];
 const outbound=links.documentReviewFromPulseHref(org,id);
 const restored=links.readDocumentPulseReturn(org,new URL(outbound,'http://localhost').searchParams,true);
 assert.ok(restored);
 const query=new URL(restored,'http://localhost').searchParams;
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true});
 assert.equal(code.diagnostics?.length,0);
 const fallback=createRequire(import.meta.url);
 type Result={data?:unknown;isSuccess?:boolean;isError?:boolean;isPlaceholderData?:boolean;error?:Error};
 type RequestOption={enabled:boolean;queryKey:string[];queryFn:(input:{signal:AbortSignal})=>Promise<unknown>};
 const calls:{url:string;signal:AbortSignal|null|undefined}[]=[];
 let response:unknown={documents:docs};
 let status=200;
 function render(result:Result,lang:'FR'|'EN'='EN',allowed=true){
  const requests:RequestOption[]=[];
  const actions=new Map<string,()=>void>();
  const updates:Record<string,string>[]=[];
  let retries=0;
  const block=({children,title,action}:React.PropsWithChildren<{title?:string;action?:React.ReactNode}>)=>React.createElement('section',null,title,children,action);
  const aliases:Record<string,unknown>={
   'next/link':{default:({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
   'next/navigation':{useSearchParams:()=>query},
   '@tanstack/react-query':{useQuery:(option:RequestOption)=>{requests.push(option);return option.queryKey[0]==='assistant-document-review'?{...result,refetch:()=>{retries++;}}:{};},useMutation:()=>assert.fail('No inference in review')},
   '@/components/hr/HrReferenceUi':{HrSectionCard:block},'@/components/p6/P6Primitives':{P6PropertyGrid:()=>null,P6CoverageNotice:block,
    P6Button:({children,onClick}:React.PropsWithChildren<{onClick?:()=>void}>)=>{if(typeof children==='string'&&onClick)actions.set(children,onClick);return React.createElement('button',null,children);}},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>lang},'@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>)=>[readWorkspaceQuery(query,defaults),(value:Record<string,string>)=>updates.push(value)]},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:org,slug:org},allowedModules:allowed?['documents']:[]})},
   '@/lib/business/assistantPreparationContext':context,'@/lib/business/assistantTopics':topics,'@/lib/business/assistantProjectFacts':projectFacts,
   '@/lib/business/assistantDocumentSearch':search,'@/lib/business/documentReferences':refs,'@/lib/business/documentContextLinks':links,
   '@/lib/business/documentVersionPulseNavigation':{documentVersionPulseCopy:()=>({})},
   '@/lib/business/assistantCommerceSource':{pulseCommerceRead:()=>false},'@/lib/business/assistantAuditSource':{pulseAuditRead:()=>false},
  };
  const exported={} as {P6AssistantPreparation:React.ComponentType<{orgId:string}>};
  const fetcher:typeof fetch=async(url,options)=>{
   assert.equal(options?.cache,'no-store');assert.equal(options?.credentials,'same-origin');
   calls.push({url:String(url),signal:options?.signal});return Response.json(response,{status});
  };
  new Function('require','exports','fetch',code.outputText)((key:string)=>aliases[key]??(key.startsWith('@/')?{}:fallback(key)),exported,fetcher);
  const html=renderToStaticMarkup(React.createElement(exported.P6AssistantPreparation,{orgId:org}));
  return {html,requests,actions,updates,retries:()=>retries};
 }
 const exact=render({isSuccess:true,data:docs});
 assert.match(exact.html,/Returning from this record/);
 assert.equal(exact.html.split(`ged_document=${id}`).length-1,1);
 assert.match(exact.html,/Second record/);
 const read=exact.requests.find(req=>req.queryKey[0]==='assistant-document-review');
 assert.ok(read?.enabled);
 const signal=new AbortController().signal;
 assert.deepEqual(await read.queryFn({signal}),docs);
 assert.deepEqual(calls,[{url:'/api/organizations/asteria/documents/review-queue',signal}]);
 for(const documents of [[docs[0],{...docs[0],id:id.toUpperCase()}],[{...docs[0],id:'invalid'}],[{...docs[0],status:'approved'}]]){
  response={documents};await assert.rejects(read.queryFn({signal}),/CATALOGUE_INCOMPLETE/);
 }
 const invalid=render({isError:true,error:Error('CATALOGUE_INCOMPLETE')},'FR');
 assert.match(invalid.html,/réponse du catalogue est incomplète/);
 assert.doesNotMatch(invalid.html,/ged_document=/);
 invalid.actions.get('Réessayer')?.();
 assert.equal(invalid.retries(),1);
 assert.deepEqual(invalid.updates,[]);
 status=403;
 await assert.rejects(read.queryFn({signal}),/CATALOGUE_FORBIDDEN/);
 const denied=render({isSuccess:true,data:docs},'EN',false);
 assert.equal(denied.requests.some(req=>req.queryKey[0]==='assistant-document-review'&&req.enabled),false);
 assert.doesNotMatch(denied.html,/ged_document=/);
 const removed=render({isSuccess:true,data:[docs[1]]});
 assert.match(removed.html,/The original record is no longer/);
 assert.ok(!removed.html.includes(`ged_document=${id}`));
 assert.match(render({isSuccess:true,isPlaceholderData:true,data:docs}).html,/Reading catalogue/);
});
