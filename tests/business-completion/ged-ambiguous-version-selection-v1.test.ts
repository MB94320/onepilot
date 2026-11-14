import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {readDocumentCatalogueVersion} from '../../src/lib/business/documentContextLinks.ts';
import {documentCatalogueWorkspaceDefaults} from '../../src/lib/business/documentReferences.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {documentVersionAddressPresent,documentVersionScopeDefaults} from '../../src/components/platform/documentCatalogueFilters.ts';

const version='f5800000-0000-4000-8000-000000000042';

test('one exact version survives F5 while duplicate values select nothing',()=>{
 assert.deepEqual(readDocumentCatalogueVersion(new URLSearchParams('ged_version='+version)),{id:version,ambiguous:false});
 assert.deepEqual(readDocumentCatalogueVersion(new URLSearchParams()),{id:null,ambiguous:false});
 assert.deepEqual(readDocumentCatalogueVersion(new URLSearchParams('ged_version='+version+'&ged_version=other')),{id:null,ambiguous:true});
});

test('clearing an ambiguous version removes every duplicate and keeps the fiche',()=>{
 const source=new URLSearchParams('ged_document=document-a&ged_version='+version+'&ged_version=other&ged_compare_version=another&ged_q=PROC');
 assert.equal(documentVersionAddressPresent(source),true);
 const cleared=new URLSearchParams(mergeWorkspaceQuery(source,documentCatalogueWorkspaceDefaults,documentVersionScopeDefaults));
 assert.equal(cleared.has('ged_version'),false);
 assert.equal(cleared.has('ged_compare_version'),false);
 assert.equal(cleared.get('ged_document'),'document-a');
 assert.equal(cleared.get('ged_q'),'PROC');
});

test('the GED drawer exposes localized recovery and never forwards an ambiguous version',()=>{
 const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(page,/const requestedVersion=readDocumentCatalogueVersion\(searchParams\)/);
 assert.match(page,/requestedVersion\.ambiguous&&<P6CoverageNotice[^>]+action=\{<P6Button onClick=\{clearVersionAddress\}/);
 assert.match(page,/selectedVersionId=\{requestedVersion\.id\}/);
 assert.ok(page.includes('Lien de version ambigu'));
 assert.ok(page.includes('Ambiguous version link'));
});
