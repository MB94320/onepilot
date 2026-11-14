import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceTimeEntries,resourceTimeProjectKey,resourceTimeEditorMatch,resourceTimeIsSubmitted,resourceTimeDecisionRows,resourceTimeDecisionConfirmed,resourceTimeVersionFilter,resourceTimeRestorableStatus,resourceTimeCanRestore} from '../../src/lib/hr/resourceTime.ts';
import {resourceActualLoad} from '../../src/lib/projects/resourceWorkloadEngine.ts';
import {resourceTimeAlerts,timeAlertKind} from '../../src/lib/hr/resourceTimeAlerts.ts';
const base={employee_id:'resource',activity_date:'2026-10-23',total_hours:0,validation_manager_status:'approved',manager_validated_at:'2026-10-23T12:00:00Z'};
test('Time alerts distinguish actual submitted entries, drafts and missing cost evidence',()=>{
 const row={...base,status:'active',cost_currency:'EUR',total_hours:2,rate:0};
 const entries=[
  {...row,id:'submitted',validation_manager_status:'submitted'},
  {...row,id:'draft',validation_manager_status:'draft',cost_currency:'  '},
  {...row,id:'legacy-draft',validation_manager_status:null,status:'draft',total_hours:0},
  {...row,id:'rejected',validation_manager_status:'rejected',status:'rejected'},
  {...row,id:'rate',rate:NaN},
  {...row,id:'availability',is_availability_row:true,validation_manager_status:'submitted'},
  {...row,id:'archived',archived_at:'2026-10-24',validation_manager_status:'submitted'},
 ];
 const project=(rows:typeof entries)=>resourceTimeAlerts(rows,entry=>entry.total_hours,entry=>entry.rate);
 const result=project(entries);
 assert.deepEqual(result.active.map(entry=>entry.id),['submitted','draft','legacy-draft','rejected','rate']);
 assert.equal(result.worked.length,4);
 assert.deepEqual(result.rows.submitted.map(entry=>entry.id),['submitted']);
 assert.deepEqual(result.rows.draft.map(entry=>entry.id),['draft','legacy-draft','rejected']);
 assert.deepEqual(result.rows['missing-cost'].map(entry=>entry.id),['draft','rate']);
 assert.equal(project([]).worked.length,0);
 assert.equal(timeAlertKind('submitted'),'submitted');
 assert.equal(timeAlertKind('outside-scope'),null);
});
test('weekly editor rejects ambiguous legacy days without selecting or crashing',()=>{
 const row={...base,id:'one',canonical_project_id:null,activity_type:'intercontract'};
 assert.deepEqual(resourceTimeEditorMatch([row,{...row,id:'two'}],'resource',null,row.activity_date),{entry:undefined,ambiguous:true});
 assert.deepEqual(resourceTimeEditorMatch([row,{...row,id:'archived',archived_at:'2026-10-23'}],'resource',null,row.activity_date),{entry:row,ambiguous:false});
 assert.equal(resourceTimeEditorMatch([row],'other',null,row.activity_date).entry,undefined);
 assert.equal(resourceTimeEditorMatch([row],'resource','project',row.activity_date).entry,undefined);
});
test('canonical actual requires approval evidence; no legacy project inference',()=>{
 const rows=resourceTimeEntries([base,{...base,manager_validated_at:null},{...base,validation_manager_status:'submitted'},{...base,archived_at:'2026-10-23'}]);
 assert.equal(rows.length,1);assert.equal(rows[0].project_id,'');
 assert.equal(resourceActualLoad('resource','2026-10-23','2026-10-23',rows).actual,0);
});
test('missing actual stays unknown and only explicit canonical project is used',()=>{
 const rows=resourceTimeEntries([{...base,total_hours:null,canonical_project_id:'delivery'}]);
 assert.equal(rows[0].project_id,'delivery');
 assert.equal(resourceActualLoad('resource','2026-10-23','2026-10-23',rows).actual,null);
});
test('future activity and pre-approval cannot manufacture an actual',()=>{
 assert.equal(resourceTimeEntries([base],'2026-10-22').length,0);
 assert.equal(resourceTimeEntries([{...base,manager_validated_at:'2026-10-22T12:00:00Z'}],'2026-10-23').length,0);
 assert.equal(resourceTimeEntries([base],'2026-10-23').length,1);
});
test('canonical project identity never comes from a display number',()=>{
 assert.equal(resourceTimeProjectKey({canonical_project_id:'a',project_number:'OLD'}),resourceTimeProjectKey({canonical_project_id:'a',project_number:'NEW'}));
 assert.notEqual(resourceTimeProjectKey({canonical_project_id:'a',project_number:'SAME'}),resourceTimeProjectKey({canonical_project_id:'b',project_number:'SAME'}));
 assert.notEqual(resourceTimeProjectKey({project_number:'a'}),resourceTimeProjectKey({canonical_project_id:'a'}));
 assert.equal(resourceTimeProjectKey({activity_type:'intercontract',project_number:'IC-2025-0001'}),'activity:intercontract');
});

test('review queues exclude drafts, refused, approved and archived lines; approval is independent and cannot predate work',()=>{
 const submitted={...base,id:'submitted',validation_manager_status:'submitted',updated_at:'2026-10-23T12:00:00Z'};
 const rows=[
  submitted,{...submitted,id:'draft',validation_manager_status:'draft'},
  {...submitted,id:'rejected',validation_manager_status:'rejected'},{...base,id:'approved'},
  {...submitted,id:'own',employee_id:'reviewer'},
  {...submitted,id:'future',activity_date:'2026-10-25'},
  {...submitted,id:'archive-date',archived_at:'2026-10-23'},
  {...submitted,id:'archive-status',status:'archived'},
  {...submitted,id:'absence',is_availability_row:true},
  {...submitted,id:'unknown-owner',employee_id:null},
  {...submitted,id:'unknown-version',updated_at:null},
 ];
 assert.deepEqual(rows.filter(resourceTimeIsSubmitted).map(row=>row.id),['submitted','own','future','unknown-owner','unknown-version']);
 assert.deepEqual(resourceTimeDecisionRows(rows,'approved','reviewer','2026-10-24').map(row=>row.id),['submitted']);
 assert.deepEqual(resourceTimeDecisionRows(rows,'rejected','reviewer','2026-10-24').map(row=>row.id),['submitted','future']);
});

test('a decision is confirmed only by the exact returned IDs',()=>{
 assert.equal(resourceTimeDecisionConfirmed(['a','b'],['b','a']),true);
 for(const result of [null,[],['a'],['a','a'],['a','c']]) {
  assert.equal(resourceTimeDecisionConfirmed(['a','b'],result),false);
 }
 assert.equal(resourceTimeDecisionConfirmed([],[]),false);
});

test('refusal matches real UUID and timestamp versions and rejects invalid filter values',()=>{
 const id='36a9a785-31e6-44fe-b9f9-2132078b959d';
 for(const updated_at of ['2026-11-11T22:03:04.025652+00:00','2026-11-11T22:03:04Z']){
  assert.equal(resourceTimeVersionFilter({id,updated_at}),'and(id.eq.'+id+',updated_at.eq."'+updated_at+'")');
 }
 for(const updated_at of [null,'2026-11-11','2026-13-11T22:03:04Z','2026-11-11T22:03:04Z")']){
  assert.throws(()=>resourceTimeVersionFilter({id,updated_at}),/Rechargez/);
 }
 assert.throws(()=>resourceTimeVersionFilter({id:'not-a-uuid',updated_at:'2026-11-11T22:03:04Z'}),/Rechargez/);
});
test('archived time restores its known validation status and never reopens approved time',()=>{
 const row={...base,id:'a',status:'archived',archived_at:'2026-11-11',updated_at:'2026-11-11T22:03:04Z'};
 for(const state of ['draft','submitted','rejected']){
  const archived={...row,validation_manager_status:state};
  assert.equal(resourceTimeRestorableStatus(archived),state);
  assert.equal(resourceTimeCanRestore([archived]),true);
  assert.equal(resourceTimeCanRestore([archived,row]),false);
  assert.equal(resourceTimeRestorableStatus({...archived,updated_at:null}),null);
  assert.equal(resourceTimeRestorableStatus({...archived,status:state,archived_at:null}),null);
 }
 assert.equal(resourceTimeRestorableStatus(row),null);
 assert.equal(resourceTimeRestorableStatus({...row,validation_manager_status:null}),null);
 assert.equal(resourceTimeCanRestore(Array.from({length:63},()=>({...row,validation_manager_status:'submitted'}))),false);
});
