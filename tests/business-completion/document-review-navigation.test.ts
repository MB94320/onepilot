import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {documentReviewCatalogueRecord,documentReviewQueueScope} from '../../src/components/platform/documentCatalogueFilters.ts';
import type {DocumentReviewEntry} from '../../src/lib/business/documentReferences.ts';

const page = readFileSync("src/components/platform/DocumentToolsPage.tsx", "utf8");

test("review records reopen only from the authorized canonical catalogue", () => {
  const openReviewRecord = page.match(/function openReviewRecord\(row:DocumentReviewEntry\) \{[\s\S]*?\n  \}/)?.[0] ?? "";
  assert.match(page, /function openReviewRecord\(row:DocumentReviewEntry\)/);
  assert.match(openReviewRecord, /if\(!reviewSelectionReady\)\{setReviewOpenError\(reviewRecordLabels\.unavailable\);return;\}/);
  assert.match(openReviewRecord, /const document=documentReviewCatalogueRecord\(row\.id,reviewRows,selectionRows\)/);
  assert.match(openReviewRecord, /if\(!document\)\{setReviewOpenError\(reviewRecordLabels\.missing\);return;\}/);
  assert.match(openReviewRecord, /setSelected\(document\)/);
  assert.doesNotMatch(openReviewRecord, /ged_view|setColumnFilters|documentCatalogueScopeDefaults|setSelected\(row\)/);
});

test('review links accept only one matching catalogue and queue record with the same current status',()=>{
  const entry:DocumentReviewEntry={id:'b',code:'P-02',title:'Procedure',status:'review'};
  const other:DocumentReviewEntry={id:'a',code:'P-01',title:'Charter',status:'pending'};
  const catalogue=[{...entry,owner_name:'Owner'},{...other,owner_name:'Other'}];
  assert.deepEqual(documentReviewCatalogueRecord('b',[other,entry],catalogue),catalogue[0]);
  assert.equal(documentReviewCatalogueRecord('b',[other],catalogue),null);
  assert.equal(documentReviewCatalogueRecord('b',[entry,entry],catalogue),null);
  assert.equal(documentReviewCatalogueRecord('b',[entry],[catalogue[0],catalogue[0]]),null);
  assert.equal(documentReviewCatalogueRecord('b',[entry],[{...catalogue[0],status:'published'}]),null);
  assert.equal(documentReviewCatalogueRecord('b',[entry],[{...catalogue[0],status:'pending'}]),null);
  assert.equal(documentReviewCatalogueRecord('b',[other,entry],[catalogue[1]]),null);
  assert.equal(documentReviewCatalogueRecord('',[other,entry],catalogue),null);
  assert.deepEqual(documentReviewQueueScope([other,entry],'Charter','pending').rows,[other]);
  assert.deepEqual(documentReviewCatalogueRecord('b',[other,entry],catalogue),catalogue[0],
    'a view filter does not change review membership');
});

test('F5 deep links in review require settled current sources and the exact record',()=>{
  assert.match(page,/const requestedDocumentId=requestedDocumentValues\.length===1\?requestedDocumentValues\[0\]\.trim\(\):''/);
  assert.match(page,/const reviewReady=reviewQuery\.isSuccess&&!reviewQuery\.isFetching&&!reviewQuery\.isPlaceholderData/);
  assert.match(page,/const reviewSelectionReady=reviewReady&&query\.isSuccess&&!query\.isFetching&&!query\.isPlaceholderData/);
  assert.match(page,/reviewSelectionReady\?documentReviewCatalogueRecord\(requestedDocumentId,reviewRows,selectionRows\):null/);
  assert.match(page,/isReview\?reviewSelected:catalogueSelectionReady\?selectionRows\.find/);
  assert.match(page,/reviewSelectionRequested&&!selected/);
  assert.match(page,/La fiche ne figure plus dans la file de revue/);
  assert.match(page,/The record is no longer in the review queue/);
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
  assert.match(page, /The record could not be confirmed in both the authorized review queue and catalogue/);
  assert.match(page, /Impossible de confirmer la fiche dans la file de revue et le catalogue autorisés/);
});
