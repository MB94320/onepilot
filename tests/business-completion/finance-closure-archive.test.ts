import assert from 'node:assert/strict';
import test from 'node:test';
import {closureArchiveScope,parseClosureArchive} from '../../src/lib/finance/closureArchive.ts';
import {financeClosureTrackingReport} from '../../src/lib/finance/closureReport.ts';
import {buildOnepilotPdf} from '../../src/lib/projects/onepilotPdf.ts';
import type {ClosureReviewState} from '../../src/lib/finance/closureReviewWorkflow.ts';

const tenant='00000000-0000-0000-0000-000000000001';
const documentId='00000000-0000-0000-0000-000000000051';
const versionId='00000000-0000-0000-0000-000000000061';

test('archives only a strictly dated saved review and checks its exact GED path',()=>{
 const scope=closureArchiveScope({kind:'month',period:'2026-03-01',revision:6,language:'FR'});
 assert.ok(scope);
 assert.equal(closureArchiveScope({...scope,period:'2026-03-02'}),null);
 assert.equal(closureArchiveScope({...scope,kind:'year'}),null);
 assert.equal(closureArchiveScope({...scope,revision:0}),null);
 const reservation={documentId,versionId,revision:6,status:'reserved',bucket:'p6one-demo360-private',
  path:`${tenant}/${documentId}/${versionId}/finance-closure-review.pdf`};
 assert.deepEqual(parseClosureArchive(reservation,scope,tenant),reservation);
 assert.throws(()=>parseClosureArchive(reservation,scope,'00000000-0000-0000-0000-000000000002'));
 assert.throws(()=>parseClosureArchive({...reservation,revision:5},scope,tenant));
});

test('the published PDF omits private notes and remains identical for two authorized readers',async()=>{
 const selection={scope:'organization',organizationId:tenant,kind:'month',period:'2026-03-01'} as const;
 const state:ClosureReviewState={canWrite:true,review:{revision:6,status:'in_review',assignment:'self',
  dueDate:'2026-04-04',memo:'private test note'},history:[
  {revision:6,status:'in_review',updatedAt:'2026-04-04T08:13:00Z',updatedBySelf:true},
 ]};
 const other:ClosureReviewState={...state,review:{...state.review!,assignment:'other'},
  history:state.history.map(row=>({...row,updatedBySelf:false}))};
 const a=financeClosureTrackingReport(selection,state,'EN',undefined,'archive');
 const b=financeClosureTrackingReport(selection,other,'EN',undefined,'archive');
 assert.ok(a&&b);
 assert.equal(a.tables[0].rows[0][2],'Assigned member');
 assert.equal(a.tables[1].columns.includes('Revision author'),false);
 assert.equal(JSON.stringify(a).includes('private test note'),false);
 assert.deepEqual(a,b);
 const generatedAt=state.history[0].updatedAt;
 const [pdfA,pdfB]=await Promise.all([buildOnepilotPdf({...a,generatedAt}),buildOnepilotPdf({...b,generatedAt})]);
 assert.equal(Buffer.from(pdfA.subarray(0,5)).toString(),'%PDF-');
 assert.deepEqual(pdfA,pdfB);
});
