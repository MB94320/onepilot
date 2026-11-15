import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import {documentPulseCatalogueReturnHref,documentPulseReviewHref,documentPulseReviewSelection,documentPulseSearchHref,documentReviewFromPulseHref,readDocumentPulseReturn,readDocumentCatalogueVersion,documentVersionComparison} from '../../src/lib/business/documentContextLinks.ts';
import {documentCataloguePath,documentCatalogueWorkspaceDefaults} from '../../src/lib/business/documentReferences.ts';
import {ambiguousPulseParameters,pulseWorkspaceDefaults} from '../../src/lib/business/assistantPreparationContext.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {documentPulseVersionContinuation,documentPulseVersionSearchLink,pulseDocumentVersionReturnHref} from '../../src/lib/business/documentVersionPulseNavigation.ts';

const documentId='f5700000-0000-4000-8000-000000000042';

test('the Pulse version return preserves its original search and page only while the same exact version is confirmed',()=>{
 const tenant='asteria-industries';
 const version='f5800000-0000-4000-8000-000000000042';
 const different='f5800000-0000-4000-8000-000000000043';
 const href=pulseDocumentVersionReturnHref(tenant,documentId,version,'PROC-42',3);
 assert.ok(href);
 const source=new URL(href,'https://p6one.invalid').searchParams;
 source.set('ged_q','Unrelated catalogue search');
 const continueFrom=(query:URLSearchParams,verified=version)=>documentPulseVersionContinuation(readDocumentPulseReturn(tenant,query,false),query,documentId,verified);
 const expected=documentPulseSearchHref(tenant,'PROC-42',3,documentId)+`&assistant_search_version=${version}`;
 assert.equal(continueFrom(new URLSearchParams(source.toString())),expected);
 assert.equal(continueFrom(source,different),null);
 for(const [key,value] of [['ged_document',''],['ged_version',''],['ged_version',different],['ged_pulse_version',different],['ged_origin','quality-evidence'],['ged_pulse_review_document',documentId]]){
  const changed=new URLSearchParams(source);
  if(value)changed.set(key,value);else changed.delete(key);
  assert.equal(continueFrom(changed),null,`${key} ${value}`);
 }
 for(const key of ['ged_origin','ged_document','ged_version','ged_pulse_version','ged_pulse_search_document']){
  const duplicate=new URLSearchParams(source);
  duplicate.append(key,source.get(key)??'');
  assert.equal(continueFrom(duplicate),null,key);
 }
 const closed=new URLSearchParams(mergeWorkspaceQuery(source,documentCatalogueWorkspaceDefaults,{ged_version:'',ged_document:''}));
 assert.equal(readDocumentPulseReturn(tenant,closed,false),documentPulseSearchHref(tenant,'PROC-42',3,documentId));
});

test('a freshly confirmed version of the same GED record can open in the same Pulse search and page',()=>{
 const tenant='asteria-industries';
 const original='f5800000-0000-4000-8000-000000000042',selected='f5800000-0000-4000-8000-000000000043';
 const href=pulseDocumentVersionReturnHref(tenant,documentId,original,'ORIGINAL-QUERY',3);
 assert.ok(href);
 const source=new URL(href,'https://p6one.invalid').searchParams;
 source.set('ged_version',selected);
 source.set('ged_q','Unrelated catalogue search');
 const read=(query:URLSearchParams,verified=selected)=>documentPulseVersionSearchLink(readDocumentPulseReturn(tenant,query,false),query,documentId,verified);
 const expected=documentPulseSearchHref(tenant,'ORIGINAL-QUERY',3,documentId)+`&assistant_search_version=${selected}`;
 assert.deepEqual(read(source),{href:expected,resume:false});
 const fromRecord=new URLSearchParams(source);
 fromRecord.delete('ged_pulse_version');
 assert.deepEqual(read(fromRecord),{href:expected,resume:false});
 assert.equal(read(source,original),null);
 for(const [param,value] of [['ged_document',selected],['ged_pulse_search_document',selected],['ged_pulse_version','bad-version'],['ged_pulse_review_document',documentId]]){
  const changed=new URLSearchParams(source);
  changed.set(param,value);
  assert.equal(read(changed),null,param);
 }
 for(const key of ['ged_pulse_q','ged_pulse_page','ged_document','ged_version','ged_pulse_search_document','ged_pulse_version']){
  const duplicate=new URLSearchParams(source);
  duplicate.append(key,source.get(key)??'');
  assert.equal(read(duplicate),null,key);
 }
});

test('Pulse return URL restores the exact GED search intention',()=>{
 assert.equal(documentPulseSearchHref('asteria-industries',' PROC-42 '),
  '/asteria-industries/documents/automatisations?assistant_domain=ged&assistant_intent=ged-find&assistant_document=PROC-42&assistant_document_search=open');
 assert.equal(new URL(documentPulseSearchHref('nexa conseil','x'.repeat(121)),'http://localhost').searchParams.has('assistant_document'),false);
 for(const invalid of ['', '\nPROC-42','PROC-42\t']){
  const url=new URL(documentPulseSearchHref('nexa conseil',invalid),'http://localhost');
  assert.equal(url.searchParams.has('assistant_document'),false);
  assert.equal(url.searchParams.has('assistant_document_search'),false);
 }
});

test('catalogue fiche, exact version and search survive F5 while closing preserves results',()=>{
 const versionId='f5800000-0000-4000-8000-000000000042';
 const href=documentCataloguePath('asteria-industries',documentId,'PROC-42')+'&ged_version='+versionId;
 const initial=new URL(href,'http://localhost').searchParams;
 const restored=readWorkspaceQuery(initial,documentCatalogueWorkspaceDefaults);
 assert.equal(restored.ged_q,'PROC-42');
 assert.equal(restored.ged_document,documentId);
 assert.equal(restored.ged_version,versionId);
 const closed=new URLSearchParams(mergeWorkspaceQuery(initial,documentCatalogueWorkspaceDefaults,{ged_document:'',ged_version:''}));
 assert.equal(closed.get('ged_q'),'PROC-42');
 assert.equal(closed.has('ged_document'),false);
 assert.equal(closed.has('ged_version'),false);
});

test('review keeps the workflow, catalogue filters and fiche context across selection and refresh',()=>{
 const original=new URLSearchParams('ged_view=review&ged_module=quality&ged_q=PROC-42');
 const open=new URLSearchParams(mergeWorkspaceQuery(original,documentCatalogueWorkspaceDefaults,{ged_document:documentId,ged_version:''}));
 const version='f5800000-0000-4000-8000-000000000042';
 const versionOpen=new URLSearchParams(mergeWorkspaceQuery(open,documentCatalogueWorkspaceDefaults,{ged_version:version}));
 assert.equal(readWorkspaceQuery(versionOpen,documentCatalogueWorkspaceDefaults).ged_version,version);
 assert.equal(versionOpen.get('ged_document'),documentId);
 const back=new URLSearchParams(mergeWorkspaceQuery(versionOpen,documentCatalogueWorkspaceDefaults,{ged_document:'',ged_version:''}));
 assert.deepEqual([...back],[...original]);
});

test('Pulse review returns to the same tenant and reopened review intention after GED',()=>{
 const path=documentReviewFromPulseHref('nexa conseil',documentId);
 const url=new URL(path,'http://localhost');
 assert.equal(url.pathname,'/nexa%20conseil/documents/bibliotheque');
 assert.equal(url.searchParams.get('ged_document'),documentId);
 assert.equal(url.searchParams.get('ged_view'),'review');
 assert.equal(url.searchParams.get('ged_origin'),'pulse-review');
 assert.equal(url.searchParams.get('ged_pulse_review_document'),documentId);
 assert.equal(documentPulseReviewHref('nexa conseil'),'/nexa%20conseil/documents/automatisations?assistant_domain=ged&assistant_intent=ged-review&assistant_review=open');
 const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 const pulse=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.equal(documentPulseCatalogueReturnHref('nexa conseil','pulse-review',true,'PROC-42'),documentPulseReviewHref('nexa conseil'));
 assert.equal(documentPulseCatalogueReturnHref('nexa conseil','pulse-review',false,'PROC-42'),null);
 assert.match(page,/readDocumentPulseReturn\(orgId,searchParams,isReview\)/);
 assert.match(pulse,/reviewOpen=workspace\.assistant_review==='open'&&intent\?\.read==="review"/);
 assert.match(pulse,/enabled:reviewOpen&&canReadDocuments/);
});

test('Pulse review restores the exact source cursor after F5 without accepting a second GED selection',()=>{
 const org='nexa-conseil',path=documentReviewFromPulseHref(org,documentId);
 const original=new URL(path,'http://localhost').searchParams;
 const href=readDocumentPulseReturn(org,original,true);
 assert.ok(href);
 const target=new URL(href,'http://localhost');
 assert.equal(target.pathname,'/nexa-conseil/documents/automatisations');
 const reopened=readWorkspaceQuery(new URLSearchParams(target.search),pulseWorkspaceDefaults);
 assert.equal(reopened.assistant_intent,'ged-review');
 assert.equal(reopened.assistant_review,'open');
 assert.equal(reopened.assistant_review_document,documentId);
 const closed=new URLSearchParams(mergeWorkspaceQuery(original,documentCatalogueWorkspaceDefaults,{ged_document:''}));
 assert.equal(readDocumentPulseReturn(org,closed,true),href);
 const other='f5700000-0000-4000-8000-000000000043';
 const changed=new URLSearchParams(mergeWorkspaceQuery(original,documentCatalogueWorkspaceDefaults,{ged_document:other}));
 assert.equal(readDocumentPulseReturn(org,changed,true),documentPulseReviewHref(org));
 const ambiguous=new URLSearchParams(original);
 ambiguous.append('ged_pulse_review_document',other);
 assert.equal(readDocumentPulseReturn(org,ambiguous,true),null);
 const malicious=new URLSearchParams(original);
 malicious.set('ged_pulse_review_document','https://outside.invalid');
 assert.equal(readDocumentPulseReturn(org,malicious,true),null);
 target.searchParams.append('assistant_review_document',other);
 assert.deepEqual(ambiguousPulseParameters(target.searchParams),['assistant_review_document']);
});

test('the Pulse review cursor highlights only a unique, currently authorized queue entry',()=>{
 const row={id:documentId,code:'PROC-42',title:'Actual title'};
 assert.equal(documentPulseReviewSelection([row],documentId),row);
 assert.equal(documentPulseReviewSelection([],documentId),null);
 assert.equal(documentPulseReviewSelection([row,{...row}],documentId),null);
 assert.equal(documentPulseReviewSelection([row],'../../outside'),null);
 const pulse=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(pulse,/reviewSelectionReady=reviewOpen&&canReadDocuments&&review.isSuccess&&!review.isFetching&&!review.isPlaceholderData/);
 assert.match(pulse,/documentPulseReviewSelection\(entries,workspace.assistant_review_document\)/);
 assert.match(pulse,/reviewSelection&&<P6CoverageNotice title=\{copy.reviewSource\}/);
 assert.match(pulse,/reviewSelectionReady&&workspace.assistant_review_document&&!reviewSelection/);
 assert.match(pulse,/assistant_review_document:'',assistant_review_version:''\}\)/);
 assert.match(pulse,/The original record is no longer in the accessible review queue/);
 assert.match(pulse,/La fiche d’origine ne figure plus dans la file de revue accessible/);
});

test('GED fiche exposes contextual return, version history and inaccessible-source recovery',()=>{
 const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(page,/const selectionRows=financeContext\?financeDocumentContextRows\(rows\):rows/);
 assert.match(page,/catalogueSelectionReady\?selectionRows\.find\(row=>row\.id===requestedDocumentId\)\?\?null/);
 assert.match(page,/P6DocumentVersionHistory orgId=\{orgId\} documentId=\{String\(selected\.id\)\} selectedVersionId=\{requestedVersion\.id\} onSelectVersion=\{selectDocumentVersion\}/);
 assert.match(page,/const backToList=isReview\?reviewCopy\.back:detailCopy\.backToResults/);
 assert.match(page,/onClick=\{\(\)=>setSelected\(null\)\}>\{backToList\}/);
 assert.match(page,/readDocumentPulseReturn\(orgId,searchParams,isReview\)/);
 assert.match(page,/selectionState==='unavailable'&&<P6CoverageNotice/);
 assert.doesNotMatch(page,/workspace\.ged_document&&!selected&&<P6EmptyState/);
 assert.ok(page.includes('Back to P6ONE Pulse search'));
 assert.ok(page.includes('Retour à la recherche P6ONE Pulse'));
});

test('Pulse return preserves its original search while library filters and fiche selection change',()=>{
 const source=new URL(documentCataloguePath('nexa-conseil',documentId,'PROC-42','pulse-search'),'http://localhost').searchParams;
 assert.equal(source.get('ged_pulse_q'),'PROC-42');
 const changed=new URLSearchParams(mergeWorkspaceQuery(source,documentCatalogueWorkspaceDefaults,{ged_q:'Other search',ged_document:'',ged_version:''}));
 assert.equal(changed.get('ged_q'),'Other search');
 assert.equal(changed.has('ged_document'),false);
 assert.equal(readDocumentPulseReturn('nexa-conseil',changed,false),documentPulseSearchHref('nexa-conseil','PROC-42',1,documentId));
 changed.delete('ged_q');
 assert.equal(readDocumentPulseReturn('nexa-conseil',changed,false),documentPulseSearchHref('nexa-conseil','PROC-42',1,documentId));
 assert.equal(readDocumentPulseReturn('nexa-conseil',new URLSearchParams('ged_origin=pulse-search&ged_q=legacy'),false),documentPulseSearchHref('nexa-conseil','legacy'));
 changed.append('ged_pulse_q','AMBIGUOUS');
 assert.equal(readDocumentPulseReturn('nexa-conseil',changed,false),null);
 assert.equal(readDocumentPulseReturn('nexa-conseil',new URLSearchParams('ged_origin=pulse-review&ged_origin=pulse-review'),true),null);
 const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(page,/const contextReturn=pulseReturn\?\?/);
 assert.match(page,/actions=\{contextReturn&&<Link[^\n]*href=\{contextReturn\.href\}/);
 assert.match(page,/setWorkspace\(\{\.\.\.pulseOrigin\(\),ged_q\}\)/);
 assert.match(page,/setWorkspace\(\{\.\.\.pulseOrigin\(\),\.\.\.documentCatalogueScopeDefaults/);
 assert.match(page,/catalogueReady&&requestedDocumentValues\.length>1\?'unavailable'/);
});

test('Pulse search return keeps the exact original fiche through version history and rejects an unrelated cursor',()=>{
 const org='orion-freelance',version='a5800000-0000-4000-8000-000000000042';
 const address=new URL(documentCataloguePath(org,documentId,'PROC-42','pulse-search',2),'http://localhost').searchParams;
 assert.equal(address.get('ged_pulse_search_document'),documentId);
 address.set('ged_version',version);
 const restored=new URLSearchParams(address.toString());
 const result=readDocumentPulseReturn(org,restored,false);
 assert.equal(result,documentPulseSearchHref(org,'PROC-42',2,documentId));
 const pulse=new URL(result!,'http://localhost').searchParams;
 assert.equal(pulse.get('assistant_search_document'),documentId);
 pulse.append('assistant_search_document',documentId);
 assert.deepEqual(ambiguousPulseParameters(pulse),['assistant_search_document']);
 restored.set('ged_document','f5700000-0000-4000-8000-000000000043');
 assert.equal(readDocumentPulseReturn(org,restored,false),documentPulseSearchHref(org,'PROC-42',2));
 restored.append('ged_pulse_search_document',documentId);
 assert.equal(readDocumentPulseReturn(org,restored,false),null);
});

test('only a fiche opened from a confirmed Pulse search offers a Pulse return',()=>{
 const query='PROC-42';
 const origin = new URL(documentCataloguePath('nexa-conseil',documentId,query,'pulse-search'),'http://localhost').searchParams;
 assert.equal(documentPulseCatalogueReturnHref('nexa-conseil',origin.get('ged_origin')??'',false,query),documentPulseSearchHref('nexa-conseil',query));
 assert.equal(documentPulseCatalogueReturnHref('nexa-conseil','',false,query),null);
 assert.equal(documentPulseCatalogueReturnHref('nexa-conseil','pulse-search',true,query),null);
});

test('GED comparison survives refresh only for two distinct versions from the current authorized history',()=>{
 const selected='a5800000-0000-4000-8000-000000000042';
 const other='a5800000-0000-4000-8000-000000000041';
 const href=new URL(documentCataloguePath('asteria-industries',documentId,'PROC-42'),'http://localhost');
 const query=new URLSearchParams(mergeWorkspaceQuery(href.searchParams,documentCatalogueWorkspaceDefaults,{ged_version:selected,ged_compare_version:other}));
 assert.equal(readDocumentCatalogueVersion(query).id,selected);
 assert.equal(readDocumentCatalogueVersion(query,'ged_compare_version').id,other);
 const history=[{id:selected,number:2,status:'active',createdAt:'2026-01-01T00:00:00Z'},{id:other,number:1,status:'draft',createdAt:'2025-01-01T00:00:00Z'}];
 assert.deepEqual(documentVersionComparison(history,selected,other),{selected:history[0],comparison:history[1]});
 assert.equal(documentVersionComparison(history,selected,selected),null);
 assert.equal(documentVersionComparison([history[0]],selected,other),null);
 assert.equal(documentVersionComparison([...history,history[0]],selected,other),null);
 query.append('ged_compare_version',other);
 assert.equal(readDocumentCatalogueVersion(query,'ged_compare_version').ambiguous,true);
 const closed=new URLSearchParams(mergeWorkspaceQuery(query,documentCatalogueWorkspaceDefaults,{ged_document:'',ged_version:'',ged_compare_version:''}));
 assert.equal(closed.get('ged_q'),'PROC-42');
 assert.equal(closed.has('ged_compare_version'),false);
 const component=readFileSync('src/components/p6/P6DocumentVersionHistory.tsx','utf8');
 assert.match(component,/const comparison=confirmed\?documentVersionComparison/);
 assert.match(component,/onSelectComparison\(event.target.value\)/);
 assert.doesNotMatch(component,/download|storage\/v1/i);
});
