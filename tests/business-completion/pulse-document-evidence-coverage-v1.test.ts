import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {
 assistantDocumentEvidenceCoverage,assistantDocumentEvidenceResult,assistantDocumentEvidenceVersions,assistantDocumentSearch,readAssistantDocumentEvidenceVersions,
} from '../../src/lib/business/assistantDocumentSearch.ts';

const org='asteria';
const document='20542402-17a3-43a8-920f-72489ef0e001';
const version='20542402-17a3-43a8-920f-72489ef0e002';
const source=(fileReferenced?:boolean)=>assistantDocumentSearch([{
 id:document,code:'RAP-360',title:'Rapport de pilotage',status:'published',owner_name:'PMO',...(fileReferenced===undefined?{}:{fileReferenced}),
}],'RAP-360',document).rows[0];
const versions=[{id:version,number:3,status:'ACTIVE',createdAt:'2026-11-14T09:00:00Z'}];

test('document evidence distinguishes a complete source, missing master, empty history and legacy unknowns',()=>{
 assert.deepEqual(assistantDocumentEvidenceCoverage(source(true),versions),{
  state:'complete',fileReferenced:true,versionCount:1,latestVersion:versions[0],
 });
 assert.equal(assistantDocumentEvidenceCoverage(source(false),versions).state,'partial');
 assert.deepEqual(assistantDocumentEvidenceCoverage(source(true),[]),{
  state:'partial',fileReferenced:true,versionCount:0,latestVersion:null,
 });
 assert.equal(assistantDocumentEvidenceCoverage(source(),versions).fileReferenced,null);
});

test('the version projection rejects ambiguous, malformed and duplicated evidence instead of inventing coverage',()=>{
 assert.deepEqual(assistantDocumentEvidenceVersions(versions),versions);
 for(const rows of [null,[{...versions[0],id:'invalid'}],[versions[0],versions[0]],
  [versions[0],{...versions[0],id:'20542402-17a3-43a8-920f-72489ef0e003'}],
 ])assert.throws(()=>assistantDocumentEvidenceVersions(rows),/DOCUMENT_EVIDENCE_INCOMPLETE/);
 const malformed=[{...versions[0],number:'3'}];
 assert.throws(()=>assistantDocumentEvidenceCoverage(source(true),malformed),/DOCUMENT_EVIDENCE_INCOMPLETE/);
 assert.deepEqual(assistantDocumentEvidenceResult(source(true),malformed),{state:'incomplete',coverage:null});
});

test('Pulse rereads the exact tenant document version register without cache and maps refusal states',async()=>{
 const signal=new AbortController().signal;
 assert.deepEqual(await readAssistantDocumentEvidenceVersions(org,document,signal,async(input,init)=>{
  assert.equal(input,`/api/organizations/${org}/documents/versions?documentId=${document}&view=catalogue`);
  assert.equal(init?.cache,'no-store');assert.equal(init?.credentials,'same-origin');assert.equal(init?.signal,signal);
  return Response.json({versions});
 }),versions);
 for(const [status,error] of [[401,'unauthorized'],[403,'forbidden'],[503,'unavailable']] as const){
  await assert.rejects(readAssistantDocumentEvidenceVersions(org,document,signal,async()=>new Response(null,{status})),new RegExp(error));
 }
 await assert.rejects(readAssistantDocumentEvidenceVersions(org,document,signal,async()=>Response.json({versions:[versions[0],versions[0]]})),/incomplete/);
});

test('the active Pulse source renders factual bilingual coverage, retry and explicit limits without inference',()=>{
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(page,/queryKey:\['document-versions',orgId,'catalogue',source\.id\]/);
 assert.match(page,/query\.isFetchedAfterMount&&!query\.isFetching&&!query\.isPlaceholderData/);
 assert.match(page,/assistantDocumentEvidenceResult\(source,query\.data\)/);
 assert.match(page,/query\.isError\|\|cachedSourceIncomplete/);
 assert.match(page,/cachedSourceIncomplete\?copy\.evidenceIncomplete:error/);
 assert.match(page,/readAssistantDocumentEvidenceVersions\(orgId,source\.id,signal,fetch\)/);
 assert.match(page,/tenant&&searchSource&&typeof searchSource\.fileReferenced==='boolean'&&intent\?\.read==='catalogue'&&/);
 for(const label of ['Couverture de la preuve documentaire','Document evidence coverage','Relire la couverture','Read coverage again',
  'Elle ne lit pas le fichier et ne confirme ni son contenu ni son approbation métier.',
  'It does not read the file or confirm its contents or business approval.'])assert.ok(page.includes(label),label);
 assert.doesNotMatch(page,/DocumentEvidenceCoverage[^\n]*(?:mutate|POST|analysis)/);
});
