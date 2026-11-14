import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync("src/components/platform/DocumentToolsPage.tsx", "utf8");

test("review records reopen only from the authorized canonical catalogue", () => {
  const openReviewRecord = page.match(/function openReviewRecord\(row:DocumentReviewEntry\) \{[\s\S]*?\n  \}/)?.[0] ?? "";
  assert.match(page, /function openReviewRecord\(row:DocumentReviewEntry\)/);
  assert.match(openReviewRecord, /const document=baseRows\.find\(item=>item\.id===row\.id\)/);
  assert.match(openReviewRecord, /if\(!document\)\{setReviewOpenError\(reviewCopy\.missingRecord\);return;\}/);
  assert.match(openReviewRecord, /setSelected\(document\)/);
  assert.doesNotMatch(openReviewRecord, /ged_view|setColumnFilters|documentCatalogueScopeDefaults|setSelected\(row\)/);
});

test("opening and closing a review record preserves the review URL, search and filters", () => {
  const selectRecord = page.match(/function setSelected\(row:DocumentToolsRow\|null\) \{[\s\S]*?\n  \}/)?.[0] ?? "";
  assert.match(selectRecord, /setWorkspace\(\{ged_document:row\?String\(row\.id\):"",ged_version:"",ged_compare_version:""\}\)/);
  assert.doesNotMatch(selectRecord, /ged_view|ged_q|setColumnFilters/);
  assert.match(page, /const backToList=isReview\?reviewCopy\.back:detailCopy\.backToResults/);
  assert.match(page, /onClick=\{\(\)=>setSelected\(null\)\}>\{backToList\}/);
  assert.match(page, /onClick=\{\(\)=>openReviewRecord\(row\)\}/);
  assert.match(page, /back:'Back to review queue'/);
  assert.match(page, /back:'Retour à la file de revue'/);
});

test("the review queue does not expose unrelated catalogue filters or fail silently", () => {
  const scope=page.slice(page.indexOf('    scope: isReview'),page.indexOf('    selector:'));
  const [review,catalogue]=scope.split('</div>) : catalogueReady');
  assert.match(review,/P6FilterBar search=\{workspace\.ged_review_q\}/);
  assert.doesNotMatch(review,/catalogueScopeRef|setModuleKey|setPhase|setFormat/);
  assert.match(catalogue,/<div ref=\{catalogueScopeRef\}><P6FilterBar/);
  assert.match(page, /reviewOpenError&&<div[^>]*>[\s\S]*?<p role="alert">\{reviewOpenError\}<\/p>[\s\S]*?refreshReviewSources/);
  assert.match(page, /This record is no longer present in the authorized catalogue/);
  assert.match(page, /Cette fiche n’est plus présente dans le catalogue autorisé/);
});
