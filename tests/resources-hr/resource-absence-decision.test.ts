import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resourceAbsenceDecisionAllowed,resourceAbsenceDecisionOutcome,resourceAbsenceDecisionReadback,resourceAbsenceDecisionSelection} from '../../src/lib/hr/resourceAbsencePresentation.ts';
import {getHrAbsenceCopy,selectedHrAbsence} from '../../src/components/hr/HrAbsenceCopy.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const row={id:'absence',organization_id:'tenant',employee_id:'resource',updated_at:'2026-11-14T12:00:00.123455Z',status:'submitted',is_archived:false};
const attempt={row,action:'reject',comment:'Dated refusal evidence'} as const;
const rejected={...row,status:'rejected',updated_at:'2026-11-14T12:00:00.123456Z',hr_comment:attempt.comment};
const caps={canWrite:true,canValidate:true,canApprove:false};

test('absence decisions use current scope and independent privileges',()=>{
 assert.equal(resourceAbsenceDecisionAllowed(row,'reject','tenant',caps,true),true);
 assert.equal(resourceAbsenceDecisionAllowed(row,'reject','tenant',{canWrite:true},true),false);
 assert.equal(resourceAbsenceDecisionAllowed(row,'reject','tenant',{...caps,canWrite:false},true),false);
 assert.equal(resourceAbsenceDecisionAllowed(row,'reject','another',caps,true),false);
 assert.equal(resourceAbsenceDecisionAllowed(row,'reject','tenant',caps,false),false);
 assert.equal(resourceAbsenceDecisionAllowed({...row,status:'cancelled'},'reject','tenant',caps,true),false);
 assert.equal(resourceAbsenceDecisionAllowed({...row,updated_at:null},'reject','tenant',caps,true),false);
 assert.equal(resourceAbsenceDecisionAllowed({...row,is_archived:true},'reject','tenant',caps,true),false);
 assert.equal(resourceAbsenceDecisionAllowed({...row,status:'approved'},'cancel','tenant',caps,true),false);
 const approve={...caps,canApprove:true};
 assert.equal(resourceAbsenceDecisionAllowed({...row,status:'approved'},'cancel','tenant',approve,true),true);
 assert.equal(resourceAbsenceDecisionAllowed(row,'archive','tenant',approve,true),true);
 assert.equal(resourceAbsenceDecisionAllowed(row,'restore','tenant',approve,true),false);
 assert.equal(resourceAbsenceDecisionAllowed({...row,is_archived:true},'restore','tenant',approve,true),true);
});

test('RPC decision only acknowledges an exact UUID and distinguishes refusal from uncertain delivery',()=>{
 assert.deepEqual(resourceAbsenceDecisionOutcome(row.id,{status:200,data:row.id,error:null}),{state:'acknowledged'});
 for(const data of [null,[],[row.id],{id:row.id},'another'])
  assert.deepEqual(resourceAbsenceDecisionOutcome(row.id,{status:200,data,error:null}),{state:'uncertain'});
 const error={message:'RH_ABSENCE_INDEPENDENT_AUTHORITY_REQUIRED'};
 assert.deepEqual(resourceAbsenceDecisionOutcome(row.id,{status:403,data:null,error}),{state:'refused',message:error.message});
 for(const status of [0,408,500,503])
  assert.deepEqual(resourceAbsenceDecisionOutcome(row.id,{status,data:null,error}),{state:'uncertain'});
});

test('a reasoned refusal must match the exact newer authorized request and return from the approvals queue',()=>{
 assert.equal(resourceAbsenceDecisionReadback(attempt,[rejected]),rejected);
 for(const updated of [
  {...rejected,id:'other'},{...rejected,organization_id:'other'},{...rejected,employee_id:'other'},
  {...rejected,updated_at:'2026-11-14T13:00:00.123455+01:00'},{...rejected,hr_comment:'Different'},
  {...rejected,is_archived:true},{...rejected,status:'approved'},
 ])assert.equal(resourceAbsenceDecisionReadback(attempt,[updated]),null);
 assert.equal(resourceAbsenceDecisionReadback(attempt,[rejected,rejected]),null);
 const restored={...rejected,status:'draft'};
 assert.equal(resourceAbsenceDecisionReadback({row:rejected,action:'reopen',comment:'Rework'},
  [{...restored,updated_at:'2026-11-14T12:00:00.123457Z'}])?.status,'draft');
 const original=new URLSearchParams('absence_view=approvals&absence_status=submitted&resource=resource&absence_from=2026-11-14&absence_to=2026-11-19&absence_search=training');
 const defaults={absence_view:'requests',absence_request:'',absence_status:'all'};
 const reloaded=new URLSearchParams(mergeWorkspaceQuery(original,defaults,resourceAbsenceDecisionSelection(rejected,'submitted')));
 assert.equal(reloaded.get('absence_view'),'requests');
 assert.equal(reloaded.get('absence_status'),'rejected');
 assert.equal(reloaded.get('resource'),'resource');
 assert.equal(reloaded.get('absence_from'),'2026-11-14');
 assert.equal(reloaded.get('absence_to'),'2026-11-19');
 assert.equal(reloaded.get('absence_search'),'training');
 assert.equal(selectedHrAbsence([rejected],reloaded.getAll('absence_request')),rejected);
 assert.equal(resourceAbsenceDecisionSelection({...rejected,is_archived:true},'all').absence_status,'archived');
 assert.equal(resourceAbsenceDecisionSelection({...rejected,is_archived:false},'archived').absence_status,'rejected');
});

test('the mounted decisions keep the refusal reason and use read-only recovery after a lost response',()=>{
 const page=readFileSync('src/components/hr/HrAbsencesPage.tsx','utf8');
 assert.match(page,/canSubmit=Boolean\(decision&&latestDecision&&latestDecision\.updated_at===decision\.row\.updated_at/);
 assert.match(page,/decideAbsence\(db,data\.source,data\.organization\.id,attempt\.row\.id,attempt\.row\.updated_at,\s*attempt\.action,attempt\.comment\)/);
 const readOnlyRecovery=page.slice(page.indexOf('async function verifyDecision('),page.indexOf('async function submitDecision('));
 assert.match(readOnlyRecovery,/resourceAbsenceDecisionReadback\(attempt,refreshed\.data\.requests\)/);
 assert.match(readOnlyRecovery,/window\.location\.href===origin/);
 assert.doesNotMatch(readOnlyRecovery,/\.rpc\(|decideAbsence\(/);
 assert.match(page,/valid=\{Boolean\(comment\.trim\(\)\)&&canSubmit&&!unconfirmed\}/);
 assert.match(page,/receipt\.acknowledged\?copy\.decision\.saved:copy\.decision\.observed/);
 assert.match(getHrAbsenceCopy('FR').decision.observed,/auteur.*pas pu/);
 assert.match(getHrAbsenceCopy('EN').decision.observed,/author could not/);
 const form=readFileSync('src/components/hr/HrCanonicalAbsenceForm.tsx','utf8');
 assert.match(form,/consultation&&request\?\.status==='rejected'/);
 assert.match(form,/hrAbsenceText\(request\.hr_comment,language\)/);
 assert.match(form,/hrAbsenceDate\(request\.rejected_at,language,true\)/);
});
