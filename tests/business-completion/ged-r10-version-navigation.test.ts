import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const history=readFileSync('src/components/p6/P6DocumentVersionHistory.tsx','utf8');
const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
const route=readFileSync('src/app/api/organizations/[orgId]/documents/versions/route.ts','utf8');

test('an accessible exact version becomes the URL-backed GED selection',()=>{
 assert.match(page,/selectedVersionId=\{requestedVersion\.id\}/);
 assert.match(page,/onSelectVersion=\{selectDocumentVersion\}/);
 assert.match(page,/const selectDocumentVersion=\(ged_version:string\)=>\{\s*resetMasterDownload\(\);\s*setWorkspace\(\{ged_version,ged_compare_version:""\}\)/);
 assert.match(page,/setWorkspace\(\{ged_document:row\?String\(row\.id\):"",ged_version:"",ged_compare_version:""\}\)/);
 assert.match(history,/confirmed\?versions\.data\?\.filter\(version=>version\.id===selectedVersionId\):undefined/);
 assert.match(history,/const selectedVersion=matches\?\.length===1\?matches\[0\]:null/);
 assert.match(history,/aria-pressed=\{active\}/);
 assert.match(history,/onClick=\{\(\)=>onSelectVersion\(version\.id\)\}/);
});

test('a forged or inaccessible version never opens data outside the guarded response',()=>{
 assert.match(history,/const confirmed=versions\.isSuccess&&!versions\.isFetching/);
 assert.match(history,/selectedVersionId&&confirmed&&!selectedVersion/);
 assert.match(history,/selectedVersion&&verifiedSelectionNotice/);
 assert.match(history,/selectedUnavailable&&<P6CoverageNotice[^>]+action=\{clearSelection\}/);
 assert.match(history,/const errorLabel=.*copy\[error\]/);
 assert.match(page,/const clearVersionAddress=\(\)=>\{\s*resetMasterDownload\(\);\s*setWorkspace\(documentVersionScopeDefaults\)/);
 assert.match(page,/onClearVersion=\{clearVersionAddress\}/);
 assert.match(page,/verifiedSelectionNotice=\{<P6CoverageNotice[^>]+action=\{<P6Button onClick=\{clearVersionAddress\}>\{versionRecoveryCopy.history\}/);
 assert.match(history,/The requested version is not accessible in this document history\./);
 assert.match(history,/La version demandée n’est pas accessible dans cet historique documentaire\./);
 assert.ok(route.indexOf("documentReadAuthority(orgId,getUiContext")<route.indexOf("from('document_versions')"));
 assert.match(route,/\.eq\('organization_id',organizationId\)[\s\S]*?\.eq\('document_id',documentId\)/);
 assert.doesNotMatch(history,/service_role|download_url|storage_path/);
});
