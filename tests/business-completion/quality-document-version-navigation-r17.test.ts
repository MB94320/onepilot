import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {getQualityDocumentsCopy} from '../../src/components/quality/qualityDocumentsCopy.ts';

const source=readFileSync(new URL('../../src/components/quality/QualityDocumentsWorkspace.tsx',import.meta.url),'utf8');

test('Quality evidence keeps an explicit version selection and opens the exact GED context',()=>{
 assert.match(source,/quality_version:''/);
 assert.match(source,/selectedVersionId=\{scope\.quality_version\|\|null\}/);
 assert.match(source,/onSelectVersion=\{quality_version=>updateScope\(\{quality_version\}\)\}/);
 assert.match(source,/selectedGedHref=selected&&canReadGed\?documentCataloguePath\(orgId,selected\.id\):null/);
 assert.match(source,/new URLSearchParams\(\{ged_version:scope\.quality_version\}\)/);
 assert.match(source,/verifiedSelectionNotice=\{selectedGedVersionHref&&<Link[^>]*href=\{selectedGedVersionHref\}[^>]*>\{copy\.ficheVersion\}/);
 assert.match(source,/href=\{selectedGedHref\}[^>]*>\{copy\.fiche\}/);
 const history=readFileSync(new URL('../../src/components/p6/P6DocumentVersionHistory.tsx',import.meta.url),'utf8');
 assert.match(history,/confirmed\?versions\.data\?\.find\(version=>version\.id===selectedVersionId\)\?\?null:null/);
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
