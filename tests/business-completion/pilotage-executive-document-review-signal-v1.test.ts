import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {executiveDocumentReviewSignal, executiveDocumentReviewSourceSignal} from '../../src/lib/pilotage/executiveSignals.ts';
import type {DocumentReviewEntry} from '../../src/lib/business/documentReferences.ts';
import {getPilotageSignalsCopy} from '../../src/components/pilotage/pilotageSignalsCopy.ts';

const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
const rows:DocumentReviewEntry[] = [
  {id:first,code:'GED-001',title:'Procedure',status:'review',ownerDeclared:true},
  {id:second,code:'GED-002',title:'Evidence',status:'pending',ownerDeclared:false},
];

test('the GED executive signal counts only a complete canonical review projection',()=>{
  assert.deepEqual(executiveDocumentReviewSignal(rows),{state:'complete',value:2});
  assert.deepEqual(executiveDocumentReviewSignal([]),{state:'complete',value:0});
  assert.deepEqual(executiveDocumentReviewSignal(rows,1),{state:'partial',value:null});
  assert.deepEqual(executiveDocumentReviewSignal([...rows,{...rows[1],id:first}]),{state:'partial',value:null});
  assert.deepEqual(executiveDocumentReviewSignal([{...rows[0],id:'legacy-id'}]),{state:'partial',value:null});
});

test('GED refusal and source failure remain unmeasured instead of reporting a fictitious zero',()=>{
  assert.deepEqual(executiveDocumentReviewSourceSignal({state:'denied'}),{state:'denied',value:null});
  assert.deepEqual(executiveDocumentReviewSourceSignal({state:'unavailable'}),{state:'unavailable',value:null});
  assert.deepEqual(executiveDocumentReviewSourceSignal({state:'complete',rows:[]}),{state:'complete',value:0});
});

test('the active executive route uses the existing GED READ contract and an organisation-only review scope',()=>{
  const route=readFileSync('src/app/[orgId]/(protected)/pilotage/page.tsx','utf8');
  const start=route.indexOf('const documentReviewRead');
  const end=route.indexOf('const qualityRead',start);
  const block=route.slice(start,end);
  assert.ok(start>0&&end>start);
  assert.match(route,/const canReadDocuments = context\.allowedModules\.includes\('documents'\)/);
  assert.match(block,/!canReadDocuments \? Promise\.resolve\(executiveDocumentReviewSourceSignal\(\{state:'denied'\}\)\)/);
  assert.match(block,/documentReadAuthority\(orgId, async \(\) => context\)/);
  assert.match(block,/db\.from\('platform_document_catalog'\)/);
  assert.match(block,/\.eq\('organization_id', organizationId\)\.is\('archived_at', null\)\.in\('status', documentReviewStatuses\)/);
  assert.match(block,/unqualifiedCount:result\.rows\.length - rows\.length/);
  assert.doesNotMatch(block,/scope\.projectId|scope\.year|period_start/);
  assert.match(route,/signals=\{\{commerce, staffing, milestones, documents, quality, risks\}\}/);
});

test('the GED signal is bilingual, opens the real review queue and leaves the four main KPIs unchanged',()=>{
  const fr=getPilotageSignalsCopy('FR'),en=getPilotageSignalsCopy('EN');
  const ui=readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx','utf8');
  assert.deepEqual(Object.keys(fr),Object.keys(en));
  assert.equal(fr.documents,'Documents en revue');
  assert.equal(en.documents,'Documents under review');
  assert.match(fr.documentsDetail,/catalogue accessible de l’organisation/);
  assert.match(en.documentsDetail,/organisation’s accessible catalogue/);
  assert.match(ui,/href: root \+ '\/documents\?ged_view=review'/);
  assert.equal(ui.match(/<P6KpiCard\b/g)?.length,4);
  assert.match(ui,/signal\.state === 'complete' \? signal\.value : signalsCopy\.states\[signal\.state\]/);
});
