import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {readDocumentCatalogueVersion} from '../../src/lib/business/documentContextLinks.ts';
import {documentCatalogueWorkspaceDefaults} from '../../src/lib/business/documentReferences.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {documentVersionAddressPresent,documentVersionScopeDefaults} from '../../src/components/platform/documentCatalogueFilters.ts';
import {getDocumentVersionRecoveryCopy} from '../../src/components/platform/documentToolsCopy.ts';

const document='f5700000-0000-4000-8000-000000000042';
const version='f5800000-0000-4000-8000-000000000042';

test('GED accepts only one canonical version identifier from the URL',()=>{
 assert.deepEqual(readDocumentCatalogueVersion(new URLSearchParams(`ged_version=${version}`)),{id:version,ambiguous:false});
 assert.deepEqual(readDocumentCatalogueVersion(new URLSearchParams('ged_version=../../private')),{id:null,ambiguous:false,invalid:true});
 assert.deepEqual(readDocumentCatalogueVersion(new URLSearchParams('ged_version=not-a-version')),{id:null,ambiguous:false,invalid:true});
 assert.deepEqual(readDocumentCatalogueVersion(new URLSearchParams(`ged_version=${version}&ged_version=not-a-version`)),{id:null,ambiguous:true});
});

test('clearing an invalid version keeps the accessible fiche and catalogue context',()=>{
 const source=new URLSearchParams(`ged_document=${document}&ged_version=not-a-version&ged_compare_version=${version}&ged_q=PROC-42&ged_module=quality`);
 const cleared=new URLSearchParams(mergeWorkspaceQuery(source,documentCatalogueWorkspaceDefaults,documentVersionScopeDefaults));
 assert.equal(cleared.get('ged_document'),document);
 assert.equal(cleared.get('ged_q'),'PROC-42');
 assert.equal(cleared.get('ged_module'),'quality');
 assert.equal(cleared.has('ged_version'),false);
 assert.equal(cleared.has('ged_compare_version'),false);
});

test('an orphan comparison can be cleared after reload without removing review and catalogue context',()=>{
 const source=new URLSearchParams(`ged_compare_version=${version}&ged_view=review&ged_q=PROC-42&ged_origin=pulse-review`);
 assert.equal(documentVersionAddressPresent(source),true);
 assert.equal(documentVersionAddressPresent(new URLSearchParams('ged_version=')),true);
 const cleared=new URLSearchParams(mergeWorkspaceQuery(source,documentCatalogueWorkspaceDefaults,documentVersionScopeDefaults));
 assert.equal(documentVersionAddressPresent(cleared),false);
 assert.equal(cleared.get('ged_view'),'review');
 assert.equal(cleared.get('ged_q'),'PROC-42');
 assert.equal(cleared.get('ged_origin'),'pulse-review');
 assert.equal(getDocumentVersionRecoveryCopy('FR').clearAddress,'Retirer le lien de version');
 assert.equal(getDocumentVersionRecoveryCopy('EN').clearAddress,'Clear version link');
 const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(page,/!agents&&catalogueReady&&selectionState==='none'&&versionAddressPresent&&\(!isReview\|\|!reviewSelectionRequested\)&&<P6CoverageNotice[^>]+action=\{<P6Button onClick=\{clearVersionAddress\}/);
});

test('the GED fiche refuses the malformed selection and explains recovery in both languages',()=>{
 const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(page,/const invalidVersion='invalid' in requestedVersion&&requestedVersion\.invalid/);
 assert.match(page,/invalidVersion&&<P6CoverageNotice title=\{versionLinkCopy\.invalid\}/);
 assert.match(page,/invalidVersion&&<P6CoverageNotice[^>]+action=\{<P6Button onClick=\{clearVersionAddress\}/);
 assert.match(page,/selectedVersionId=\{requestedVersion\.id\}/);
 assert.ok(page.includes('Lien de version invalide'));
 assert.ok(page.includes('Invalid version link'));
 assert.ok(page.includes('Aucune version n’a été sélectionnée.'));
 assert.ok(page.includes('No version was selected.'));
 assert.doesNotMatch(page,/service_role|document_versions.*insert|document_versions.*update/i);
});
