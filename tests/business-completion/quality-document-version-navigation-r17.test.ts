import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {qualityEvidenceDocumentHref,readQualityEvidenceReturn} from '../../src/lib/business/documentContextLinks.ts';
import {getQualityDocumentsCopy} from '../../src/components/quality/qualityDocumentsCopy.ts';

const source=readFileSync(new URL('../../src/components/quality/QualityDocumentsWorkspace.tsx',import.meta.url),'utf8');

test('Quality evidence keeps an explicit version selection and opens the exact GED context',()=>{
 assert.match(source,/quality_version:''/);
 assert.match(source,/selectedVersionId=\{scope\.quality_version\|\|null\}/);
 assert.match(source,/onSelectVersion=\{quality_version=>updateScope\(\{quality_version\}\)\}/);
 assert.match(source,/selectedGedHref=selected&&canReturnToAudit&&canReadGed\?qualityEvidenceDocumentHref\(orgId,selected\.id,searchParams\):null/);
 assert.match(source,/qualityEvidenceDocumentHref\(orgId,selected\.id,searchParams,scope\.quality_version\)/);
 assert.match(source,/verifiedSelectionNotice=\{selectedGedVersionHref&&<Link[^>]*href=\{selectedGedVersionHref\}[^>]*>\{copy\.ficheVersion\}/);
 assert.match(source,/href=\{selectedGedHref\}[^>]*>\{copy\.fiche\}/);
 const history=readFileSync(new URL('../../src/components/p6/P6DocumentVersionHistory.tsx',import.meta.url),'utf8');
 assert.match(history,/confirmed\?versions\.data\?\.filter\(version=>version\.id===selectedVersionId\):undefined/);
 assert.match(history,/const selectedVersion=matches\?\.length===1\?matches\[0\]:null/);
 assert.match(history,/\{selectedVersion&&verifiedSelectionNotice\}/);
});

test('changing or closing a document cannot leak the previous document version',()=>{
 assert.match(source,/setSelectedId=\(id:string\|null\)=>updateScope\(\{ged_document:id\?\?'',quality_version:''\}\)/);
 assert.match(source,/onClose=\{\(\) => setSelectedId\(null\)\}/);
 assert.match(source,/onSelect=\{row => setSelectedId\(row\.id\)\}/);
});

test('version navigation remains gated by both Quality and Documents access',()=>{
 assert.match(source,/canReadGed=Boolean\(active&&\(active\.id===orgId\|\|active\.slug===orgId\)&&allowedModules\.includes\('documents'\)\)/);
 assert.match(source,/\{selectedGedHref&&<P6DocumentVersionHistory/);
 assert.match(source,/\{selectedGedHref&&<Link[^>]*href=\{selectedGedHref\}/);
 assert.match(source,/view="quality"/);
});

test('clearing an unavailable version keeps the Quality evidence record and its context',()=>{
 assert.match(source,/onClearVersion=\{\(\)=>updateScope\(\{quality_version:''\}\)\}/);
 const query=new URLSearchParams({ged_document:'quality-record',quality_version:'unavailable',auditContext:'source',q:'PROC',view:'register'});
 const reset=new URLSearchParams(mergeWorkspaceQuery(query,{quality_version:''},{quality_version:''}));
 assert.deepEqual(Object.fromEntries(reset),{ged_document:'quality-record',auditContext:'source',q:'PROC',view:'register'});
 assert.equal(getQualityDocumentsCopy('FR').ficheVersion,'Ouvrir cette version dans la GED');
 assert.equal(getQualityDocumentsCopy('EN').ficheVersion,'Open this version in Documents');
});

const documentId='00000000-0000-0000-0000-000000000001';
const versionId='00000000-0000-0000-0000-000000000002';
const otherId='00000000-0000-0000-0000-000000000003';

test('returning from GED restores the exact Quality evidence, version and Audit context after reload',()=>{
 const auditContext=new URLSearchParams({auditId:otherId,projectId:documentId,pageView:'history',scopeSearch:'preuves'});
 const source=new URLSearchParams({view:'register',q:'PROC + validation',status:'pending',owner:'Équipe Qualité',auditContext:String(auditContext),quality_version:otherId,'table.quality-documents.sort':'code'});
 const gedUrl=new URL(qualityEvidenceDocumentHref('orion',documentId,source,versionId)!, 'http://localhost');
 assert.equal(gedUrl.pathname,'/orion/documents/bibliotheque');
 assert.equal(gedUrl.searchParams.get('ged_version'),versionId);
 gedUrl.searchParams.set('ged_version',otherId);
 const qualityUrl=new URL(readQualityEvidenceReturn('orion',documentId,gedUrl.searchParams)!, 'http://localhost');
 assert.equal(qualityUrl.pathname,'/orion/qualite/documents');
 assert.equal(qualityUrl.searchParams.get('ged_document'),documentId);
 assert.equal(qualityUrl.searchParams.get('quality_version'),versionId);
 for(const key of ['view','q','status','owner','auditContext','table.quality-documents.sort']){
  assert.equal(qualityUrl.searchParams.get(key),source.get(key));
 }
});

test('Quality return ignores foreign URLs, stale fiche versions and ambiguous or mismatched records',()=>{
 const source=new URLSearchParams({quality_version:versionId,auditContext:'https://example.org/',q:'first',returnTo:'//example.org/'});
 source.append('q','second');
 const gedUrl=new URL(qualityEvidenceDocumentHref('nexa',documentId,source)!, 'http://localhost');
 const returned=new URL(readQualityEvidenceReturn('nexa',documentId,gedUrl.searchParams)!, 'http://localhost');
 assert.equal(returned.pathname,'/nexa/qualite/documents');
 assert.deepEqual(Object.fromEntries(returned.searchParams),{ged_document:documentId});
 assert.equal(readQualityEvidenceReturn('nexa',otherId,gedUrl.searchParams),null);
 gedUrl.searchParams.append('ged_origin','pulse-review');
 assert.equal(readQualityEvidenceReturn('nexa',documentId,gedUrl.searchParams),null);
 assert.equal(qualityEvidenceDocumentHref('nexa','noncanonical',source),null);
 assert.equal(qualityEvidenceDocumentHref('nexa',documentId,source,'noncanonical'),null);
});

test('GED shows the Golden evidence return only for a Quality record from the authorized tenant catalogue',()=>{
 const page=readFileSync(new URL('../../src/components/platform/DocumentToolsPage.tsx',import.meta.url),'utf8');
 assert.ok(page.includes("mode==='library'&&selected?.module_key==='quality'"));
 assert.ok(page.includes("(active.id===orgId||active.slug===orgId)&&allowedModules.includes('quality')"));
 assert.ok(page.includes('readQualityEvidenceReturn(orgId,String(selected.id),searchParams)'));
 assert.ok(page.includes('href={qualityReturnHref}'));
 assert.ok(page.includes('{copy.actions.backToQualityEvidence}'));
});
