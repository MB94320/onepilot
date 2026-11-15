import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {documentVersionComparisonSwap} from '../../src/lib/business/documentContextLinks.ts';
import {documentCatalogueWorkspaceDefaults} from '../../src/lib/business/documentReferences.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const selected='11111111-1111-4111-8111-111111111111';
const comparison='22222222-2222-4222-8222-222222222222';
const versions=[
  {id:selected,number:4,status:'active',createdAt:'2026-11-01T10:00:00Z'},
  {id:comparison,number:3,status:'approved',createdAt:'2026-10-01T10:00:00Z'},
];

test('a fresh exact comparison swaps both identities without losing the catalogue context',()=>{
  const swap=documentVersionComparisonSwap(versions,selected,comparison);
  assert.deepEqual(swap,{selectedVersionId:comparison,comparisonVersionId:selected});
  const before=new URLSearchParams(`ged_document=${selected}&ged_version=${selected}&ged_compare_version=${comparison}&ged_q=Atlas&ged_origin=pulse-search`);
  const after=new URLSearchParams(mergeWorkspaceQuery(before,documentCatalogueWorkspaceDefaults,{
    ged_version:swap?.selectedVersionId??'',ged_compare_version:swap?.comparisonVersionId??'',
  }));
  assert.equal(after.get('ged_version'),comparison);
  assert.equal(after.get('ged_compare_version'),selected);
  assert.equal(after.get('ged_q'),'Atlas');
  assert.equal(after.get('ged_origin'),'pulse-search');
});

test('missing, identical or ambiguous version identities never produce a navigation swap',()=>{
  assert.equal(documentVersionComparisonSwap(versions,selected,selected),null);
  assert.equal(documentVersionComparisonSwap(versions,selected,'33333333-3333-4333-8333-333333333333'),null);
  assert.equal(documentVersionComparisonSwap([...versions,versions[1]],selected,comparison),null);
  assert.equal(documentVersionComparisonSwap([...versions,versions[0]],selected,comparison),null);
});

test('the active GED version comparison exposes a bilingual atomic swap from verified rows only',()=>{
  const history=readFileSync('src/components/p6/P6DocumentVersionHistory.tsx','utf8');
  const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
  assert.match(history,/const confirmed=versions\.isSuccess&&!versions\.isFetching&&!versions\.isPlaceholderData/);
  assert.match(history,/const comparison=confirmed\?documentVersionComparison/);
  assert.match(history,/documentVersionComparisonSwap\(versions\.data\?\?\[\],comparison\.selected\.id,comparison\.comparison\.id\)/);
  assert.match(history,/if\(swap\)onSwapComparison\(swap\.selectedVersionId,swap\.comparisonVersionId\)/);
  assert.match(history,/Ouvrir cette version et conserver la comparaison/);
  assert.match(history,/Open this version and keep the comparison/);
  assert.match(page,/const swapDocumentComparison=\(ged_version:string,ged_compare_version:string\)=>\{[\s\S]*setWorkspace\(\{ged_version,ged_compare_version\}\)/);
  assert.match(page,/onSwapComparison=\{swapDocumentComparison\}/);
  assert.doesNotMatch(history,/\.insert\(|\.update\(|method:\s*['"](?:POST|PUT|PATCH|DELETE)/);
});
