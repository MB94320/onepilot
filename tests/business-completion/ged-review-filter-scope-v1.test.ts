import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {documentReviewQueueNavigation,documentReviewQueueScope,documentReviewScopeDefaults} from '../../src/components/platform/documentCatalogueFilters.ts';
import {documentReviewProjection,documentCatalogueWorkspaceDefaults} from '../../src/lib/business/documentReferences.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const queue=documentReviewProjection([
 {id:'a',organization_id:'asteria',code:'GED-01',title:'Procédure',status:'review',owner_name:'Owner'},
 {id:'b',organization_id:'asteria',code:'GED-02',title:'Procédure',status:'pending',owner_name:null},
 {id:'c',organization_id:'asteria',code:'GED-03',title:'Plan',status:'review',owner_name:' '},
 {id:'d',organization_id:'orion',code:'GED-04',title:'Procédure',status:'review'},
 {id:'e',organization_id:'asteria',code:'GED-05',title:'Procédure',status:'published'},
],'asteria');

test('review cards, table and counts share the same authorized accent-insensitive status scope',()=>{
 const selected=documentReviewQueueScope(queue,'  procedure ','review');
 assert.deepEqual(selected.rows.map(row=>row.id),['a']);
 assert.equal(selected.inReview,1);
 assert.equal(selected.pending,0);
 assert.deepEqual(documentReviewQueueScope(queue,'ged-02','').rows.map(row=>row.id),['b']);
 const unknownFilter=documentReviewQueueScope(queue,'','published');
 assert.equal(unknownFilter.status,'');
 assert.equal(unknownFilter.inReview,2);
 assert.equal(unknownFilter.pending,1);
 assert.equal(documentReviewQueueScope(queue,'missing','pending').rows.length,0);
});

test('the declared owner filter counts only verified gaps in the current review scope',()=>{
 const scoped=documentReviewQueueScope(queue,'procédure','', 'missing');
 assert.deepEqual(scoped.rows.map(({id})=>id),['b']);
 assert.equal(scoped.withoutOwner,1);
 assert.equal(scoped.pending,1);
 assert.equal(scoped.inReview,0);
 assert.equal(documentReviewQueueScope(queue,'','review').withoutOwner,1);
 assert.equal(documentReviewQueueScope(queue,'unknown','').withoutOwner,0);
 const oldProjection={id:'legacy',code:'GED-LEGACY',title:'Procédure',status:'review'} as const;
 assert.equal(documentReviewQueueScope([...queue,oldProjection],'','', 'missing').withoutOwner,null);
});

test('review search and status survive open, F5 and close without changing catalogue filters',()=>{
 const defaults={...documentCatalogueWorkspaceDefaults,...documentReviewScopeDefaults};
 const filters=new URLSearchParams({ged_view:'review',ged_review_q:'Procédure',ged_review_status:'review',ged_review_owner:'missing',ged_q:'budget'});
 const opened=new URLSearchParams(mergeWorkspaceQuery(filters,defaults,{ged_document:'a',ged_version:'b'}));
 const reloaded=readWorkspaceQuery(new URLSearchParams(opened.toString()),defaults);
 assert.equal(reloaded.ged_review_q,'Procédure');
 assert.equal(reloaded.ged_document,'a');
 assert.equal(reloaded.ged_review_owner,'missing');
 const closed=new URLSearchParams(mergeWorkspaceQuery(opened,defaults,{ged_document:'',ged_version:'',ged_compare_version:''}));
 assert.deepEqual([...closed],[...filters]);
 const reset=new URLSearchParams(mergeWorkspaceQuery(closed,defaults,documentReviewScopeDefaults));
 assert.equal(reset.get('ged_q'),'budget');
 assert.equal(reset.get('ged_view'),'review');
 assert.equal(reset.has('ged_review_status'),false);
 assert.equal(reset.has('ged_review_owner'),false);
});

test('review navigation uses the visible ordering but moves only to a uniquely confirmed catalogue record',()=>{
 const current=queue[0],stale={...queue[0],id:'stale'},next={...queue[0],id:'next'},outside=queue[1];
 const ordered=[current,stale,next,outside];
 const catalogue=[current,{...stale,status:'archived'},next,outside];
 const filtered=documentReviewQueueScope(ordered,'','review').rows;
 assert.deepEqual(documentReviewQueueNavigation(current.id,filtered,ordered,catalogue),{position:1,total:3,previous:null,next});
 assert.deepEqual(documentReviewQueueNavigation(next.id,filtered,ordered,catalogue),{position:3,total:3,previous:current,next:null});
 assert.equal(documentReviewQueueNavigation(outside.id,filtered,ordered,catalogue),null);
 assert.equal(documentReviewQueueNavigation(stale.id,filtered,ordered,catalogue),null);
 assert.equal(documentReviewQueueNavigation(current.id,filtered,[...ordered,current],catalogue),null);
 assert.equal(documentReviewQueueNavigation(current.id,filtered,ordered,[...catalogue,next])?.next,null);
});

test('the active GED review uses its independently authorized read and restores a visible row',()=>{
 const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(page,/reviewReady=reviewQuery\.isSuccess/);
 assert.match(page,/scope: isReview \? \(reviewReady&&/);
 assert.match(page,/catalogueReady\|\|isReview/);
 assert.match(page,/reviewScope\.rows\.map/);
 assert.match(page,/rows=\{reviewScope\.rows\}/);
 assert.match(page,/result\.dataset\.gedResult===restore\.id&&result\.getClientRects\(\)\.length>0/);
 assert.match(page,/onReset=\{resetReviewFilters\}/);
});
