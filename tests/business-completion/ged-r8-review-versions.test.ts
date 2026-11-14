import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const tools = readFileSync("src/components/platform/DocumentToolsPage.tsx", "utf8");
const history = readFileSync("src/components/p6/P6DocumentVersionHistory.tsx", "utf8");
const route = readFileSync("src/app/api/organizations/[orgId]/documents/versions/route.ts", "utf8");

test("review reopens the authorized catalogue record before requesting versions", () => {
  assert.match(tools, /const document=documentReviewCatalogueRecord\(row\.id,reviewRows,selectionRows\)/);
  assert.match(tools, /if\(!document\)\{setReviewOpenError\(reviewRecordLabels\.missing\);return;\}/);
  assert.match(tools, /setSelected\(document\)/);
  assert.match(tools, /setWorkspace\(\{ged_document:row\?String\(row\.id\):"",ged_version:"",ged_compare_version:""\}\)/);
  assert.match(tools, /<P6DocumentVersionHistory orgId=\{orgId\} documentId=\{String\(selected\.id\)\}/);
  assert.match(tools, /config\.agents \? <P6EmptyState[\s\S]*?P6DocumentVersionHistory/);
});

test("version history uses the active protected route with explicit FR and EN states", () => {
  assert.match(history, /queryKey:\['document-versions',orgId,view,documentId\]/);
  assert.match(history, /documentVersionRequestPath\(orgId,documentId,view\)/);
  assert.match(history, /cache:'no-store',credentials:'same-origin'/);
  for (const text of [
    "Versions documentaires",
    "Aucune version accessible dans le registre.",
    "Vous n’avez pas accès à l’historique des versions de ce document.",
    "Document versions",
    "No accessible version in the register.",
    "You do not have access to this document version history.",
  ]) assert.ok(history.includes(text), text);
  assert.match(history, /documentStatusLabel\(version\.status,locale\)/);
  assert.match(history, /formatP6DateTime\(version\.createdAt,\{locale\}\)/);
});

test("the version route checks fresh document READ and returns allowlisted tenant data", () => {
  assert.ok(route.indexOf("documentReadAuthority(orgId,getUiContext") < route.indexOf("createClient()"));
  assert.match(route, /from\('platform_document_catalog'\)\.select\('id'\)\.eq\('id',documentId\)[\s\S]*?\.eq\('organization_id',organizationId\)\.is\('archived_at',null\)/);
  assert.match(route, /from\('document_versions'\)[\s\S]*?\.select\('id,version_number,status,created_at'/);
  assert.match(route, /\.eq\('organization_id',organizationId\)[\s\S]*?\.eq\('document_id',documentId\)/);
  assert.doesNotMatch(route, /service_role|download_url|storage_path|metadata/);
});
