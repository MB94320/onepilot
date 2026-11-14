import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';
import {financeDocumentContextRows,financeDocumentLibraryHref,getFinanceDocumentContextCopy} from '../../src/lib/finance/documentNavigation.ts';

const documentId='11111111-1111-4111-8111-111111111111';
const versionId='22222222-2222-4222-8222-222222222222';

test('Finance Documents opens the exact authorized GED fiche and version after reload',()=>{
 const href=financeDocumentLibraryHref('asteria industries',new URLSearchParams({
  ged_layout:'table',ged_q:'  Facture Atlas  ',ged_document:documentId.toUpperCase(),ged_version:versionId,
  next:'https://example.invalid',returnTo:'/admin',
 }));
 const url=new URL(href,'http://localhost');
 assert.equal(url.pathname,'/asteria%20industries/documents/bibliotheque');
 assert.deepEqual(Object.fromEntries(url.searchParams),{
  ged_module:'finance',ged_origin:'finance-documents',ged_layout:'table',ged_q:'Facture Atlas',
  ged_document:documentId,ged_version:versionId,
 });
 assert.equal(url.searchParams.has('next'),false);
 assert.equal(url.searchParams.has('returnTo'),false);
});

test('ambiguous or invalid fiche/version requests cannot silently widen to a selected record',()=>{
 const repeated=new URLSearchParams();
 repeated.append('ged_document',documentId);
 repeated.append('ged_document',documentId);
 repeated.append('ged_version',versionId);
 repeated.append('ged_version',versionId);
 const target=new URL(financeDocumentLibraryHref('asteria',repeated),'http://localhost');
 assert.deepEqual(target.searchParams.getAll('ged_document'),['invalid','invalid']);
 assert.deepEqual(target.searchParams.getAll('ged_version'),['invalid','invalid']);

 const invalid=new URL(financeDocumentLibraryHref('asteria',new URLSearchParams({ged_document:'../admin',ged_version:versionId})),'http://localhost');
 assert.deepEqual(invalid.searchParams.getAll('ged_document'),['invalid']);
 assert.equal(invalid.searchParams.get('ged_version'),versionId);
 const versionWithoutFiche=new URL(financeDocumentLibraryHref('asteria',new URLSearchParams({ged_version:versionId})),'http://localhost');
 assert.equal(versionWithoutFiche.searchParams.has('ged_version'),false);
});

test('Finance context resolves fiche identifiers only inside the canonical Finance document slice',()=>{
 const rows=[
  {id:documentId,module_key:'finance'},
  {id:'quality-document',module_key:'quality'},
  {id:'unscoped-document',module_key:null},
 ];
 assert.deepEqual(financeDocumentContextRows(rows),[rows[0]]);
});

test('the active route crosses Finance then Documents guards and exposes a bilingual governed return',()=>{
 const page=readFileSync('src/app/[orgId]/(protected)/finance/documents/route.ts','utf8');
 const financeLayout=readFileSync('src/app/[orgId]/(protected)/finance/layout.tsx','utf8');
 const documentsLayout=readFileSync('src/app/[orgId]/(protected)/documents/layout.tsx','utf8');
 const catalogue=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(page,/getUiContext\(orgId\)/);
 assert.match(page,/context\.tenants\.some\(\(\{id,slug\}\)=>id===orgId\|\|slug===orgId\)/);
 assert.match(page,/!context\.allowedModules\.includes\('finance'\)/);
 assert.match(page,/financeDocumentLibraryHref\(orgId,request\.nextUrl\.searchParams\)/);
 assert.match(page,/status:307/);
 assert.match(page,/TENANT_DENIED/);
 assert.match(page,/MODULE_DENIED/);
 assert.match(page,/status:503/);
 assert.match(financeLayout,/moduleKey="finance"/);
 assert.match(documentsLayout,/moduleKey="documents"/);
 assert.match(catalogue,/mode==='library'.*financeOrigin\.length===1&&financeOrigin\[0\]==='finance-documents'/);
 assert.match(catalogue,/allowedModules\.includes\('finance'\)/);
 assert.match(catalogue,/active\.id===orgId\|\|active\.slug===orgId/);
 assert.match(catalogue,/contextReturn=pulseReturn\?\?/);
 assert.match(catalogue,/financeContextCopy\.description/);
 assert.match(catalogue,/selectionRows=financeContext\?financeDocumentContextRows\(rows\):rows/);
 assert.match(catalogue,/documentCatalogueSelectionState\(requestedDocumentId,selectionRows,catalogueSelectionReady\)/);
 assert.equal(getFinanceDocumentContextCopy('FR').back,'Retour à Finance');
 assert.equal(getFinanceDocumentContextCopy('EN').back,'Back to Finance');
});

test('the Finance alias sends the governed redirect and fails closed before any GED navigation',async()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/finance/documents/route.ts','utf8');
 const script=ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 let context:unknown=null;
 const references:string[]=[];
 const modules:Record<string,unknown>={
  '@/lib/finance/documentNavigation':{financeDocumentLibraryHref},
  '@/lib/server/auth/uiContext':{getUiContext:async(reference:string)=>{
   references.push(reference);
   if(context instanceof Error)throw context;
   return context;
  }},
 };
 const exports={} as {GET:(request:{nextUrl:URL},context:{params:Promise<{orgId:string}>})=>Promise<Response>};
 new Function('require','exports',script)((id:string)=>modules[id],exports);
 const request=(orgId='asteria',search='')=>exports.GET({nextUrl:new URL('http://localhost/'+orgId+'/finance/documents'+search)},{params:Promise.resolve({orgId})});
 assert.equal((await request()).headers.get('location'),'/login');
 const tenants=[{id:'tenant-id',slug:'asteria'}];
 context={tenants,allowedModules:['documents']};
 assert.equal((await request()).headers.get('location'),'/access-denied?code=MODULE_DENIED');
 context={tenants,allowedModules:['finance']};
 assert.equal((await request('nexa')).headers.get('location'),'/access-denied?code=TENANT_DENIED');
 const result=await request('asteria','?ged_layout=table&ged_q=Atlas');
 assert.equal(result.status,307);
 assert.equal(result.headers.get('location'),'/asteria/documents/bibliotheque?ged_module=finance&ged_origin=finance-documents&ged_layout=table&ged_q=Atlas');
 assert.equal(result.headers.get('cache-control'),'no-store');
 context=Error('TENANT_DENIED');
 assert.equal((await request('nexa')).headers.get('location'),'/access-denied?code=TENANT_DENIED');
 context=Error('SOURCE_OF_TRUTH_UNAVAILABLE');
 const unavailable=await request();
 assert.equal(unavailable.status,503);
 assert.equal(unavailable.headers.get('location'),null);
 assert.deepEqual(references,['asteria','asteria','nexa','asteria','nexa','asteria']);
});
