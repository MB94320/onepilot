import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as share from '../../src/lib/business/documentSharing.ts';
import * as documents from '../../src/lib/business/documentReferences.ts';
import * as readAuthority from '../../src/lib/business/documentExportAuthority.ts';
import {createOrganizationAccessGuard,OrganizationAuthorizationError,type AuthorizationAuditEvent} from '../../src/lib/server/authorization/requireOrganizationAccessCore.ts';

const org='asteria';
const tenantId='11111111-1111-4111-8111-111111111111';
const documentId='22222222-2222-4222-8222-222222222222';
const otherDocumentId='33333333-3333-4333-8333-333333333333';
const recordHref=documents.documentCataloguePath(org,documentId);
const read=(path:string)=>readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
const compile=(path:string)=>ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const code=compile('src/app/api/organizations/[orgId]/documents/internal-link/route.ts');
const uiCode=compile('src/components/platform/DocumentRecordShareAction.tsx');

function setup(){
 const events:AuthorizationAuditEvent[]=[];
 const reads:string[][]=[];
 const state={session:true,read:true,share:true,explicitDeny:false,record:documentId as string|null};
 const requireOrganizationAccess=createOrganizationAccessGuard({
  getVerifiedUser:async()=>state.session?{id:'user-fixture'}:null,
  resolveOrganizationId:async value=>value===tenantId?tenantId:null,
  getMembership:async()=>({role:'reader',status:'active'}),
  getPlatformSuperadmin:async()=>null,
  getGrants:async()=>[
   // Export exists in every scenario. SHARE remains independently controlled.
   {moduleKey:'documents',submoduleKeys:['catalogue'],canExport:true,canShare:state.share},
   ...(state.explicitDeny?[{moduleKey:'documents',submoduleKeys:['catalogue'],actionKeys:['share'],effect:'deny'}]:[]),
  ],
  resourceBelongsToOrganization:async()=>assert.fail('unexpected resource check'),
  audit:async event=>{events.push(event);},
 });
 const records={
  select(value:string){reads.push(['select',value]);return this;},
  eq(key:string,value:string){reads.push([key,value]);return this;},
  is(key:string,value:null){reads.push([key,String(value)]);return this;},
  maybeSingle:async()=>({data:state.record?{id:state.record,download_url:'SECRET',title:'SECRET'}:null,error:null}),
 };
 const deps:Record<string,unknown>={
  'next/server':{NextResponse:{json:Response.json}},
  '@/lib/business/documentExportAuthority':readAuthority,'@/lib/business/documentReferences':documents,
  '@/lib/server/auth/uiContext':{getUiContext:async()=>state.session?{tenants:[{id:tenantId,slug:org}],allowedModules:state.read?['documents']:[]}:null},
  '@/lib/server/authorization/requireOrganizationAccess':{requireOrganizationAccess,OrganizationAuthorizationError},
  '@/lib/supabase/server':{createClient:async()=>({from:(table:string)=>{reads.push(['table',table]);return records;}})},
 };
 const exported:Record<string,(request?:Request,context?:{params:Promise<{orgId:string}>})=>Promise<Response>|Response>={};
 new Function('require','exports',code)((id:string)=>deps[id],exported);
 const fetcher:typeof fetch=async(input,init)=>{
  const url=new URL(String(input),'https://test.invalid');
  return exported.GET(new Request(url,init),{params:Promise.resolve({orgId:decodeURIComponent(url.pathname.split('/')[3])})});
 };
 return {state,reads,events,fetcher,head:exported.HEAD,options:exported.OPTIONS};
}

test('authorized internal link resolves only the exact active document and contains no file or grant',async()=>{
 const setupResult=setup();
 const {fetcher,reads,events}=setupResult;
 const href=await share.requestDocumentInternalLink(org,documentId,new AbortController().signal,async(input,init)=>{
  assert.equal(init?.cache,'no-store');
  assert.equal(init?.credentials,'same-origin');
  const result=await fetcher(input,init);
  assert.equal(result.headers.get('cache-control'),'private, no-store');
  assert.equal(result.headers.get('vary'),'Cookie');
  assert.deepEqual(await result.clone().json(),{href:recordHref});
  return result;
 });
 assert.equal(href,recordHref);
 const url=new URL(href,'https://test.invalid');
 assert.deepEqual([...url.searchParams.entries()],[['ged_document',documentId]]);
 assert.deepEqual(reads,[['table','platform_document_catalog'],['select','id'],['organization_id',tenantId],['id',documentId],['archived_at','null']]);
 assert.deepEqual(events.map(event=>[event.organizationId,event.action,event.decision]),[[tenantId,'share','allow']]);
});

test('the share action rechecks read, SHARE, same tenant and currently visible record at every request',async()=>{
 const {state,reads,events,fetcher,head,options}=setup();
 const endpoint=`/api/organizations/${org}/documents/internal-link?documentId=${documentId}`;
 assert.equal((await fetcher(endpoint)).status,200);
 reads.length=0;
 state.share=false;
 const revoked=await fetcher(endpoint);
 assert.equal(revoked.status,403);
 assert.deepEqual(await revoked.json(),{code:'DOCUMENT_SHARE_DENIED'});
 assert.deepEqual(reads,[]);
 state.share=true;
 state.explicitDeny=true;
 assert.equal((await fetcher(endpoint)).status,403);
 assert.equal(events.at(-1)?.reason,'EXPLICIT_DENY');
 state.explicitDeny=false;
 state.read=false;
 assert.equal((await fetcher(endpoint)).status,403);
 state.read=true;
 assert.equal((await fetcher(endpoint.replace('/asteria/','/orion/'))).status,403);
 assert.equal((await fetcher(`${endpoint}&documentId=${otherDocumentId}`)).status,400);
 assert.equal((await fetcher(`${endpoint}&versionId=${otherDocumentId}`)).status,400);
 assert.equal((await head()).status,405);
 assert.equal((await options()).status,204);
 assert.deepEqual(reads,[]);
 state.record=null;
 assert.equal((await fetcher(endpoint)).status,404);
 state.record=otherDocumentId;
 assert.equal((await fetcher(endpoint)).status,404);
 state.session=false;
 assert.equal((await fetcher(endpoint)).status,401);
});

test('the client refuses every link other than the canonical same-origin record and respects cancellation',async()=>{
 const controller=new AbortController();
 for(const unsafe of ['https://test.invalid'+recordHref,recordHref+'&token=TEST',documents.documentCataloguePath('nexa',documentId),documents.documentCataloguePath(org,otherDocumentId)]){
  await assert.rejects(share.requestDocumentInternalLink(org,documentId,controller.signal,async()=>Response.json({href:unsafe})),/unavailable/);
 }
 for(const [status,reason] of [[401,'auth'],[403,'denied'],[404,'missing'],[503,'unavailable']] as const){
  await assert.rejects(share.requestDocumentInternalLink(org,documentId,controller.signal,async()=>Response.json({}, {status})),error=>error instanceof share.DocumentLinkError&&error.reason===reason);
 }
 await assert.rejects(share.requestDocumentInternalLink(org,documentId,controller.signal,async()=>{
  controller.abort();return Response.json({href:recordHref});
 }),{name:'AbortError'});
});

test('the actual share action renders FR/EN only in the active Documents scope',()=>{
 function render(language:'FR'|'EN',reference:string,allowed=true){
  const fallback=createRequire(import.meta.url);
  const deps:Record<string,unknown>={
   '@/components/p6/P6Primitives':{P6Button:({children,loading}:React.PropsWithChildren<{loading:boolean}>)=>React.createElement('button',{disabled:loading},children)},
   '@/components/golden/GoldenPage':{},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:tenantId,slug:reference},allowedModules:allowed?['documents']:[]})},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   '@/lib/business/documentSharing':share,
  };
  const exported:Record<string,React.ComponentType<{orgId:string;documentId:string}>>={};
  new Function('require','exports',uiCode)((id:string)=>deps[id]??fallback(id),exported);
  return renderToStaticMarkup(React.createElement(exported.DocumentRecordShareAction,{orgId:org,documentId}));
 }
 assert.match(render('FR',org),/>Copier le lien interne de la fiche<\/button>/);
 assert.match(render('EN',org),/>Copy the internal record link<\/button>/);
 assert.match(render('EN',org),/must already have document access/);
 assert.doesNotMatch(render('EN',org),/ged_document=|storage:\/\//);
 assert.equal(render('FR','other'),'');
 assert.equal(render('FR',org,false),'');
});
