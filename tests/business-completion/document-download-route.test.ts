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

function routeHelpers(){
 const instrumented=source
  .replace('function documentDownloadHref(','export function documentDownloadHref(')
  .replace('function documentDownloadErrorStatus(','export function documentDownloadErrorStatus(');
 const javascript=ts.transpileModule(instrumented,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const sandboxModule={exports:{} as Record<string,unknown>};
 const requireStub=(id:string)=>{
  if(id==='next/server')return {NextResponse:{json:()=>null}};
  if(id.includes('requireOrganizationAccess'))return {OrganizationAuthorizationError:AuthorizationError,requireOrganizationAccess:async()=>null};
  return new Proxy({}, {get:()=>async()=>null});
 };
 runInNewContext(javascript,{module:sandboxModule,exports:sandboxModule.exports,require:requireStub,process:{env:{}},URL,Set,Error});
 return sandboxModule.exports as {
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
