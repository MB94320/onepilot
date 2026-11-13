import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {createClient} from '@supabase/supabase-js';
import {PDFDocument} from 'pdf-lib';

const routePath='src/app/api/organizations/[orgId]/documents/download-reference/route.ts';
const source=readFileSync(routePath,'utf8');

class AuthorizationError extends Error {
 readonly status:401|403|404|503;
 constructor(status:401|403|404|503){super('AUTHORIZATION');this.status=status;}
}

function routeHelpers(options:{
 readError?:Error;exportError?:Error;data?:{download_url:string|null}|null;dbError?:Error;calls?:unknown[];
 bucket?:string;organizationId?:string;storageBody?:string;storageError?:{status?:number;statusCode?:string};
 storageClient?:ReturnType<typeof createClient>['storage'];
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
  if(id.includes('documentExportAuthority'))return {documentReadAuthority:async(reference:string)=>{
   calls.push(['READ',reference]);
   if(options.readError)throw options.readError;
   return {organizationId:options.organizationId??'tenant-a'};
  }};
  if(id.includes('requireOrganizationAccess'))return {OrganizationAuthorizationError:AuthorizationError,requireOrganizationAccess:async(context:unknown)=>{
   calls.push(['EXPORT',context]);
   if(options.exportError)throw options.exportError;
  }};
  if(id.includes('supabase/server'))return {createClient:async()=>({
   from(table:string){calls.push(['from',table]);return dbQuery;},
   storage:options.storageClient??{from(bucket:string){
    calls.push(['storage',bucket]);
    return {download(path:string,_transform:undefined,parameters:{signal:AbortSignal;cache:string}){
     calls.push(['download',path,parameters.cache,parameters.signal]);
     return {asStream:async()=>({data:options.storageBody===undefined?null:new Response(options.storageBody).body,error:options.storageError??null})};
    }};
   }},
  })};
  return new Proxy({}, {get:()=>async()=>null});
 };
 runInNewContext(javascript,{module:sandboxModule,exports:sandboxModule.exports,require:requireStub,process:{env:{P6ONE_DOCUMENT_PRIVATE_BUCKET:options.bucket}},URL,Set,Error,Response});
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
 const calls:unknown[][]=[];
 for(const query of ['documentId='+documentId+'&versionId='+documentId,'documentId='+documentId+'&documentId='+documentId]){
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
