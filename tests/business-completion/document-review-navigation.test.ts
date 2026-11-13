import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync("src/components/platform/DocumentToolsPage.tsx", "utf8");

test("review records reopen only from the authorized canonical catalogue", () => {
  const openReviewRecord = page.match(/function openReviewRecord\(row:AnyRow\) \{[\s\S]*?\n  \}/)?.[0] ?? "";
  assert.match(page, /function openReviewRecord\(row:AnyRow\)/);
  assert.match(openReviewRecord, /const document=baseRows\.find\(item=>item\.id===row\.id\)/);
  assert.match(openReviewRecord, /if\(!document\)\{setReviewOpenError\(reviewCopy\.missingRecord\);return;\}/);
  assert.doesNotMatch(openReviewRecord, /setSelected\(row\)/);
});

test("opening a review record restores the canonical catalogue context", () => {
  assert.match(page, /setColumnFilters\(\{\}\)/);
  assert.match(page, /setWorkspace\(\{\.\.\.documentCatalogueScopeDefaults,ged_view:'pilotage',ged_document:String\(document\.id\),ged_version:''\}\)/);
  assert.match(page, /onClick=\{\(\)=>openReviewRecord\(row\)\}/);
});

test("the review queue does not expose unrelated catalogue filters or fail silently", () => {
  assert.match(page, /scope: catalogueReady && tab!=='review' && <P6FilterBar/);
  assert.match(page, /reviewOpenError&&<p role="alert"/);
  assert.match(page, /This record is no longer present in the authorized catalogue/);
  assert.match(page, /Cette fiche n’est plus présente dans le catalogue autorisé/);
});
