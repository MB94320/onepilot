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
const versionId='44444444-4444-4444-8444-444444444444';
const otherVersionId='55555555-5555-4555-8555-555555555555';
const otherTenantId='66666666-6666-4666-8666-666666666666';
const recordHref=documents.documentCataloguePath(org,documentId);
const versionHref=`${recordHref}&ged_version=${versionId}`;
const read=(path:string)=>readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
const compile=(path:string)=>ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const code=compile('src/app/api/organizations/[orgId]/documents/internal-link/route.ts');
const uiCode=compile('src/components/platform/DocumentRecordShareAction.tsx');

function setup(){
 const events:AuthorizationAuditEvent[]=[];
 const reads:string[][]=[];
 const state={session:true,read:true,share:true,explicitDeny:false,record:documentId as string|null,
  version:{id:versionId,organization_id:tenantId,document_id:documentId} as {id:string;organization_id:string;document_id:string}|null};
 const requireOrganizationAccess=createOrganizationAccessGuard({
  getInvitationModuleVeto: async () => false,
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
 const records=(table:string)=>({
  select(value:string){reads.push(['select',value]);return this;},
  eq(key:string,value:string){reads.push([key,value]);return this;},
  is(key:string,value:null){reads.push([key,String(value)]);return this;},
  abortSignal(signal:AbortSignal){assert.ok(signal instanceof AbortSignal);return this;},
  maybeSingle:async()=>({data:table==='document_versions'?state.version:state.record?{id:state.record,download_url:'SECRET',title:'SECRET'}:null,error:null}),
 });
 const deps:Record<string,unknown>={
  'next/server':{NextResponse:{json:Response.json}},
  '@/lib/business/documentExportAuthority':readAuthority,'@/lib/business/documentReferences':documents,'@/lib/business/documentSharing':share,
  '@/lib/server/auth/uiContext':{getUiContext:async()=>state.session?{tenants:[{id:tenantId,slug:org}],allowedModules:state.read?['documents']:[]}:null},
  '@/lib/server/authorization/requireOrganizationAccess':{requireOrganizationAccess,OrganizationAuthorizationError},
  '@/lib/supabase/server':{createClient:async()=>({from:(table:string)=>{reads.push(['table',table]);return records(table);}})},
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
 assert.equal((await fetcher(`${endpoint}&versionId=${versionId}&versionId=${otherVersionId}`)).status,400);
 assert.equal((await fetcher(`${endpoint}&versionId=invalid`)).status,400);
 assert.equal((await fetcher(`${endpoint}&versionId=${versionId}&share=true`)).status,400);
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

test('the version link is verified by tenant, document and exact child before the canonical address is returned',async()=>{
 const {state,fetcher,reads,events}=setup();
 const target={documentId,versionId};
 const signal=new AbortController().signal;
 assert.equal(await share.requestDocumentInternalLink(org,target,signal,fetcher),versionHref);
 assert.deepEqual(reads.slice(-5),[['table','document_versions'],['select','id,organization_id,document_id'],
  ['id',versionId],['organization_id',tenantId],['document_id',documentId]]);
 assert.deepEqual(events.map(event=>[event.organizationId,event.action,event.decision]),[[tenantId,'share','allow']]);
 const original=state.version!;
 for(const version of [null,{...original,document_id:otherDocumentId},{...original,organization_id:otherTenantId},{...original,id:otherVersionId}]){
  state.version=version;
  await assert.rejects(share.requestDocumentInternalLink(org,target,signal,fetcher),/missing/);
 }
 state.version=original;
 state.share=false;
 reads.length=0;
 await assert.rejects(share.requestDocumentInternalLink(org,target,signal,fetcher),/denied/);
 assert.deepEqual(reads,[]);
 for(const href of [recordHref,versionHref.replace(versionId,otherVersionId),versionHref+'&download=1']){
  await assert.rejects(share.requestDocumentInternalLink(org,target,signal,async()=>Response.json({href})),/unavailable/);
 }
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

test('the actual share action renders FR/EN in the active Documents scope and copies only a freshly verified exact version',async()=>{
 const {state,fetcher}=setup();
 const copied:string[]=[];
 function render(language:'FR'|'EN',reference:string,allowed=true,requested?:string){
  let click:(()=>Promise<void>)|undefined;
  const fallback=createRequire(import.meta.url);
  const deps:Record<string,unknown>={
   '@/components/p6/P6Primitives':{P6Button:({children,loading,onClick}:React.PropsWithChildren<{loading:boolean;onClick:()=>Promise<void>}>)=>{
    click=onClick;return React.createElement('button',{disabled:loading},children);
   }},
   '@/components/golden/GoldenPage':{},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:tenantId,slug:reference},allowedModules:allowed?['documents']:[]})},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   '@/lib/business/documentSharing':{...share,requestDocumentInternalLink:(orgId:string,target:string|{documentId:string;versionId:string},signal:AbortSignal)=>
    share.requestDocumentInternalLink(orgId,target,signal,fetcher)},
  };
  const exported:Record<string,React.ComponentType<{orgId:string;documentId:string;versionId?:string}>>={};
  new Function('require','exports','window','navigator',uiCode)((id:string)=>deps[id]??fallback(id),exported,
   {location:{origin:'https://test.invalid'}},{clipboard:{writeText:async(link:string)=>{copied.push(link);}}});
  const html=renderToStaticMarkup(React.createElement(exported.DocumentRecordShareAction,{orgId:org,documentId,versionId:requested}));
  return {html,click};
 }
 assert.match(render('FR',org).html,/>Copier le lien interne de la fiche<\/button>/);
 assert.match(render('EN',org).html,/>Copy the internal record link<\/button>/);
 assert.match(render('EN',org).html,/must already have document access/);
 assert.doesNotMatch(render('EN',org).html,/ged_document=|storage:\/\//);
 assert.equal(render('FR','other').html,'');
 assert.equal(render('FR',org,false).html,'');
 assert.match(render('FR',org,true,versionId).html,/>Copier le lien interne de cette version<\/button>/);
 const selected=render('EN',org,true,versionId);
 assert.match(selected.html,/>Copy the internal link to this version<\/button>/);
 assert.ok(selected.click);
 await selected.click();
 assert.deepEqual(copied,[`https://test.invalid${versionHref}`]);
 state.share=false;
 await selected.click();
 assert.deepEqual(copied,[`https://test.invalid${versionHref}`]);
 const mounted=read('src/components/platform/DocumentToolsPage.tsx');
 assert.match(mounted,/renderVerifiedSelection=\{version=>\{[\s\S]*const shareAction=mode==='sharing'&&!isReview&&catalogueSelectionReady[\s\S]*versionId=\{version.id\}/);
});
