import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {createClient} from '@supabase/supabase-js';
import {PDFDocument} from 'pdf-lib';
import * as documentAuthority from '../../src/lib/business/documentExportAuthority.ts';
import * as documentReferences from '../../src/lib/business/documentReferences.ts';
import * as metadata from '../../src/lib/business/documentMasterMetadata.ts';
import * as paging from '../../src/lib/hr/resourcePagedCollection.ts';
import {readProjectCatalogueEvidence} from '../../src/lib/server/projectCatalogueEvidenceRead.ts';
import {createOrganizationAccessGuard,OrganizationAuthorizationError,type AuthorizationAuditEvent} from '../../src/lib/server/authorization/requireOrganizationAccessCore.ts';

const routePath='src/app/api/organizations/[orgId]/documents/download-reference/route.ts';
const source=readFileSync(routePath,'utf8');

class AuthorizationError extends OrganizationAuthorizationError {
 constructor(status:401|403|404|503,code:OrganizationAuthorizationError['code']='GRANT_DENIED'){super(code,status);}
}

function routeHelpers(options:{
 readError?:Error;exportError?:Error;data?:{download_url:string|null}|null;dbError?:Error;calls?:unknown[];
 bucket?:string;organizationId?:string;storageBody?:string;storageError?:{status?:number;statusCode?:string};
 storageClient?:ReturnType<typeof createClient>['storage'];
 storageInfo?:{size?:unknown;contentType?:unknown;metadata?:unknown}; externalHosts?:string;
 versionData?:{private_file_reference?:string}|null; scopedExport?:boolean;
}={}){
 const instrumented=source
  .replace('function documentDownloadHref(','export function documentDownloadHref(')
  .replace('function documentDownloadErrorStatus(','export function documentDownloadErrorStatus(');
 const javascript=ts.transpileModule(instrumented,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const sandboxModule={exports:{} as Record<string,unknown>};
 const calls=options.calls??[];
 const dbQuery={
  select(value:string){calls.push(['select',value]);return this;},
  eq(key:string,value:string){calls.push(['eq',key,value]);return this;},
  is(key:string,value:null){calls.push(['is',key,value]);return this;},
  async maybeSingle(){return {data:options.data??null,error:options.dbError??null};},
 };
 const requireStub=(id:string)=>{
  if(id==='next/server')return {NextResponse:{json:Response.json}};
  if(id.includes('documentMasterMetadata'))return metadata;
  if(id.includes('documentExportAuthority'))return {documentReadAuthority:async(reference:string)=>{
   calls.push(['READ',reference]);
   if(options.readError)throw options.readError;
   return {organizationId:options.organizationId??'tenant-a'};
  }};
  if(id.includes('requireOrganizationAccess'))return {ROLE_SIMULATION_COOKIE:"onepilot_role_simulation",OrganizationAuthorizationError:AuthorizationError,requireOrganizationAccess:async(context:unknown)=>{
   calls.push(['EXPORT',context]);
   if(options.exportError)throw options.exportError;
  }};
  if(id.includes('supabase/server'))return {createClient:async()=>({
   async rpc(name:string,args:unknown){calls.push(["RPC",name,args]);return {data:options.scopedExport??false,error:null};},
   from(table:string){calls.push(['from',table]);return table==='document_versions'?{...dbQuery,async maybeSingle(){return {data:options.versionData??null,error:null};}}:dbQuery;},
   storage:options.storageClient??{from(bucket:string){
    calls.push(['storage',bucket]);
    return {info:async(path:string)=>{
     calls.push(['info',path]);
     return {data:options.storageInfo??null,error:options.storageError??null};
    },download(path:string,_transform:undefined,parameters:{signal:AbortSignal;cache:string}){
     calls.push(['download',path,parameters.cache,parameters.signal]);
     return {asStream:async()=>({data:options.storageBody===undefined?null:new Response(options.storageBody).body,error:options.storageError??null})};
    }};
   }},
  })};
  return new Proxy({}, {get:()=>async()=>null});
 };
 runInNewContext(javascript,{module:sandboxModule,exports:sandboxModule.exports,require:requireStub,process:{env:{P6ONE_DOCUMENT_PRIVATE_BUCKET:options.bucket,P6ONE_DOCUMENT_DOWNLOAD_ALLOWED_HOSTS:options.externalHosts}},URL,Set,Error,Response});
 return sandboxModule.exports as {
  GET:(request:Request,context:{params:Promise<{orgId:string}>})=>Promise<Response>;
  documentDownloadHref:(reference:string,requestUrl:string,hosts?:Set<string>)=>string;
  documentDownloadErrorStatus:(error:unknown)=>number;
 };
}

test('READ puis EXPORT frais précèdent la lecture de la référence fichier',()=>{
 const read=source.indexOf('await documentReadAuthority(');
 const exportGate=source.indexOf('await requireOrganizationAccess(');
 const catalogueRead=source.indexOf("db.from('platform_document_catalog')");
 assert.ok(read>=0&&exportGate>read&&catalogueRead>exportGate);
 assert.match(source,/orgId:organizationId,module:'documents',submodule:'catalogue',action:'export',authorizeMembershipRoles:false/);
});

const documentId='f5700000-0000-4000-8000-000000000042';
function downloadRequest(query='documentId='+documentId) {
 return new Request('http://localhost:3000/api/organizations/asteria/documents/download-reference?'+query);
}
const params={params:Promise.resolve({orgId:'asteria'})};

test('le téléchargement ne lit aucune référence si READ ou EXPORT est refusé',async()=>{
 for(const [options,status,actions] of [
  [{readError:Error('AUTH_REQUIRED')},401,['READ']],
  [{readError:Error('DOCUMENT_READ_DENIED')},403,['READ']],
  [{exportError:new AuthorizationError(403)},403,['READ','EXPORT']],
 ] as const){
  const calls:unknown[][]=[];
  const response=await routeHelpers({...options,calls}).GET(downloadRequest(),params);
  assert.equal(response.status,status);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(calls.map(call=>call[0]),actions);
  assert.equal('href' in await response.json(),false);
 }
});

test('master inspection uses only the exact storage info operation after READ and EXPORT and strips private properties',async()=>{
 const bucket='private-documents';
 const path=`tenant-a/${documentId}/sample.pdf`;
 const storageCalls:{url:string;method:string|undefined}[]=[];
 const sdk=createClient('https://storage.test.invalid','synthetic-key',{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  global:{fetch:async(input,init)=>{
   storageCalls.push({url:String(input),method:init?.method});
   return Response.json({name:path,bucket_id:bucket,size:0,content_type:'Application/PDF',etag:'secret',
     metadata:{internalReference:'not for the client'}});
  }},
 });
 const calls:unknown[][]=[];
 const request=downloadRequest('documentId='+documentId+'&metadata=1');
 const response=await routeHelpers({bucket,calls,storageClient:sdk.storage,data:{download_url:`storage://${bucket}/${path}`}}).GET(request,params);
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.equal(response.headers.get('content-disposition'),null);
 assert.deepEqual(calls.map(call=>call[0]),['READ','EXPORT','from','select','eq','eq','is']);
 assert.deepEqual(storageCalls,[{url:`https://storage.test.invalid/storage/v1/object/info/${bucket}/${path}`,method:'GET'}]);
 assert.deepEqual(await response.json(),{documentId,kind:'private',sizeBytes:0,contentType:'application/pdf'});
});

test('master inspection returns only the declaration for a legacy link and fails closed before storage for denied or ambiguous requests',async()=>{
 const request=downloadRequest('documentId='+documentId+'&metadata=1');
 const calls:unknown[][]=[];
 const linked=await routeHelpers({calls,data:{download_url:'https://approved.example/document.pdf?secret=never-return'},externalHosts:'approved.example'}).GET(request,params);
 assert.deepEqual(await linked.json(),{documentId,kind:'reference'});
 assert.ok(!calls.some(call=>call[0]==='storage'));
 const bucket='private-documents';
 const data={download_url:`storage://${bucket}/tenant-a/${documentId}/sample.pdf`};
 for(const [options,status] of [
  [{readError:Error('DOCUMENT_READ_DENIED')},403],
  [{exportError:new AuthorizationError(403)},403],
  [{data:{download_url:`storage://${bucket}/foreign/${documentId}/sample.pdf`}},503],
 ] as const){
  const guarded:unknown[][]=[];
  const denied=await routeHelpers({bucket,data,calls:guarded,...options}).GET(request,params);
  assert.equal(denied.status,status);
  assert.ok(!guarded.some(call=>call[0]==='storage'));
  assert.ok(!('kind' in await denied.json()));
 }
 for(const suffix of ['&metadata=1&metadata=1','&metadata=no','&metadata=1&versionId=any']){
  const rejected:unknown[][]=[];
  const response=await routeHelpers({calls:rejected}).GET(downloadRequest('documentId='+documentId+suffix),params);
  assert.equal(response.status,400);
  assert.deepEqual(rejected,[]);
 }
 const storageDenied:unknown[][]=[];
 const denied=await routeHelpers({bucket,data,calls:storageDenied,storageError:{status:403}}).GET(request,params);
 assert.equal(denied.status,403);
 assert.ok(storageDenied.some(call=>call[0]==='info'));
 assert.ok(!storageDenied.some(call=>call[0]==='download'));
 assert.equal((await denied.json()).code,'DOCUMENT_MASTER_STORAGE_DENIED');
 assert.deepEqual(metadata.privateDocumentMasterMetadata(-1,'application/pdf;\u0000internal'),{kind:'private',sizeBytes:null,contentType:null});
});

test('le fichier maître reste borné au tenant, à la fiche active et à la référence canonique',async()=>{
 const calls:unknown[][]=[];
 const {GET}=routeHelpers({calls,data:{download_url:'/api/organizations/tenant-a/generated-documents?documentId=42'}});
 const response=await GET(downloadRequest(),params);
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{href:'http://localhost:3000/api/organizations/tenant-a/generated-documents?documentId=42'});
 assert.deepEqual(calls.slice(2),[
  ['from','platform_document_catalog'],['select','download_url'],['eq','organization_id','tenant-a'],
  ['eq','id',documentId],['is','archived_at',null],
 ]);
});

test('une fiche sans fichier, inaccessible ou archivée ne révèle aucune référence',async()=>{
 for(const data of [null,{download_url:null},{download_url:'   '}]){
  const response=await routeHelpers({data}).GET(downloadRequest(),params);
  assert.equal(response.status,404);
  assert.equal('href' in await response.json(),false);
 }
 const response=await routeHelpers({dbError:Error('temporary database error')}).GET(downloadRequest(),params);
 assert.equal(response.status,503);
 assert.equal('href' in await response.json(),false);
});

test('une version historique ou une fiche ambiguë ne sélectionne pas le maître courant',async()=>{
 const version=await routeHelpers({data:{download_url:'/current.pdf'}}).GET(downloadRequest('documentId='+documentId+'&versionId='+documentId),params);
 assert.equal(version.status,404);
 assert.equal('href' in await version.json(),false);
 const calls:unknown[][]=[];
 for(const query of ['documentId='+documentId+'&versionId='+documentId+'&versionId='+documentId,'documentId='+documentId+'&documentId='+documentId]){
  const response=await routeHelpers({calls}).GET(downloadRequest(query),params);
  assert.equal(response.status,400);
  assert.equal('href' in await response.json(),false);
 }
 assert.deepEqual(calls,[]);
});

test('les références relatives et absolues same-origin restent autorisées',()=>{
 const {documentDownloadHref}=routeHelpers();
 const request='http://localhost:3000/api/organizations/asteria/documents/download-reference';
 assert.equal(documentDownloadHref('/api/organizations/id/generated-documents?documentId=1',request),'http://localhost:3000/api/organizations/id/generated-documents?documentId=1');
 assert.equal(documentDownloadHref('http://localhost:3000/files/model.pdf',request),'http://localhost:3000/files/model.pdf');
});

test('un hôte externe exige HTTPS et une allowlist serveur exacte',()=>{
 const {documentDownloadHref}=routeHelpers();
 const request='http://localhost:3000/api/documents';
 assert.equal(documentDownloadHref('https://files.p6one.com/model.pdf',request,new Set(['files.p6one.com'])),'https://files.p6one.com/model.pdf');
 assert.throws(()=>documentDownloadHref('https://files.p6one.com/model.pdf',request,new Set()),/DOCUMENT_FILE_HOST_DENIED/);
 assert.throws(()=>documentDownloadHref('https://sub.files.p6one.com/model.pdf',request,new Set(['files.p6one.com'])),/DOCUMENT_FILE_HOST_DENIED/);
 assert.throws(()=>documentDownloadHref('http://files.p6one.com/model.pdf',request,new Set(['files.p6one.com'])),/DOCUMENT_FILE_HOST_DENIED/);
});

test('credentials et protocoles non sûrs sont refusés',()=>{
 const {documentDownloadHref}=routeHelpers();
 const request='https://app.p6one.com/api/documents';
 for(const reference of ['https://user:secret@app.p6one.com/file','javascript:alert(1)','data:text/plain,secret'])
  assert.throws(()=>documentDownloadHref(reference,request,new Set(['app.p6one.com'])),/DOCUMENT_FILE_LINK_INVALID/);
});

test('les erreurs d’autorité restent mappées en 401, 403 et les pannes en 503',()=>{
 const {documentDownloadErrorStatus}=routeHelpers();
 assert.equal(documentDownloadErrorStatus(new AuthorizationError(401)),401);
 assert.equal(documentDownloadErrorStatus(new AuthorizationError(403)),403);
 assert.equal(documentDownloadErrorStatus(new AuthorizationError(404)),403);
 assert.equal(documentDownloadErrorStatus(Error('AUTH_REQUIRED')),401);
 assert.equal(documentDownloadErrorStatus(Error('DOCUMENT_READ_DENIED')),403);
 assert.equal(documentDownloadErrorStatus(Error('DOCUMENT_FILE_HOST_DENIED')),503);
 assert.equal(documentDownloadErrorStatus(Error('backend unavailable')),503);
});

const privateBucket='private-ged';
const tenant='f5600000-0000-4000-8000-000000000042';
const masterPath=tenant+'/'+documentId+'/atlas-master.pdf';
const privateReference='storage://'+privateBucket+'/'+masterPath;
const pdfFixture='public/templates/procedure-gestion-risques-onepilot.pdf';

test('version privée exacte : vérification du registre, isolement de la liaison et aucun repli catalogue',async()=>{
 const id='3149da68-c56c-4e71-92a2-1653e8cdde51';
 const pathname=tenant+'/'+documentId+'/'+id+'/exact.pdf';
 const scopedReference='storage://'+privateBucket+'/'+pathname;
 const query='documentId='+documentId+'&versionId='+id;
 const defaults={organizationId:tenant,bucket:privateBucket,data:{download_url:privateReference},storageBody:'exact bytes'};
 const calls:unknown[][]=[];
 const request=downloadRequest(query);
 const result=await routeHelpers({...defaults,calls,versionData:{private_file_reference:scopedReference}}).GET(request,params);
 assert.equal(result.status,200);
 assert.equal(result.headers.get('content-disposition'),'attachment; filename="exact.pdf"');
 assert.equal(await result.text(),'exact bytes');
 assert.deepEqual(calls.slice(7),[
  ['from','document_versions'],['select','private_file_reference:metadata->>privateFileReference'],
  ['eq','organization_id',tenant],['eq','document_id',documentId],['eq','id',id],['eq','status','ACTIVE'],
  ['storage',privateBucket],['download',pathname,'no-store',request.signal],
 ]);
 for(const reference of [privateReference,scopedReference.replace(tenant,id),scopedReference.replace(id,documentId),scopedReference.replace('exact.pdf','../exact.pdf'),scopedReference+'?token=unknown']){
  const deniedCalls:unknown[][]=[];
  const denied=await routeHelpers({...defaults,calls:deniedCalls,versionData:{private_file_reference:reference}}).GET(request,params);
  assert.equal(denied.status,404);
  assert.equal(deniedCalls.some(([kind])=>kind==='storage'),false);
 }
 const inspected=await routeHelpers({...defaults,storageInfo:{size:10,contentType:'application/pdf'},versionData:{private_file_reference:scopedReference}}).GET(downloadRequest(query+'&metadata=1'),params);
 assert.deepEqual(await inspected.json(),{documentId,versionId:id,kind:'private',sizeBytes:10,contentType:'application/pdf'});
});

test('a temporary version delegation never authorizes the master, another version, or role simulation',async()=>{
 const bucket='p6one-demo360-private';
 const versionId='3149da68-c56c-4e71-92a2-1653e8cdde51';
 const path=tenant+'/'+documentId+'/'+versionId+'/exact.pdf';
 const query='documentId='+documentId+'&versionId='+versionId;
 const options={organizationId:tenant,bucket,data:{download_url:privateReference},
  exportError:new AuthorizationError(403),versionData:{private_file_reference:'storage://'+bucket+'/'+path},storageBody:'scoped bytes'};
 const calls:unknown[][]=[];
 const allowed=await routeHelpers({...options,scopedExport:true,calls}).GET(downloadRequest(query),params);
 assert.equal(allowed.status,200);
 assert.equal(await allowed.text(),'scoped bytes');
 assert.deepEqual(JSON.parse(JSON.stringify(calls.slice(0,3))),[
  ['READ','asteria'],['EXPORT',{orgId:tenant,module:'documents',submodule:'catalogue',action:'export',authorizeMembershipRoles:false}],
  ['RPC','p6_ged_exact_version_export',{p_tenant:tenant,p_document:documentId,p_version:versionId}],
 ]);
 for(const [request,scoped,expectedCalls] of [
  [downloadRequest(query),false,['READ','EXPORT','RPC']],
  [downloadRequest(),true,['READ','EXPORT']],
  [new Request(downloadRequest(query),{headers:{Cookie:'other=1; onepilot_role_simulation=token'}}),true,['READ','EXPORT']],
 ] as const){
  const deniedCalls:unknown[][]=[];
  const denied=await routeHelpers({...options,calls:deniedCalls,scopedExport:scoped}).GET(request,params);
  assert.equal(denied.status,403);
  assert.deepEqual(deniedCalls.map(call=>call[0]),expectedCalls);
 }
});

test('a positive exact-version capability cannot override a catalogue export refusal',async()=>{
 const bucket='p6one-demo360-private';
 const versionId='3149da68-c56c-4e71-92a2-1653e8cdde51';
 const query='documentId='+documentId+'&versionId='+versionId;
 for(const code of ['EXPLICIT_DENY','NO_MEMBERSHIP','MEMBERSHIP_EXPIRED','MEMBERSHIP_INACTIVE',
  'INVALID_ROLE','GRANT_SUSPENDED','GRANT_EXPIRED'] as const){
  const calls:unknown[][]=[];
  const {GET}=routeHelpers({organizationId:tenant,bucket,calls,exportError:new AuthorizationError(403,code),scopedExport:true,
   versionData:{private_file_reference:'storage://'+bucket+'/'+tenant+'/'+documentId+'/'+versionId+'/exact.pdf'},
   storageBody:'must never be read'});
  const denied=await GET(downloadRequest(query),params);
  assert.equal(denied.status,403,code);
  assert.deepEqual(calls.map(call=>call[0]),['READ','EXPORT'],code);
  assert.equal(denied.headers.get('content-disposition'),null,code);
 }
});

test('un maître privé est diffusé en pièce jointe par la session, sans URL Storage',async()=>{
 const calls:unknown[][]=[];
 const {GET}=routeHelpers({organizationId:tenant,bucket:privateBucket,calls,data:{download_url:privateReference},storageBody:'controlled storage bytes'});
 const request=downloadRequest();
 const response=await GET(request,params);
 assert.equal(response.status,200);
 assert.equal(response.headers.get('content-disposition'),'attachment; filename="atlas-master.pdf"');
 assert.equal(response.headers.get('content-type'),'application/octet-stream');
 assert.equal(response.headers.get('x-content-type-options'),'nosniff');
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.equal(response.headers.has('location'),false);
 assert.equal(await response.text(),'controlled storage bytes');
 assert.deepEqual(calls.slice(7),[['storage',privateBucket],['download',masterPath,'no-store',request.signal]]);
});

test('le SDK Storage transmet la session et le flux PDF conserve les octets et le SHA-256',async()=>{
 const fixture=readFileSync(pdfFixture);
 const expectedHash='69d75480c1f05299fd9f48ad8a304dbe070e2f4f1744ce5d4630dcd752679146';
 const storageRequests:{url:string;authorization:string|null;signal:AbortSignal|null;cache?:RequestCache}[]=[];
 const client=createClient('https://fixture-storage.invalid','fixture-publishable-key',{
  accessToken:async()=> 'synthetic-session-token',
  global:{fetch:async(input,init)=>{
   const url=String(input);
   storageRequests.push({url,authorization:new Headers(init?.headers).get('authorization'),signal:init?.signal??null,cache:init?.cache});
   assert.equal(url,'https://fixture-storage.invalid/storage/v1/object/'+privateBucket+'/'+masterPath);
   const stream=new ReadableStream<Uint8Array>({
    start(controller){controller.enqueue(fixture.subarray(0,4096));controller.enqueue(fixture.subarray(4096));controller.close();},
   });
   return new Response(stream,{headers:{'Content-Type':'application/pdf'}});
  }},
 });
 const {GET}=routeHelpers({organizationId:tenant,bucket:privateBucket,data:{download_url:privateReference},storageClient:client.storage});
 const request=downloadRequest();
 const response=await GET(request,params);
 assert.equal(response.status,200);
 assert.equal(response.headers.get('content-disposition'),'attachment; filename="atlas-master.pdf"');
 assert.equal(response.headers.get('content-type'),'application/octet-stream');
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.equal(response.headers.has('location'),false);
 const downloaded=Buffer.from(await response.arrayBuffer());
 assert.equal(downloaded.length,11520);
 assert.equal(downloaded.subarray(0,8).toString('ascii'),'%PDF-1.4');
 assert.deepEqual(downloaded,fixture);
 assert.equal(createHash('sha256').update(downloaded).digest('hex'),expectedHash);
 assert.equal((await PDFDocument.load(downloaded)).getPageCount(),5);
 assert.deepEqual(storageRequests.map(({authorization,signal,cache})=>({authorization,signal,cache})),[
  {authorization:'Bearer synthetic-session-token',signal:request.signal,cache:'no-store'},
 ]);
});

test('aucun maître privé ne sort des périmètres de bucket, tenant et fiche',async()=>{
 for(const [reference,bucket] of [
  [privateReference,undefined],
  [privateReference,'different-bucket'],
  [privateReference.replace(tenant,documentId),privateBucket],
  [privateReference.replace(documentId,tenant),privateBucket],
  [privateReference.replace('atlas-master.pdf','../atlas-master.pdf'),privateBucket],
  [privateReference.replace('atlas-master.pdf','%2e%2e%2fatlas-master.pdf'),privateBucket],
  [privateReference+'?token=arbitrary',privateBucket],
  [privateReference.replace('atlas-master.pdf','nested/atlas-master.pdf'),privateBucket],
 ] as const){
  const calls:unknown[][]=[];
  const {GET}=routeHelpers({organizationId:tenant,bucket,calls,data:{download_url:reference}});
  const response=await GET(downloadRequest(),params);
  assert.equal(response.status,503);
  assert.equal(calls.some(([action])=>action==='storage'),false);
  assert.doesNotMatch(await response.text(),/storage:\/\/|atlas-master|private-ged/);
 }
});

test('Storage reste une autorité indépendante et ne divulgue pas ses erreurs internes',async()=>{
 for(const [storageError,status] of [
  [{status:401,statusCode:'InvalidJWT'},401],
  [{status:400,statusCode:'AccessDenied'},403],
  [{status:404,statusCode:'NoSuchKey'},404],
  [{status:404,statusCode:'NoSuchBucket'},503],
  [{status:502,statusCode:'InternalError'},503],
 ] as const){
  const {GET}=routeHelpers({organizationId:tenant,bucket:privateBucket,storageError,data:{download_url:privateReference}});
  const response=await GET(downloadRequest(),params);
  assert.equal(response.status,status);
  const result=await response.json();
  assert.equal('href' in result,false);
  assert.equal(result.code,status===403?'DOCUMENT_MASTER_STORAGE_DENIED':undefined);
  assert.equal(response.headers.has('content-disposition'),false);
 }
});

const routeJavascript=(file:string)=>ts.transpileModule(readFileSync(file,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
const documentsApi='src/app/api/organizations/[orgId]/documents';
const catalogJavascript=routeJavascript(`${documentsApi}/catalog/route.ts`);
const authorityJavascript=routeJavascript(`${documentsApi}/export-authority/route.ts`);
const downloadJavascript=routeJavascript(routePath);
type Handler=(request:Request,context:{params:Promise<{orgId:string}>})=>Response|Promise<Response>;

function masterWorkflow() {
 const fixture=readFileSync(pdfFixture);
 const actor='00000000-0000-4000-8000-000000000001';
 const calls:{path:string;authorization:string|null}[]=[];
 const decisions:AuthorizationAuditEvent[]=[];
 const grants={session:true,read:true,export:true,storage:true,archived:false};
 let readChecks=0;
 const client=createClient('https://fixture-storage.invalid','fixture-publishable-key',{
  accessToken:async()=> 'synthetic-session-token',
  global:{fetch:async(input,init)=>{
   const url=new URL(String(input));
   calls.push({path:url.pathname,authorization:new Headers(init?.headers).get('authorization')});
   if(url.pathname==='/rest/v1/platform_document_catalog'){
    assert.equal(url.searchParams.get('organization_id'),`eq.${tenant}`);
    assert.equal(url.searchParams.get('archived_at'),'is.null');
    const record={id:documentId,organization_id:tenant,code:'MASTER-42',title:'Dossier maître synthétique',download_url:privateReference};
    if(url.searchParams.get('select')==='download_url'){
     assert.equal(url.searchParams.get('id'),`eq.${documentId}`);
     return Response.json(grants.archived?[]:[{download_url:record.download_url}]);
    }
    if(url.searchParams.get('select')==='id')return Response.json(grants.archived?[]:[{id:documentId}]);
    return Response.json(grants.archived?[]:[record],{headers:{'Content-Range':grants.archived?'*/0':'0-0/1'}});
   }
   if(url.pathname==='/rest/v1/document_versions')return Response.json([]);
   assert.equal(url.pathname,`/storage/v1/object/${privateBucket}/${masterPath}`);
   if(!grants.storage)return Response.json({code:'AccessDenied',message:'private metadata'}, {status:403});
   const stream=new ReadableStream<Uint8Array>({start(controller){
    controller.enqueue(fixture.subarray(0,4096));controller.enqueue(fixture.subarray(4096));controller.close();
   }});
   return new Response(stream,{headers:{'Content-Type':'application/pdf'}});
  }},
 });
 const requireOrganizationAccess=createOrganizationAccessGuard({
  getInvitationModuleVeto: async () => false,
  getVerifiedUser:async()=>grants.session?{id:actor}:null,
  resolveOrganizationId:async reference=>reference===tenant?tenant:null,
  getMembership:async()=>({role:'reader',status:'active'}),
  getPlatformSuperadmin:async()=>null,
  getGrants:async()=>grants.export?[{moduleKey:'documents',submoduleKeys:['catalogue'],canExport:true}]:[],
  resourceBelongsToOrganization:async()=>assert.fail('Unexpected additional resource permission check'),
  audit:async event=>{decisions.push(event);},
 });
 const dependencies:Record<string,unknown>={
  'next/server':{NextResponse:{json:Response.json}},
  '@/lib/business/documentExportAuthority':documentAuthority,
  '@/lib/business/documentReferences':documentReferences,
  '@/lib/business/documentMasterMetadata':metadata,
  '@/lib/hr/resourcePagedCollection':paging,
  '@/lib/supabase/server':{createClient:async()=>client},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>{
   readChecks++;
   return grants.session?{tenants:[{id:tenant,slug:'asteria'}],allowedModules:grants.read?['documents']:[]}:null;
  }},
  '@/lib/server/authorization/requireOrganizationAccess':{requireOrganizationAccess,OrganizationAuthorizationError},
  '@/lib/server/authorization/pilotRoutes':{},
  '@/lib/projects/deliverableDocumentEvidence':{},
  '@/lib/server/projectCatalogueEvidenceRead':{readProjectCatalogueEvidence},
 };
 function handlers(javascript:string){
  const exported:Record<string,Handler>={};
  new Function('require','exports','process',javascript)((id:string)=>{
   assert.ok(Object.hasOwn(dependencies,id),`Unexpected dependency ${id}`);
   return dependencies[id];
  },exported,{env:{P6ONE_DOCUMENT_PRIVATE_BUCKET:privateBucket}});
  return exported;
 }
 const catalog=handlers(catalogJavascript),authority=handlers(authorityJavascript),download=handlers(downloadJavascript);
 const run=(handler:Handler,path:string,reference='asteria',method='GET')=>handler(
  new Request(`https://app.invalid/api/organizations/${reference}/documents/${path}`,{method}),{params:Promise.resolve({orgId:reference})},
 );
 return {fixture,actor,calls,decisions,grants,readChecks:()=>readChecks,
  catalog:()=>run(catalog.GET,'catalog'),
  authority:()=>run(authority.GET,'export-authority?action=export'),
  download:(reference='asteria',query='documentId='+documentId)=>run(download.GET,`download-reference?${query}`,reference),
  head:()=>run(download.HEAD,`download-reference?documentId=${documentId}`,'asteria','HEAD'),
  options:()=>run(download.OPTIONS,'download-reference','asteria','OPTIONS'),
 };
}

test('la fiche READ, l’autorité EXPORT et les octets privés relus passent par les handlers réels',async()=>{
 const flow=masterWorkflow();
 const read=await flow.catalog();
 assert.equal(read.status,200);
 const {rows}=await read.json();
 assert.equal(rows.length,1);
 assert.equal(rows[0].id,documentId);
 assert.equal(rows[0].fileReferenced,true);
 assert.doesNotMatch(JSON.stringify(rows),/download_url|storage:\/\/|private-ged/);
 const preflight=await flow.authority();
 assert.deepEqual(await preflight.json(),{canRead:true,canExport:true});
 flow.grants.export=false;
 const revoked=await flow.download();
 assert.equal(revoked.status,403);
 assert.equal(revoked.headers.has('content-disposition'),false);
 assert.equal(flow.calls.length,1,'after revocation the catalogue reference and bytes are untouched');
 flow.grants.export=true;
 const allowed=await flow.download();
 assert.equal(allowed.status,200);
 assert.equal(allowed.headers.get('content-disposition'),'attachment; filename="atlas-master.pdf"');
 assert.equal(allowed.headers.get('cache-control'),'private, no-store');
 assert.equal(allowed.headers.get('vary'),'Cookie');
 assert.equal(allowed.headers.has('location'),false);
 const bytes=Buffer.from(await allowed.arrayBuffer());
 assert.deepEqual(bytes,flow.fixture);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),'69d75480c1f05299fd9f48ad8a304dbe070e2f4f1744ce5d4630dcd752679146');
 assert.equal((await PDFDocument.load(bytes)).getPageCount(),5);
 assert.deepEqual(flow.calls.map(call=>call.path),['/rest/v1/platform_document_catalog','/rest/v1/platform_document_catalog',`/storage/v1/object/${privateBucket}/${masterPath}`]);
 assert.ok(flow.calls.every(call=>call.authorization==='Bearer synthetic-session-token'));
 assert.deepEqual(flow.decisions.map(({userId,organizationId,module,submodule,action,decision,reason})=>[userId,organizationId,module,submodule,action,decision,reason]),[
  [flow.actor,tenant,'documents','catalogue','export','allow','ALLOWED'],
  [flow.actor,tenant,'documents','catalogue','export','deny','GRANT_DENIED'],
  [flow.actor,tenant,'documents','catalogue','export','allow','ALLOWED'],
 ]);
 assert.doesNotMatch(JSON.stringify(flow.decisions),/private-ged|atlas-master|synthetic-session-token/);
});

test('HEAD, OPTIONS, la session absente, le tenant voisin et une version ne lancent aucun transfert maître',async()=>{
 const flow=masterWorkflow();
 const head=await flow.head(),options=await flow.options();
 assert.equal(head.status,405);
 assert.equal(options.status,204);
 assert.equal(head.headers.get('allow'),'GET, OPTIONS');
 assert.equal(options.headers.get('allow'),head.headers.get('allow'));
 assert.equal(head.body,null);
 assert.equal(options.body,null);
 assert.equal(flow.readChecks(),0);
 assert.equal((await flow.download('nexa')).status,403);
 assert.equal((await flow.download('asteria',`documentId=${documentId}&versionId=${documentId}`)).status,404);
 flow.grants.read=false;
 assert.equal((await flow.catalog()).status,403);
 assert.equal((await flow.download()).status,403);
 flow.grants.session=false;
 assert.equal((await flow.download()).status,401);
 assert.deepEqual(flow.calls.map(call=>call.path),['/rest/v1/platform_document_catalog','/rest/v1/document_versions']);
 assert.equal(flow.decisions.length,1);
});

test('l’audit EXPORT autorisé précède Storage et ne prétend pas livrer les octets après un refus',async()=>{
 const flow=masterWorkflow();
 flow.grants.archived=true;
 assert.equal((await flow.download()).status,404);
 assert.equal(flow.calls.filter(call=>call.path.startsWith('/storage/')).length,0);
 flow.grants.archived=false;
 flow.grants.storage=false;
 const response=await flow.download();
 assert.equal(response.status,403);
 assert.equal(response.headers.has('content-disposition'),false);
 const body=await response.json();
 assert.equal(body.code,'DOCUMENT_MASTER_STORAGE_DENIED');
 assert.equal('href' in body,false);
 assert.doesNotMatch(JSON.stringify(body),/private metadata|private-ged|atlas-master/);
 assert.deepEqual(flow.decisions.map(({decision,action})=>[decision,action]),[['allow','export'],['allow','export']]);
});
