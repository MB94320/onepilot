import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';

import {documentCatalogueSelectionState} from '../../src/lib/business/documentContextLinks.ts';
import {normalizeSearch} from '../../src/lib/p6-ui/search.ts';

const source=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');

test('catalogue deep links never broaden the tenant-scoped result when a fiche is inaccessible',()=>{
 const rows=[{id:'doc-a'},{id:'doc-b'}];
 assert.equal(documentCatalogueSelectionState('',rows,true),'none');
 assert.equal(documentCatalogueSelectionState('doc-a',rows,false),'loading');
 assert.equal(documentCatalogueSelectionState('doc-a',rows,true),'accessible');
 assert.equal(documentCatalogueSelectionState('doc-private',rows,true),'unavailable');
 assert.equal(documentCatalogueSelectionState('  doc-b  ',rows,true),'accessible');
});

test('the active GED catalogue explains inaccessible fiches and clears only navigation context',()=>{
 assert.match(source,/const selectionRows=financeContext\?financeDocumentContextRows\(rows\):rows/);
 assert.match(source,/documentCatalogueSelectionState\(requestedDocumentId,selectionRows,catalogueReady\)/);
 assert.match(source,/selectionState==='unavailable'&&<P6CoverageNotice/);
 assert.match(source,/setWorkspace\(\{ged_document:row\?String\(row\.id\):"",ged_version:"",ged_compare_version:""\}\)/);
 for(const label of [
  'Fiche inaccessible','Retour au catalogue accessible',
  'Record inaccessible','Return to the accessible catalogue',
 ])assert.ok(source.includes(label),label);
 assert.doesNotMatch(source,/selectionState==='unavailable'[\s\S]{0,500}(?:supabase|fetch\()/);
});

test('selecting a version does not misrepresent the current master download as that exact file',()=>{
 assert.match(source,/verifiedSelectionNotice=\{<P6CoverageNotice/);
 assert.doesNotMatch(source,/workspace\.ged_version&&<P6CoverageNotice/);
 assert.ok(source.includes('ne prouve pas le fichier de cette version exacte'));
 assert.ok(source.includes('does not prove a file for that exact version'));
 assert.match(source,/download-reference\?documentId=/);
 assert.doesNotMatch(source,/download-reference\?[^'"`]*versionId=/);
 assert.match(source,/Télécharger le fichier maître/);
 assert.match(source,/Download the master file/);
 assert.match(source,/exportAuthority\.data!==true\|\|downloading/);
 assert.match(source,/const storageDenied=denial\?\.code==='DOCUMENT_MASTER_STORAGE_DENIED'/);
 assert.match(source,/response\.status===401\|\|\(response\.status===403&&!storageDenied\)\)queryClient\.setQueryData\(authorityKey,false\)/);
 assert.match(source,/response\.status===401\?'auth':response\.status===403\?\(storageDenied\?'storageDenied':'denied'\):response\.status===404\?'missing':'failed'/);
 assert.match(source,/link\.download=''/);
 assert.match(source,/externalMasterScope===selectedScope&&exportAuthority\.data===true&&<P6Button[^\n]+downloadMaster\(String\(selected\.id\),true\)/);
 assert.doesNotMatch(source,/externalMaster\.href/);
});

test('catalogue results use accent-insensitive search and restore the row or card focus on returning from a fiche',()=>{
 assert.equal(normalizeSearch('Procédure Équipe').includes(normalizeSearch('procedure equipe')),true);
 assert.match(source,/const searchNeedle=normalizeSearch\(search\)/);
 assert.match(source,/const haystack = normalizeSearch\(columns\.map/);
 assert.equal(source.match(/data-ged-result=\{String\(row\.id\)\}/g)?.length,2);
 assert.match(source,/matching\?\.closest<HTMLElement>\('tr'\)\?\?matching\?\.querySelector<HTMLElement>\('button'\)/);
 assert.match(source,/searchInput\?\.getClientRects\(\)\.length\?searchInput:catalogue/);
 assert.match(source,/requestAnimationFrame\(\(\)=>\{[\s\S]{0,850}target\?\.focus\(\)/);
});

function downloadHarness(responses:(Response|Promise<Response>)[], allowed=true){
 const slice=source.slice(source.indexOf('  async function downloadMaster('),source.indexOf('  function openReviewRecord('));
 const javascript=ts.transpileModule(slice,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const requests:{href:string;init:RequestInit}[]=[];
 const scope=JSON.stringify(['tenant-a','record-a']);
 const scopes:(string|null)[]=[];
 const navigations:{href:string;rel:string;referrerPolicy:string}[]=[];
 const feedback:unknown[]=[];
 const permissions:unknown[]=[];
 const popup={closed:false,opener:{} as unknown,close(){this.closed=true;},document:{
  createElement(){return {href:'',rel:'',referrerPolicy:'',click(){navigations.push({href:this.href,rel:this.rel,referrerPolicy:this.referrerPolicy});}};},
  body:{append(){}},
 }};
 let opened=0;
 const authorityKey=['document-export-authority','tenant-a'];
 const ports={
  selectedScope:scope,selectedId:'record-a',exportAuthority:{data:allowed},downloading:false,downloadRequest:{current:null},
  window:{location:{origin:'http://localhost:3000'},open(){opened++;return popup;}},
  setDownloadFeedback:(value:unknown)=>feedback.push(value),setDownloadingScope:()=>{},
  setExternalMasterScope:(value:string|null)=>scopes.push(value),orgId:'tenant-a',
  fetch:async(href:string,init:RequestInit)=>{requests.push({href,init});return responses.shift();},
  queryClient:{setQueryData:(key:unknown,value:unknown)=>permissions.push({key,value})},authorityKey,
 };
 const run=new Function(...Object.keys(ports),`${javascript}\nreturn downloadMaster;`)(...Object.values(ports)) as (id:string,openExternal?:boolean)=>Promise<void>;
 return {run,scope,scopes,requests,navigations,feedback,permissions,popup,opened:()=>opened,
  changeScope:()=>{(ports.downloadRequest.current as {controller:AbortController}|null)?.controller.abort();},
 };
}

test('opening an external master requires a second fresh authorization and uses the latest authorized reference',async()=>{
 const download=downloadHarness([Response.json({href:'https://files.example/old.pdf'}),Response.json({href:'https://files.example/new.pdf'})]);
 await download.run('record-a');
 assert.equal(download.opened(),0);
 assert.deepEqual(download.scopes,[null,download.scope]);
 assert.deepEqual(download.navigations,[]);
 await download.run('record-a',true);
 assert.equal(download.opened(),1);
 assert.equal(download.popup.opener,null);
 assert.deepEqual(download.navigations,[{href:'https://files.example/new.pdf',rel:'noopener noreferrer',referrerPolicy:'no-referrer'}]);
 assert.equal(download.scopes.at(-1),null);
 assert.equal(download.requests.length,2);
 for(const {href,init} of download.requests){
  assert.equal(href,'/api/organizations/tenant-a/documents/download-reference?documentId=record-a');
  assert.equal(init.cache,'no-store');
  assert.equal(init.credentials,'same-origin');
  assert.ok(init.signal instanceof AbortSignal);
 }
});

test('a stale or revoked master never navigates the external tab',async()=>{
 const download=downloadHarness([Response.json({href:'https://files.example/old.pdf'}),Response.json({code:'DOCUMENT_EXPORT_DENIED'},{status:403})]);
 await download.run('record-a');
 await download.run('other-record',true);
 assert.equal(download.opened(),0);
 await download.run('record-a',true);
 assert.equal(download.opened(),1);
 assert.deepEqual(download.navigations,[]);
 assert.equal(download.popup.closed,true);
 assert.deepEqual(download.feedback.at(-1),{scope:download.scope,error:'denied'});
 assert.deepEqual(download.permissions,[{key:['document-export-authority','tenant-a'],value:false}]);
 const denied=downloadHarness([],false);
 await denied.run('record-a',true);
 assert.equal(denied.opened(),0);
 assert.equal(denied.requests.length,0);
});

test('a pending master response is ignored after leaving the document or tenant',async()=>{
 const fresh=Promise.withResolvers<Response>();
 const download=downloadHarness([Response.json({href:'https://files.example/old.pdf'}),fresh.promise]);
 await download.run('record-a');
 const opening=download.run('record-a',true);
 download.changeScope();
 fresh.resolve(Response.json({href:'https://files.example/new.pdf'}));
 await opening;
 assert.equal(download.requests.at(-1)?.init.signal?.aborted,true);
 assert.deepEqual(download.navigations,[]);
 assert.equal(download.popup.closed,true);
});
