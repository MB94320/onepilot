import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

const routePath='src/app/api/organizations/[orgId]/documents/download-reference/route.ts';
const source=readFileSync(routePath,'utf8');

class AuthorizationError extends Error {
 readonly status:401|403|404|503;
 constructor(status:401|403|404|503){super('AUTHORIZATION');this.status=status;}
}

function routeHelpers(options:{
 readError?:Error;exportError?:Error;data?:{download_url:string|null}|null;dbError?:Error;calls?:unknown[];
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
   return {organizationId:'tenant-a'};
  }};
  if(id.includes('requireOrganizationAccess'))return {OrganizationAuthorizationError:AuthorizationError,requireOrganizationAccess:async(context:unknown)=>{
   calls.push(['EXPORT',context]);
   if(options.exportError)throw options.exportError;
  }};
  if(id.includes('supabase/server'))return {createClient:async()=>({from(table:string){calls.push(['from',table]);return dbQuery;}})};
  return new Proxy({}, {get:()=>async()=>null});
 };
 runInNewContext(javascript,{module:sandboxModule,exports:sandboxModule.exports,require:requireStub,process:{env:{}},URL,Set,Error});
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
