import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {test} from 'node:test';
import ts from 'typescript';
import * as evidence from '../../src/lib/projects/deliverableDocumentEvidence.ts';
import * as detailNavigation from '../../src/lib/projects/projectDetailNavigation.ts';
import * as authority from '../../src/lib/business/documentExportAuthority.ts';
import * as documentReferences from '../../src/lib/business/documentReferences.ts';
import {demo360Scenarios} from '../fixtures/demo360Scenario.ts';

const [asteria,nexa,orion]=demo360Scenarios;
const scope={projectId:asteria.project.id,recordId:asteria.deliverable.id,kind:'recorded'} as const;
const source=readFileSync('src/app/api/organizations/[orgId]/documents/catalog/route.ts','utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const delivery={...asteria.deliverable,archived_at:null,evidence_url:asteria.document.code,
 acceptance_decision:'accepted',acceptance_comment:'Preuve : QA-CLIENT-04\nCommentaire enregistré'};
const proof={...asteria.document,archived_at:null,download_url:'private/never-in-proof-response'};
const tenant=(item:typeof asteria)=>({id:item.organization_id,slug:item.slug});

function harness(){
 let current:typeof asteria|null=asteria;
 let allowedModules:readonly string[]=['projects','documents'];
 let permitProjectRead=true;
 let authorityError=false;
 let foundProject:{id:string;organization_id:string;archived_at:string|null}|null={...asteria.project,archived_at:null};
 let foundDelivery: (Omit<typeof delivery,'archived_at'>&{archived_at:string|null}) | null=delivery;
 let catalogue:{data:Record<string,unknown>[]|null;count:number|null;error:unknown}={data:[proof],count:1,error:null};
 const reads:string[]=[];
 class AuthorizationError extends Error{
  readonly status:number;
  constructor(status:number){super('GUARD');this.status=status;}
 }
 const deps:Record<string,unknown>={
  'next/server':{NextResponse:{json:Response.json}},
  '@/lib/business/documentExportAuthority':authority,
  '@/lib/business/documentReferences':documentReferences,
  '@/lib/projects/deliverableDocumentEvidence':evidence,
  '@/lib/hr/resourcePagedCollection':{},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>current?{tenants:[tenant(current)],allowedModules}:null},
  '@/lib/server/authorization/pilotRoutes':{PILOT_ROUTE_POLICIES:{projectDetail:{module:'projects'}}},
  '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:AuthorizationError,requireOrganizationAccess:async(input:unknown)=>{
   assert.deepEqual(input,{orgId:asteria.organization_id,module:'projects',resource:{type:'project',id:scope.projectId}});
   return {organizationId:asteria.organization_id};
  }},
  '@/lib/supabase/server':{createClient:async()=>({
   rpc(name:string,args:unknown){
    assert.equal(name,'p6one_authorize');
    assert.deepEqual(args,{p_organization_id:asteria.organization_id,p_module_key:'projects',p_permission_key:'READ',p_scope_key:'project',p_scope_id:scope.projectId});
    return {abortSignal:async()=>({data:permitProjectRead,error:authorityError?new Error('private error code'):null})};
   },
   from(table:string){
    reads.push(table);
    const filters:Record<string,unknown>={};
    const query={
     select(){return query;},
     eq(key:string,value:unknown){filters[key]=value;return query;},
     is(key:string,value:unknown){filters[key]=value;return query;},
     order(key:string){assert.equal(key,'id');return query;},
     limit(value:number){assert.equal(value,2);return query;},
     abortSignal(){
      if(table==='project_projects'||table==='project_deliverables')return query;
      assert.equal(table,'platform_document_catalog');
      assert.deepEqual(filters,{organization_id:asteria.organization_id,archived_at:null,code:asteria.document.code});
      return Promise.resolve(catalogue);
     },
     async maybeSingle(){
      if(table==='project_projects'){
       assert.deepEqual(filters,{organization_id:asteria.organization_id,id:scope.projectId,archived_at:null});
       return {data:foundProject,error:null};
      }
      assert.equal(table,'project_deliverables');
      assert.deepEqual(filters,{organization_id:asteria.organization_id,project_id:scope.projectId,id:scope.recordId,archived_at:null});
      return {data:foundDelivery,error:null};
     },
    };
    return query;
   },
  })},
 };
 const exports={} as typeof import('../../src/app/api/organizations/[orgId]/documents/catalog/route');
 new Function('require','exports',js)((key:string)=>{assert.ok(Object.hasOwn(deps,key),key);return deps[key];},exports);
 const run=(orgId=asteria.slug,path=evidence.deliverableEvidencePath(orgId,scope))=>exports.GET(
  new Request(new URL(path,'http://local.invalid')),{params:Promise.resolve({orgId})},
 );
 return {run,reads,setTenant:(value:typeof current)=>{current=value;},setModules:(value:typeof allowedModules)=>{allowedModules=value;},
  setProjectRead:(value:boolean)=>{permitProjectRead=value;},setAuthorityError:(value:boolean)=>{authorityError=value;},
  setProject:(value:typeof foundProject)=>{foundProject=value;},
  setDelivery:(value:typeof foundDelivery)=>{foundDelivery=value;},setCatalogue:(value:typeof catalogue)=>{catalogue=value;}};
}

test('catalogue verification reads the persisted evidence code on the exact authorized deliverable and returns only catalogue metadata',async()=>{
 const h=harness();
 const url=evidence.deliverableEvidencePath(asteria.slug,scope)+'&code='+nexa.document.code;
 const response=await h.run(asteria.slug,url);
 assert.equal(response.status,200);
 assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 assert.deepEqual(h.reads,['project_projects','project_deliverables','platform_document_catalog']);
 const result=await evidence.readDeliverableEvidenceResponse(response,asteria.organization_id,scope,asteria.document.code);
 assert.deepEqual(result,{state:'verified',document:{id:asteria.document.id,code:asteria.document.code,title:asteria.document.title,status:'approved',fileReferenced:true}});
 assert.doesNotMatch(JSON.stringify(result),/never-in-proof-response|source_action_id|deliverable_id|versionId/);
 assert.equal(evidence.deliverableEvidenceCode(delivery,'decision'),'QA-CLIENT-04');
 assert.equal(evidence.deliverableEvidenceCode({...delivery,evidence_url:'https://outside.invalid/proof'},'recorded'),null);
 assert.equal(evidence.deliverableEvidenceCode({...delivery,evidence_url:'a note about DOC-71'},'recorded'),null);
});

test('the exact read distinguishes no match, ambiguity, truncated response and a mismatched catalogue scope',async()=>{
 const h=harness();
 h.setCatalogue({data:[],count:0,error:null});
 assert.deepEqual(await evidence.readDeliverableEvidenceResponse(await h.run(),asteria.organization_id,scope,asteria.document.code),{state:'unmatched'});
 h.setCatalogue({data:[proof,{...proof,id:nexa.document.id}],count:2,error:null});
 assert.deepEqual(await evidence.readDeliverableEvidenceResponse(await h.run(),asteria.organization_id,scope,asteria.document.code),{state:'ambiguous'});
 for(const data of [[{...proof,organization_id:orion.organization_id}],[{...proof,code:nexa.document.code}],[{...proof,archived_at:'2026-11-01'}]]){
  h.setCatalogue({data,count:1,error:null});
  assert.equal((await h.run()).status,503);
 }
 h.setCatalogue({data:[proof],count:2,error:null});
 assert.equal((await h.run()).status,503);
});

test('session, module, project, tenant and deliverable refusals stop before the catalogue read',async()=>{
 const h=harness();
 h.setTenant(null);
 assert.equal((await h.run()).status,401);
 h.setTenant(nexa);
 assert.equal((await h.run()).status,403);
 h.setTenant(asteria);
 h.setModules(['projects']);
 assert.equal((await h.run()).status,403);
 h.setModules(['documents']);
 assert.equal((await h.run()).status,403);
 h.setModules(['documents','projects']);
 h.setProjectRead(false);
 assert.equal((await h.run()).status,403);
 h.setAuthorityError(true);
 const error=await h.run();
 assert.equal(error.status,503);
 assert.deepEqual(await error.json(),{error:'EVIDENCE_SOURCE_UNAVAILABLE'});
 assert.deepEqual(h.reads,[]);
 h.setProjectRead(true);
 h.setAuthorityError(false);
 h.setProject({...asteria.project,archived_at:'2026-11-12'});
 assert.equal((await h.run()).status,403);
 assert.deepEqual(h.reads,['project_projects']);
 h.setProject({...asteria.project,archived_at:null});
 for(const invalid of [null,{...delivery,project_id:nexa.project.id},{...delivery,organization_id:nexa.organization_id},{...delivery,archived_at:'2026-11-12'}]){
  h.setDelivery(invalid);
  assert.equal((await h.run()).status,403);
 }
 assert.ok(h.reads.every(table=>table==='project_projects'||table==='project_deliverables'));
 for(const [key,value] of new URL(evidence.deliverableEvidencePath(asteria.slug,scope),'http://local.invalid').searchParams){
  const duplicate=evidence.deliverableEvidencePath(asteria.slug,scope)+'&'+key+'='+value;
  assert.equal((await h.run(asteria.slug,duplicate)).status,400);
 }
});

test('the browser read rejects a changed code or wrong source and mounts on both live deliverable details',async()=>{
 const visible={organizationId:asteria.organization_id,...scope,reference:asteria.document.code,state:'unmatched'};
 await assert.rejects(evidence.readDeliverableEvidenceResponse(Response.json({...visible,reference:nexa.document.code}),asteria.organization_id,scope,asteria.document.code),{message:'EVIDENCE_REFERENCE_CHANGED'});
 await assert.rejects(evidence.readDeliverableEvidenceResponse(Response.json({...visible,projectId:nexa.project.id}),asteria.organization_id,scope,asteria.document.code),{message:'EVIDENCE_SOURCE_UNAVAILABLE'});
 await assert.rejects(evidence.readDeliverableEvidenceResponse(new Response(null,{status:403}),asteria.organization_id,scope,asteria.document.code),{message:'EVIDENCE_READ_DENIED'});
 const page=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const project=readFileSync('src/components/projects/ProjectDeliverableReadDrawer.tsx','utf8');
 const quality=readFileSync('src/components/quality/QualityDeliverableContext.tsx','utf8');
 const widget=readFileSync('src/components/projects/ProjectDeliverableEvidence.tsx','utf8');
 assert.match(page,/<ProjectDeliverableReadDrawer row=\{projectDeliverable\}/);
 assert.match(project,/<ProjectDeliverableEvidence row=\{row\} surface="projects"/);
 assert.match(quality,/!query\.isFetching&&<ProjectDeliverableEvidence row=\{record\} surface="quality"/);
 assert.match(widget,/tenant\.active\.id!==organizationId/);
 assert.match(widget,/\[surface,'projects','documents'\]\.every/);
 assert.match(widget,/query\.isSuccess&&query\.isFetchedAfterMount&&!query\.isFetching&&!query\.isPlaceholderData/);
 assert.match(widget,/<P6DocumentVersionHistory orgId=\{orgId\} documentId=\{document\.id\}/);
 assert.doesNotMatch(widget,/download_url|content-disposition/);
});

test('the verification control renders a unique metadata result in FR and EN, and hides it on refresh, refusal or a tenant switch',()=>{
 const source=readFileSync('src/components/projects/ProjectDeliverableEvidence.tsx','utf8');
 const compilerOptions={module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022};
 const outputText=ts.transpileModule(source,{compilerOptions}).outputText;
 const output: Record<string,unknown>={};
 let english=false,requested=false,active=tenant(asteria),modules=['projects','quality','documents'];
 let state: 'ready'|'pending'|'denied'|'ambiguous'='ready';
 const verified=evidence.projectCatalogueEvidence([proof],asteria.organization_id,asteria.document.code);
 const block=({children}:React.PropsWithChildren)=>React.createElement('div',null,children);
 const params={orgId:asteria.slug};
 const deps:Record<string,unknown>={
  react:{useState:()=>[requested,()=>{}]},
  'next/link':{default:({children,href}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
  'next/navigation':{useParams:()=>params},
  '@tanstack/react-query':{useQuery:()=>({
    data:state==='ambiguous'?{state:'ambiguous'}:verified,
    isSuccess:state==='ready'||state==='ambiguous',isFetchedAfterMount:true,isPlaceholderData:false,
    isFetching:state==='pending',isPending:state==='pending',isError:state==='denied',
    error:state==='denied'?Error('EVIDENCE_READ_DENIED'):null,
  })},
  '@/components/golden/GoldenPage':{goldenSecondaryButtonClassName:''},
  '@/components/p6/P6Primitives':{P6Button:block,P6EmptyState:({title,description}:{title:string;description:string})=>React.createElement('div',null,title,description),
   P6PropertyGrid:({items}:{items:{label:string;value:string}[]})=>items.map(item=>React.createElement('div',{key:item.label},item.label,' · ',item.value))},
  '@/components/p6/P6DocumentVersionHistory':{P6DocumentVersionHistory:({documentId}:{documentId:string})=>React.createElement('div',{'data-document-id':documentId})},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>english?'EN':'FR'},
  '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active,allowedModules:modules})},
  '@/lib/business/documentReferences':documentReferences,
  '@/lib/projects/deliverableDocumentEvidence':evidence,
  '@/lib/projects/projectDetailNavigation':detailNavigation,
 };
 const require=createRequire(import.meta.url);
 new Function('require','exports',outputText)((name:string)=>deps[name]??require(name),output);
 const Widget=output.ProjectDeliverableEvidence as React.ComponentType<{row:Record<string,unknown>;surface:'projects'|'quality'}>;
 const visibleDelivery={...delivery,acceptance_comment:null};
 const render=()=>renderToStaticMarkup(React.createElement(Widget,{row:visibleDelivery,surface:'quality'}));
 assert.match(render(),/Vérifier la référence enregistrée dans la GED/);
 assert.doesNotMatch(render(),/data-document-id|ged_document=/);
 requested=true;
 const verifiedFr=render();
 assert.match(verifiedFr,/Fiche GED correspondant au code/);
 assert.ok(verifiedFr.includes('ged_document='+proof.id));
 assert.ok(verifiedFr.includes('data-document-id="'+proof.id+'"'));
 english=true;
 assert.match(render(),/Document record matching the code/);
 assert.match(render(),/version delivered or used for the decision still needs verification/);
 state='pending';
 assert.match(render(),/Checking the document catalogue/);
 assert.doesNotMatch(render(),/data-document-id|ged_document=/);
 state='denied';
 assert.match(render(),/unavailable with the current Project and document access/);
 assert.doesNotMatch(render(),/data-document-id|ged_document=/);
 state='ambiguous';
 const ambiguous=render();
 assert.match(ambiguous,/Ambiguous reference/);
 assert.doesNotMatch(ambiguous,/data-document-id|ged_document=/);
 state='ready';
 active=tenant(nexa);
 assert.equal(render(),'');
 active=tenant(asteria);
 modules=['projects','quality'];
 assert.equal(render(),'');
});
