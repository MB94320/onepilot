import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {PDFDocument} from 'pdf-lib';
import {test} from 'node:test';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

import {documentCatalogueSelectionState,documentReviewFromPulseHref,qualityEvidenceDocumentHref,readDocumentPulseReturn,readQualityEvidenceReturn} from '../../src/lib/business/documentContextLinks.ts';
import {normalizeSearch} from '../../src/lib/p6-ui/search.ts';
import {documentVersionAddressPresent,documentVersionScopeDefaults} from '../../src/components/platform/documentCatalogueFilters.ts';
import {documentCatalogueWorkspaceDefaults} from '../../src/lib/business/documentReferences.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {getDocumentVersionRecoveryCopy} from '../../src/components/platform/documentToolsCopy.ts';
import {readDocumentMasterMetadata,type DocumentMasterMetadata} from '../../src/lib/business/documentMasterMetadata.ts';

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
 assert.match(source,/documentCatalogueSelectionState\(requestedDocumentId,selectionRows,catalogueSelectionReady\)/);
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
 assert.ok(source.includes('The catalogue does not confirm a physical file for this version.'));
 assert.ok(source.includes('Le catalogue ne confirme pas de fichier physique pour cette version.'));
 assert.match(source,/download-reference\?documentId=/);
 assert.doesNotMatch(source,/download-reference\?[^'"`]*versionId=/);
 assert.match(source,/Télécharger le fichier maître/);
 assert.match(source,/Download the master file/);
 assert.match(source,/masterExportReady=exportAuthority\.isSuccess&&!exportAuthority\.isFetching&&!exportAuthority\.isPlaceholderData&&exportAuthority\.data===true/);
 assert.match(source,/!masterExportReady\|\|downloading/);
 assert.match(source,/useLayoutEffect\(\(\)=>\(\)=>\{abortMasterDownload\(selectedScope\);\},\[selectedScope,masterExportReady,abortMasterDownload\]\)/);
 assert.match(source,/const storageDenied=denial\?\.code==='DOCUMENT_MASTER_STORAGE_DENIED'/);
 assert.match(source,/response\.status===401\|\|\(response\.status===403&&!storageDenied\)\)queryClient\.setQueryData\(authorityKey,false\)/);
 assert.match(source,/response\.status===401\?'auth':response\.status===403\?\(storageDenied\?'storageDenied':'denied'\):response\.status===404\?'missing':'failed'/);
 assert.match(source,/link\.download=''/);
 assert.match(source,/externalMasterScope===selectedScope&&masterExportReady&&<P6Button[^\n]+downloadMaster\(String\(selected\.id\),true,verifiedVersionId\)/);
 assert.doesNotMatch(source,/externalMaster\.href/);
});

test('invalid version contexts cannot transfer the master, while an exact verified version keeps the current-master boundary',async()=>{
 const version='a5800000-0000-4000-8000-000000000042';
 for(const versionQuery of [
  'ged_version=bad', 'ged_version=', `ged_version=${version}&ged_version=${version}`,
  `ged_compare_version=${version}`,
 ]){
  const search=new URLSearchParams('ged_document=record-a&ged_view=review&ged_review_q=Procedure&ged_origin=pulse-review&'+versionQuery);
  const address=documentVersionAddressPresent(search);
  assert.equal(address,true);
  const download=downloadHarness([],true,address,null);
  await download.run('record-a');
  await download.run('record-a',true);
  assert.equal(download.requests.length,0);
  assert.equal(download.opened(),0);
  const master=new URLSearchParams(mergeWorkspaceQuery(search,documentCatalogueWorkspaceDefaults,documentVersionScopeDefaults));
  assert.equal(documentVersionAddressPresent(master),false);
  assert.equal(master.get('ged_document'),'record-a');
  assert.equal(master.get('ged_view'),'review');
  assert.equal(master.get('ged_review_q'),'Procedure');
  assert.equal(master.get('ged_origin'),'pulse-review');
 }
 const exact=downloadHarness([Response.json({href:'http://localhost:3000/files/current-master.pdf'})],true,true,version);
 await exact.run('record-a',false,version);
 assert.equal(exact.requests.length,1);
 assert.equal(exact.requests[0].href,'/api/organizations/tenant-a/documents/download-reference?documentId=record-a');
 assert.doesNotMatch(exact.requests[0].href,/versionId/);
 await exact.run('record-a',false,'a5800000-0000-4000-8000-000000000099');
 assert.equal(exact.requests.length,1);
 assert.match(source,/selectedScope=selectedId&&\(!versionAddressPresent\|\|requestedVersion\.id\)/);
 assert.match(source,/versionAddressPresent\?<P6CoverageNotice title=\{versionRecoveryCopy\.masterTitle\}/);
 assert.match(source,/onClick=\{clearVersionAddress\}>\{versionRecoveryCopy\.master\}/);
 assert.match(source,/renderMasterDownloadActions\(versionRecoveryCopy\.downloadMaster,version\.id\)/);
 assert.match(source,/const selectDocumentVersion=\(ged_version:string\)=>\{\s*resetMasterDownload\(\);/);
 assert.match(source,/const selectDocumentComparison=\(ged_compare_version:string\)=>\{\s*resetMasterDownload\(\);/);
 assert.equal(getDocumentVersionRecoveryCopy('FR').master,'Passer au fichier maître');
 assert.equal(getDocumentVersionRecoveryCopy('EN').master,'Switch to the master file');
 assert.equal(getDocumentVersionRecoveryCopy('FR').downloadMaster,'Télécharger le fichier maître courant');
 assert.equal(getDocumentVersionRecoveryCopy('EN').downloadMaster,'Download the current master file');
});

test('switching to the master preserves the exact Pulse review and Quality evidence returns',()=>{
 const org='asteria-industries',id='a5700000-0000-4000-8000-000000000042',version='a5800000-0000-4000-8000-000000000042';
 const clear=(search:URLSearchParams)=>new URLSearchParams(mergeWorkspaceQuery(search,documentCatalogueWorkspaceDefaults,documentVersionScopeDefaults));
 const pulse=new URL(documentReviewFromPulseHref(org,id),'http://localhost').searchParams;
 pulse.set('ged_version',version);
 assert.equal(readDocumentPulseReturn(org,clear(pulse),true),readDocumentPulseReturn(org,pulse,true));
 const quality=new URL(qualityEvidenceDocumentHref(org,id,new URLSearchParams('q=procedure'),version)!,'http://localhost').searchParams;
 const href=readQualityEvidenceReturn(org,id,quality);
 assert.ok(href);
 assert.equal(new URL(href,'http://localhost').searchParams.get('quality_version'),version);
 assert.equal(readQualityEvidenceReturn(org,id,clear(quality)),href);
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

function downloadHarness(responses:(Response|Promise<Response>)[], allowed=true, versionAddress=false,versionId:string|null=null){
 const slice=source.slice(source.indexOf('  async function downloadMaster('),source.indexOf('  function renderMasterDownloadActions('));
 const javascript=ts.transpileModule(slice,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const requests:{href:string;init:RequestInit}[]=[];
 const scope=JSON.stringify(['tenant-a','record-a',versionId??'master']);
 const scopes:(string|null)[]=[];
 const navigations:{href:string;rel:string;referrerPolicy:string}[]=[];
 const feedback:unknown[]=[];
 const inspections:unknown[]=[];
 const receipts:unknown[]=[];
 const savedFiles:{name:string;href:string}[]=[];
 const objectUrls:Blob[]=[];
 const revoked:string[]=[];
 const permissions:unknown[]=[];
 const workspaceChanges:{patch:typeof documentVersionScopeDefaults;aborted:boolean|undefined}[]=[];
 const popup={closed:false,opener:{} as unknown,close(){this.closed=true;},document:{
  createElement(){return {href:'',rel:'',referrerPolicy:'',click(){navigations.push({href:this.href,rel:this.rel,referrerPolicy:this.referrerPolicy});}};},
  body:{append(){}},
 }};
 let opened=0;
 const authorityKey=['document-export-authority','tenant-a'];
 const ports={
  selectedScope:versionAddress&&!versionId?null:scope,selectedId:'record-a',requestedVersion:{id:versionId},versionAddressPresent:versionAddress,
  masterExportReady:allowed,downloading:false,downloadRequest:{current:null},
  window:{location:{origin:'http://localhost:3000'},open(){opened++;return popup;}},
  setDownloadFeedback:(value:unknown)=>feedback.push(value),setDownloadingScope:()=>{},
  setMasterDownloadReceipt:(value:unknown)=>receipts.push(value),setMasterInspection:(value:unknown)=>inspections.push(value),setInspectingScope:()=>{},
  exportAuthority:{dataUpdatedAt:500},readDocumentMasterMetadata,
  document:{createElement(){return {href:'',download:'',click(){savedFiles.push({name:this.download,href:this.href});}};}},
  URL:class extends URL{static createObjectURL(file:Blob){objectUrls.push(file);return 'blob:master';}static revokeObjectURL(value:string){revoked.push(value);}},
  setTimeout:(task:()=>void)=>task(),
  setExternalMasterScope:(value:string|null)=>scopes.push(value),orgId:'tenant-a',
  fetch:async(href:string,init:RequestInit)=>{requests.push({href,init});return responses.shift();},
  queryClient:{setQueryData:(key:unknown,value:unknown)=>permissions.push({key,value})},authorityKey,
 };
 const run=new Function(...Object.keys(ports),`${javascript}\nreturn downloadMaster;`)(...Object.values(ports)) as (id:string,openExternal?:boolean,verifiedVersionId?:string,action?:'download'|'inspect')=>Promise<void>;
 const abortSource=source.slice(source.indexOf('  const abortMasterDownload='),source.indexOf('  useLayoutEffect(()=>()=>{abortMasterDownload'));
 const abortCode=ts.transpileModule(abortSource,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const abortMasterDownload=new Function('useCallback','downloadRequest',`${abortCode}\n return abortMasterDownload;`)((value:unknown)=>value,ports.downloadRequest) as (scope:string|null)=>void;
 const clearSource=source.slice(source.indexOf('  function resetMasterDownload(){'),source.indexOf('  const reviewSelectionRequested='));
 const clearCode=ts.transpileModule(clearSource,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const clearPorts={...ports,documentVersionScopeDefaults,setWorkspace:(patch:typeof documentVersionScopeDefaults)=>{
  workspaceChanges.push({patch,aborted:requests.at(-1)?.init.signal?.aborted});
 }};
 const clearVersionAddress=new Function(...Object.keys(clearPorts),`${clearCode}\nreturn clearVersionAddress;`)(...Object.values(clearPorts)) as ()=>void;
 return {run,scope,scopes,requests,navigations,feedback,permissions,popup,receipts,savedFiles,objectUrls,revoked,inspections,opened:()=>opened,
  changeScope:()=>abortMasterDownload(scope),abortMasterDownload,clearVersionAddress,workspaceChanges,
 };
}

test('inspecting the master in the exact version scope renders only metadata, without a file or popup',async()=>{
 const inspection=downloadHarness([Response.json({kind:'private',documentId:'record-a',sizeBytes:0,contentType:'application/pdf',href:'not for display'})],true,true,'version-a');
 await inspection.run('record-a',false,'other-version','inspect');
 assert.equal(inspection.requests.length,0);
 await inspection.run('record-a',false,'version-a','inspect');
 assert.equal(inspection.requests[0].href,'/api/organizations/tenant-a/documents/download-reference?documentId=record-a&metadata=1');
 assert.equal(inspection.requests[0].init.cache,'no-store');
 assert.deepEqual(inspection.inspections,[null,{scope:inspection.scope,authorityCheckedAt:500,data:{kind:'private',sizeBytes:0,contentType:'application/pdf'}}]);
 assert.deepEqual(inspection.receipts,[]);
 assert.deepEqual(inspection.savedFiles,[]);
 assert.deepEqual(inspection.navigations,[]);
 assert.equal(inspection.opened(),0);
 const denied=downloadHarness([],false);
 await denied.run('record-a',false,undefined,'inspect');
 assert.deepEqual(denied.requests,[]);
 const forbidden=downloadHarness([Response.json({code:'DOCUMENT_MASTER_STORAGE_DENIED'},{status:403})]);
 await forbidden.run('record-a',false,undefined,'inspect');
 assert.deepEqual(forbidden.inspections,[null]);
 assert.deepEqual(forbidden.feedback.at(-1),{scope:forbidden.scope,error:'storageDenied'});
 assert.deepEqual(forbidden.permissions,[]);
 const mismatched=downloadHarness([Response.json({kind:'private',documentId:'other-record',sizeBytes:10,contentType:'application/pdf'})]);
 await mismatched.run('record-a',false,undefined,'inspect');
 assert.deepEqual(mismatched.inspections,[null]);
 assert.deepEqual(mismatched.feedback.at(-1),{scope:mismatched.scope,error:'failed'});
 const slow=Promise.withResolvers<Response>();
 const cancelled=downloadHarness([slow.promise],true,true,'version-a');
 const reading=cancelled.run('record-a',false,'version-a','inspect');
 cancelled.clearVersionAddress();
 slow.resolve(Response.json({kind:'reference',documentId:'record-a'}));
 await reading;
 assert.deepEqual(cancelled.inspections,[null,null]);
 assert.match(source,/downloadMaster\(String\(selected.id\),false,verifiedVersionId,'inspect'\)/);
 assert.match(source,/masterMetadata.kind==='reference'\?metadataCopy.linked/);
 assert.match(source,/masterInspection.authorityCheckedAt===exportAuthority.dataUpdatedAt/);
});

test('the active master controls render bilingual inspection properties and dispatch the exact selection',()=>{
 const copy=source.slice(source.indexOf('const masterMetadataCopy='),source.indexOf('const masterDownloadCopy ='));
 const controls=source.slice(source.indexOf('  function renderMasterDownloadActions('),source.indexOf('  function openReviewRecord('));
 const javascript=ts.transpileModule(copy+'\n'+controls,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022}}).outputText;
 function render(language:'FR'|'EN',masterMetadata:DocumentMasterMetadata,masterExportReady=true,fileReferenced=true){
  let inspect:(()=>void)|undefined;
  let inspectionDisabled=false;
  const calls:unknown[][]=[];
  const P6Button=({children,onClick,disabled}:React.PropsWithChildren<{onClick:()=>void;disabled:boolean}>)=>{
   if(String(children).includes(language==='FR'?'Inspecter':'Inspect current')){
    inspect=onClick;
    inspectionDisabled=disabled;
   }
   return React.createElement('button',{disabled},children);
  };
  const ports={
   React,P6Button,Download:()=>null,selected:{id:'record-a',fileReferenced},masterMetadata,masterExportReady,
   detailCopy:{disabled:'Permission',checkingDownload:'Checking'},masterCopy:{bytes:language==='FR'?'o':'B'},
   formatCount:(value:number)=>String(value),selectedScope:'scope',externalMasterScope:null,downloadError:null,
   masterDownloadReceipt:null,downloading:false,inspecting:false,downloadMaster:(...args:unknown[])=>calls.push(args),
   P6CoverageNotice:({children,title}:React.PropsWithChildren<{title:string}>)=>React.createElement('section',null,title,children),
   P6PropertyGrid:({items}:{items:{label:string;value:string}[]})=>React.createElement('dl',null,...items.flatMap(item=>[
    React.createElement('dt',{key:item.label},item.label),React.createElement('dd',{key:item.label+'-value'},item.value),
   ])),
  };
  const output=new Function(...Object.keys(ports),'language',`${javascript}\nconst metadataCopy=masterMetadataCopy[language];return renderMasterDownloadActions;`)(
   ...Object.values(ports),language,
  ) as (label:string,version:string)=>React.ReactElement|null;
  const html=renderToStaticMarkup(output('Download','version-a'));
  return {html,inspect,inspectionDisabled,calls};
 }
 const privateProperties={kind:'private',sizeBytes:0,contentType:'application/pdf'} as const;
 const english=render('EN',privateProperties);
 assert.match(english.html,/Current master properties.*<dt>Size<\/dt><dd>0 B<\/dd>.*<dt>Declared type<\/dt><dd>application\/pdf<\/dd>/);
 assert.equal(english.inspectionDisabled,false);
 assert.ok(english.inspect);
 english.inspect();
 assert.deepEqual(english.calls,[['record-a',false,'version-a','inspect']]);
 assert.match(render('FR',privateProperties).html,/Propriétés du maître courant.*Taille<\/dt><dd>0 o<\/dd>/);
 assert.match(render('EN',{kind:'reference'}).html,/The file reference is recorded/);
 assert.doesNotMatch(render('EN',{kind:'reference'}).html,/Declared type|<dt>Size<\/dt>/);
 assert.equal(render('EN',privateProperties,false).inspectionDisabled,true);
 assert.doesNotMatch(render('EN',privateProperties,true,false).html,/Inspect current master file/);
});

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

test('leaving a confirmed version closes a pending external tab before changing the URL',async()=>{
 const latest=Promise.withResolvers<Response>();
 const download=downloadHarness([Response.json({href:'https://files.example/old.pdf'}),latest.promise],true,true,'version-a');
 await download.run('record-a',false,'version-a');
 const opening=download.run('record-a',true,'version-a');
 assert.equal(download.popup.closed,false);
 download.clearVersionAddress();
 assert.deepEqual(download.workspaceChanges,[{patch:documentVersionScopeDefaults,aborted:true}]);
 assert.equal(download.popup.closed,true);
 latest.resolve(Response.json({href:'https://files.example/new.pdf'}));
 await opening;
 assert.deepEqual(download.navigations,[]);
 assert.equal(download.scopes.at(-1),null);
});

test('returning to the master record ignores pending version-scoped bytes and can start a new checked transfer',async()=>{
 const headers={'content-type':'application/octet-stream','content-disposition':'attachment; filename="qa-master.pdf"'};
 let release!:ReadableStreamDefaultController<Uint8Array>;
 const delayed=new Response(new ReadableStream<Uint8Array>({start(controller){release=controller;}}),{headers});
 const transfer=downloadHarness([delayed],true,true,'version-a');
 const pending=transfer.run('record-a',false,'version-a');
 await Promise.resolve();
 transfer.clearVersionAddress();
 assert.deepEqual(transfer.workspaceChanges,[{patch:documentVersionScopeDefaults,aborted:true}]);
 const next=downloadHarness([new Response(Uint8Array.of(2),{headers})]);
 await next.run('record-a');
 release.enqueue(Uint8Array.of(1));
 release.close();
 await pending;
 assert.deepEqual(transfer.savedFiles,[]);
 assert.deepEqual(transfer.receipts,[null,null]);
 assert.equal(next.requests.length,1);
 assert.equal(next.requests[0].init.cache,'no-store');
 assert.deepEqual(next.savedFiles,[{name:'qa-master.pdf',href:'blob:master'}]);
 assert.deepEqual(next.receipts.at(-1),{scope:next.scope,filename:'qa-master.pdf',size:1});
});

test('a verified version downloads the private PDF bytes, records size and keeps its original filename',async()=>{
 const pdf=await PDFDocument.create();
 pdf.addPage();
 const bytes=Buffer.from(await pdf.save());
 const hash=(body:ArrayBuffer|Uint8Array)=>createHash('sha256').update(Buffer.from(new Uint8Array(body))).digest('hex');
 const response=new Response(bytes,{headers:{'content-type':'application/octet-stream','content-disposition':'attachment; filename="qa-master.pdf"'}});
 const download=downloadHarness([response],true,true,'version-a');
 await download.run('record-a',false,'other-version');
 assert.equal(download.requests.length,0);
 await download.run('record-a',false,'version-a');
 assert.equal(download.requests[0].href,'/api/organizations/tenant-a/documents/download-reference?documentId=record-a');
 assert.deepEqual(download.savedFiles,[{name:'qa-master.pdf',href:'blob:master'}]);
 assert.equal(hash(await download.objectUrls[0].arrayBuffer()),hash(bytes));
 assert.deepEqual(download.revoked,['blob:master']);
 assert.deepEqual(download.receipts,[null,{scope:download.scope,filename:'qa-master.pdf',size:bytes.length}]);
});

test('zero-byte or interrupted private transfers produce neither a download nor a receipt',async()=>{
 const headers={'content-type':'application/octet-stream','content-disposition':'attachment; filename="qa-master.pdf"'};
 const empty=downloadHarness([new Response(null,{headers})]);
 await empty.run('record-a');
 assert.deepEqual(empty.savedFiles,[]);
 assert.deepEqual(empty.receipts,[null]);
 assert.deepEqual(empty.feedback.at(-1),{scope:empty.scope,error:'missing'});

 let stream!:ReadableStreamDefaultController<Uint8Array>;
 const response=new Response(new ReadableStream<Uint8Array>({start(controller){stream=controller;}}),{headers});
 const interrupted=downloadHarness([response]);
 const pending=interrupted.run('record-a');
 await Promise.resolve();
 interrupted.changeScope();
 stream.enqueue(Uint8Array.of(1));
 stream.close();
 await pending;
 assert.deepEqual(interrupted.savedFiles,[]);
 assert.deepEqual(interrupted.receipts,[null]);
});

test('loss of a verified version aborts a delayed current-master transfer while the fiche remains selected',async()=>{
 const boundarySource=source.slice(source.indexOf('function VerifiedVersionMasterActions('),source.indexOf('const reviewRecordCopy='));
 const boundaryCode=ts.transpileModule(boundarySource,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const headers={'content-type':'application/octet-stream','content-disposition':'attachment; filename="qa-master.pdf"'};
 let release!:ReadableStreamDefaultController<Uint8Array>;
 const response=new Response(new ReadableStream<Uint8Array>({start(controller){release=controller;}}),{headers});
 const transfer=downloadHarness([response,new Response(Uint8Array.of(2),{headers})],true,true,'version-a');
 let cleanup:(()=>void)|undefined;
 const action=new Function('useLayoutEffect',`${boundaryCode}\nreturn VerifiedVersionMasterActions;`)((effect:()=>()=>void)=>{cleanup=effect();}) as
  (props:{scope:string;onLeave:(scope:string)=>void;children:string})=>string;
 assert.equal(action({scope:transfer.scope,onLeave:transfer.abortMasterDownload,children:'Download the current master'}),'Download the current master');
 const pending=transfer.run('record-a',false,'version-a');
 await Promise.resolve();
 const signal=transfer.requests[0].init.signal;
 assert.ok(signal);
 transfer.abortMasterDownload('different scope');
 assert.equal(signal.aborted,false);
 assert.ok(cleanup);
 cleanup();
 assert.equal(signal.aborted,true);
 release.enqueue(Uint8Array.of(1));
 release.close();
 await pending;
 assert.deepEqual(transfer.savedFiles,[]);
 assert.deepEqual(transfer.receipts,[null]);
 action({scope:transfer.scope,onLeave:transfer.abortMasterDownload,children:'Download the current master'});
 await transfer.run('record-a',false,'version-a');
 assert.deepEqual(transfer.savedFiles,[{name:'qa-master.pdf',href:'blob:master'}]);
});
