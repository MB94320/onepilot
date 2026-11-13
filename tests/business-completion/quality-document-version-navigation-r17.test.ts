import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../../src/components/quality/QualityDocumentsWorkspace.tsx',import.meta.url),'utf8');

test('Quality evidence keeps an explicit version selection and opens the exact GED context',()=>{
 assert.match(source,/quality_version:''/);
 assert.match(source,/selectedVersionId=\{scope\.quality_version\|\|null\}/);
 assert.match(source,/onSelectVersion=\{quality_version=>updateScope\(\{quality_version\}\)\}/);
 assert.match(source,/ged_document='\+encodeURIComponent\(selected\.id\)/);
 assert.match(source,/scope\.quality_version\?'&ged_version='\+encodeURIComponent\(scope\.quality_version\)/);
});

test('changing or closing a document cannot leak the previous document version',()=>{
 assert.match(source,/setSelectedId=\(id:string\|null\)=>updateScope\(\{ged_document:id\?\?'',quality_version:''\}\)/);
 assert.match(source,/onClose=\{\(\) => setSelectedId\(null\)\}/);
 assert.match(source,/onSelect=\{row => setSelectedId\(row\.id\)\}/);
});

test('version navigation remains gated by both Quality and Documents access',()=>{
 assert.match(source,/canReadGed=Boolean\(active&&\(active\.id===orgId\|\|active\.slug===orgId\)&&allowedModules\.includes\('documents'\)\)/);
 assert.match(source,/\{canReadGed&&<P6DocumentVersionHistory/);
 assert.match(source,/\{canReadGed&&<Link[^>]*ged_document=/);
 assert.match(source,/view="quality"/);
});
