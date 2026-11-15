import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as timeContract from '../../src/lib/hr/resourceTime.ts';
import * as timeAlerts from '../../src/lib/hr/resourceTimeAlerts.ts';
import {resourceTimeSaveError,resourceTimeSameDecisionRows,resourceTimeDecisionConfirmed,resourceTimeDecisionRows,resourceTimeRejectionRemainder} from '../../src/lib/hr/resourceTime.ts';
test('an uncertain Time acknowledgement requires server reread and never claims rollback or leaks diagnostics',()=>{
 const message=resourceTimeSaveError('NETWORK','SENSITIVE_SENTINEL');assert.match(message,/non confirmée/);assert.match(message,/relecture serveur/);assert.ok(!message.includes('SENSITIVE_SENTINEL'));assert.ok(!message.includes('Aucune ligne'));
});
test('Time concurrency, approved immutability and validation failures keep actionable business feedback',()=>{
 assert.match(resourceTimeSaveError('P0001','RH_TIME_CONCURRENT_UPDATE'),/changé/);assert.match(resourceTimeSaveError('P0001','RH_APPROVED_TIME_IMMUTABLE'),/approuvée/);assert.match(resourceTimeSaveError('P0001','RH_TIME_DAILY_TOTAL_EXCEEDED'),/24 heures/);assert.match(resourceTimeSaveError('42501','SENSITIVE_SENTINEL'),/autorisation/);assert.ok(!resourceTimeSaveError('42501','SENSITIVE_SENTINEL').includes('SENSITIVE_SENTINEL'));
});

test('a rejection draft only applies to the same complete batch of submitted row versions',()=>{
 const row=(id:string,version='2026-11-06T12:00:00Z')=>({id,employee_id:'worker',activity_date:'2026-11-06',validation_manager_status:'submitted',updated_at:version});
 const first=row('row-1'),second=row('row-2');
 const open=[first,second];
 assert.equal(resourceTimeSameDecisionRows(open,[second,first]),true);
 assert.equal(resourceTimeSameDecisionRows(open,[first]),false);
 assert.equal(resourceTimeSameDecisionRows(open,[first,row(second.id,'2026-11-06T12:00:01Z')]),false);
 assert.equal(resourceTimeSameDecisionRows(open,[first,row('replacement')]),false);
 assert.equal(resourceTimeSameDecisionRows([first,first],[first,first]),false);
 const own={...second,employee_id:'reviewer'};
 assert.equal(resourceTimeSameDecisionRows(open,resourceTimeDecisionRows([first,own],'rejected','reviewer')),false);
 assert.equal(resourceTimeDecisionConfirmed(open.map(item=>item.id),[first.id]),false);
 assert.equal(resourceTimeDecisionConfirmed(open.map(item=>item.id),[first.id,second.id]),true);
});

test('the remaining rejection batch excludes confirmed, modified, missing and new rows',()=>{
 const row=(id:string)=>({id,employee_id:'worker',activity_date:'2026-11-06',validation_manager_status:'submitted',updated_at:'2026-11-06T12:00:00Z'});
 const eligible=row('untouched'),processed=row('rejected'),changed=row('changed'),missing=row('missing'),hidden=row('hidden'),fresh=row('new');
 const reviewed=[eligible,processed,changed,missing,hidden];
 const updated={...changed,updated_at:'2026-11-06T12:00:01Z'};
 const result=resourceTimeRejectionRemainder(reviewed,[eligible,updated,fresh],[
  eligible,{...processed,validation_manager_status:'rejected'},updated,hidden,fresh,
 ],'lead');
 assert.deepEqual(result,{rows:[eligible],unavailable:3});
 assert.deepEqual(resourceTimeRejectionRemainder([eligible],[eligible],[eligible,eligible],'lead'),{rows:[],unavailable:1});
 assert.deepEqual(resourceTimeRejectionRemainder([eligible],[eligible,eligible],[eligible],'lead'),{rows:[],unavailable:1});
 assert.deepEqual(resourceTimeRejectionRemainder([eligible],[],[{...eligible,validation_manager_status:null}],'lead'),{rows:[],unavailable:1});
 assert.deepEqual(resourceTimeRejectionRemainder([eligible],[],[{...eligible,validation_manager_status:'draft'}],'lead'),{rows:[],unavailable:1});
 assert.deepEqual(resourceTimeRejectionRemainder([eligible],[],[{...eligible,validation_manager_status:'approved'}],'lead'),{rows:[],unavailable:0});
});

test('a partial response from the real decision service never authorizes a retry of processed or newly visible rows',async()=>{
 const row=(last:string)=>({
  id:'33000000-0000-4000-8000-00000000000'+last,employee_id:'worker',activity_date:'2026-11-06',
  validation_manager_status:'submitted',updated_at:'2026-11-06T12:00:00Z',
 });
 const a=row('1'),b=row('2'),newRow=row('3');
 const tenant='00000000-0000-4000-8000-000000000222';
 const calls:{scope:Record<string,unknown>;filter:string;patch:Record<string,unknown>}[]=[];
 const mockClient={from(table:string){
  assert.equal(table,'hr_time_activity_entries');
  const scope:Record<string,unknown>={};
  let patch:Record<string,unknown>={},filter='';
  const query={
   update(next:Record<string,unknown>){patch=next;return query;},
   eq(column:string,value:unknown){scope[column]=value;return query;},
   neq(){return query;},is(){return query;},
   or(next:string){filter=next;return query;},
   select(){
    calls.push({scope,filter,patch});
    const id=filter.includes(a.id)?a.id:b.id;
    return Promise.resolve({data:[{id,validation_manager_status:'rejected'}],error:null});
   },
  };
  return query;
 }};
 const compiled=ts.transpileModule(readFileSync('src/lib/hr/saveTimeEntries.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 const exports:Record<string,unknown>={};
 new Function('require','exports',compiled)((name:string)=>name==='./resourceTime'?timeContract:{createClient:()=>mockClient},exports);
 const decide=exports.decideTimeEntries as typeof import('../../src/lib/hr/saveTimeEntries.ts').decideTimeEntries;
 await assert.rejects(decide(tenant,[a,b],'rejected','Review the category'),/Décision non confirmée/);
 const remainder=resourceTimeRejectionRemainder([a,b],[b,newRow],[{...a,validation_manager_status:'rejected'},b,newRow],'lead');
 assert.deepEqual(remainder,{rows:[b],unavailable:0});
 await decide(tenant,remainder.rows,'rejected','Review the category');
 assert.equal(calls.length,2);
 assert.equal(calls[1].scope.organization_id,tenant);
 assert.equal(calls[1].scope.validation_manager_status,'submitted');
 assert.match(calls[1].filter,new RegExp(b.id));
 assert.ok(!calls[1].filter.includes(a.id)&&!calls[1].filter.includes(newRow.id));
 assert.equal(calls[1].patch.manager_rejection_reason,'Review the category');
});

test('personal submission uses one governed RPC and confirms only a fresh matching row',async()=>{
 const stamp='2026-11-06T17:00:00.000Z';
 const tenant='10000000-0000-4000-8000-000000000001';
 const row={id:'20000000-0000-4000-8000-000000000001',organization_id:tenant,employee_id:'self',activity_date:'2026-11-06',
  canonical_project_id:'project',status:'rejected',validation_manager_status:'rejected',total_hours:4,updated_at:'2026-11-06T15:00:00Z'};
 type Reply={data:string[]|null;error:{code:string}|null;status:number};
 let reply:Reply={data:[row.id],error:null,status:200};
 const calls:{name:string;args:unknown}[]=[];
 const client={rpc(name:string,args:unknown){calls.push({name,args});return Promise.resolve(reply);}};
 const compiled=ts.transpileModule(readFileSync('src/lib/hr/saveTimeEntries.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 const exports:Record<string,unknown>={};
 new Function('require','exports',compiled)((name:string)=>name==='./resourceTime'?timeContract:{createClient:()=>client},exports);
 const submit=exports.submitOwnTimeEntry as typeof import('../../src/lib/hr/saveTimeEntries.ts').submitOwnTimeEntry;
 for(const entry of [{...row,employee_id:'other'},{...row,organization_id:'other'},{...row,finalized_at:stamp},{...row,manager_validated_at:stamp},
  {...row,updated_at:null},{...row,status:'submitted'},{...row,archived_at:stamp},{...row,total_hours:0},{...row,project_id:'legacy'}]){
  await assert.rejects(submit(tenant,'self',entry,stamp),/TIME_SUBMISSION_DENIED/);
 }
 assert.equal(calls.length,0);
 assert.deepEqual(await submit(tenant,'self',row,stamp),{rejected:false});
 assert.deepEqual(calls,[{name:'p6one_hr_save_time_entries',args:{p_organization_id:tenant,p_entries:[
  {id:row.id,expected_updated_at:row.updated_at,values:{status:'submitted',validation_manager_status:'submitted',submitted_at:stamp}},
 ]}}]);
 const verified={...row,status:'submitted',validation_manager_status:'submitted',submitted_at:stamp,updated_at:'2026-11-06T17:00:01Z'};
 assert.equal(timeContract.resourceTimeSubmissionReadback(row,stamp,[verified]),'confirmed');
 assert.equal(timeContract.resourceTimeSubmissionReadback(row,stamp,[verified,verified]),'unknown');
 assert.equal(timeContract.resourceTimeSubmissionReadback(row,stamp,[{...verified,submitted_at:'2026-11-06T16:00:00Z'}]),'unknown');
 assert.equal(timeContract.resourceTimeSubmissionReadback(row,stamp,[row]),'unknown');
 assert.equal(timeContract.resourceTimeSubmissionReadback(row,stamp,[row],true),'unchanged');
 reply={status:200,data:[],error:null};
 await assert.rejects(submit(tenant,'self',row,stamp),/TIME_SUBMISSION_UNCONFIRMED/);
 reply={status:503,data:null,error:{code:'unavailable'}};
 await assert.rejects(submit(tenant,'self',row,stamp),/TIME_SUBMISSION_UNCONFIRMED/);
 reply={status:403,data:null,error:{code:'42501'}};
 assert.deepEqual(await submit(tenant,'self',row,stamp),{rejected:true});
});

test('weekly drafting keeps the personal editable state and verifies the entire stored command batch',()=>{
 const tenant='10000000-0000-4000-8000-000000000001';
 const stamp='2026-11-06T17:00:00.000Z';
 const row={id:'20000000-0000-4000-8000-000000000001',organization_id:tenant,employee_id:'self',
  canonical_project_id:'project',activity_date:'2026-11-06',activity_type:'project_delivery',total_hours:4,
  updated_at:stamp,purchase_cost:0,expense_cost:0,purchase_currency:null,expense_currency:null,comments:'Design',
  avv_hours:0,management_hours:0,production_hours:4,rework_hours:0,training_hours:0,intercontract_hours:0};
 const lifecycle=timeContract.resourceTimeWeeklySaveState('draft',stamp);
 assert.deepEqual(lifecycle,{status:'draft',validation_manager_status:'draft',submitted_at:null});
 assert.deepEqual(timeContract.resourceTimeWeeklySaveState('next',stamp),{status:'submitted',validation_manager_status:'submitted',submitted_at:stamp});
 assert.deepEqual(timeContract.resourceTimeWeeklySaveState('submit',stamp),timeContract.resourceTimeWeeklySaveState('next',stamp));
 const draft={...row,...lifecycle};
 assert.equal(timeContract.resourceTimeWeeklyDraftAllowed(tenant,'self','self'),true);
 assert.equal(timeContract.resourceTimeWeeklyDraftAllowed(tenant,'self','self',draft),true);
 assert.equal(timeContract.resourceTimeWeeklyDraftAllowed(tenant,'self','other'),false);
 assert.equal(timeContract.resourceTimeWeeklyDraftAllowed(tenant,null,'self'),false);
 for(const blocked of [{...draft,organization_id:'other'},{...draft,employee_id:'other'},{...draft,status:'submitted'},
  {...draft,validation_manager_status:'submitted'},{...draft,validation_manager_status:'rejected'},{...draft,updated_at:null},
  {...draft,archived_at:stamp},{...draft,finalized_at:stamp},{...draft,manager_validated_at:stamp}]){
  assert.equal(timeContract.resourceTimeWeeklyDraftAllowed(tenant,'self','self',blocked),false);
 }
 const command={id:draft.id,expected_updated_at:null,values:{...draft}};
 const edit={...command,expected_updated_at:stamp};
 const newer={...draft,updated_at:'2026-11-06T17:01:00.000Z'};
 const check=timeContract.resourceTimeWeeklyDraftReadback;
 assert.equal(check(tenant,[command],[draft]),true);
 assert.equal(check(tenant,[edit],[newer]),true);
 assert.equal(check(tenant,[edit],[draft]),false);
 assert.equal(check(tenant,[command,edit],[draft]),false);
 assert.equal(check(tenant,[command],[draft,{...draft,organization_id:'other'}]),false);
 for(const changed of [{...draft,canonical_project_id:'different'},{...draft,activity_date:'2026-11-05'}, {...draft,total_hours:2},
  {...draft,comments:'Different'},{...draft,production_hours:3,rework_hours:1},{...draft,purchase_cost:null},
  {...draft,purchase_currency:'USD'},{...draft,expense_currency:'USD'},{...draft,submitted_at:stamp},
  {...draft,status:'submitted'},{...draft,employee_id:'other'}]){
  assert.equal(check(tenant,[command],[changed]),false);
 }
 const second={...command,id:'20000000-0000-4000-8000-000000000002'};
 assert.equal(check(tenant,[command,second],[draft]),false);
 assert.equal(check(tenant,[command,second],[draft,{...draft,id:second.id}]),true);
});

test('a weekly draft command uses the existing RPC with a stable ID and can be verified after a lost response',async()=>{
 const tenant='10000000-0000-4000-8000-000000000001';
 const id='20000000-0000-4000-8000-000000000001';
 const stamp='2026-11-06T17:00:00.000Z';
 const values={
  employee_id:'self',canonical_project_id:null,activity_date:'2026-11-06',activity_type:'intercontract',
  avv_hours:0,management_hours:0,production_hours:0,rework_hours:0,training_hours:0,intercontract_hours:1,total_hours:1,
  purchase_cost:0,expense_cost:0,purchase_currency:null,expense_currency:null,comments:'Synthetic fixture',
  ...timeContract.resourceTimeWeeklySaveState('draft',stamp),
 };
 const command={id,expected_updated_at:null,values};
 const captured:unknown[]=[];
 const readback:Parameters<typeof timeContract.resourceTimeWeeklyDraftReadback>[2][number][]=[];
 const client={rpc(name:string,args:unknown){
  captured.push([name,args]);
  readback.push({id,organization_id:tenant,updated_at:stamp,...values});
  return Promise.resolve({data:null,error:{code:'NETWORK'},status:503});
 }};
 const compiled=ts.transpileModule(readFileSync('src/lib/hr/saveTimeEntries.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 const exports:Record<string,unknown>={};
 new Function('require','exports',compiled)((name:string)=>name==='./resourceTime'?timeContract:{createClient:()=>client},exports);
 const save=exports.saveTimeEntries as typeof import('../../src/lib/hr/saveTimeEntries.ts').saveTimeEntries;
 await assert.rejects(save(tenant,[command]),/non confirmée/);
 assert.deepEqual(captured,[['p6one_hr_save_time_entries',{p_organization_id:tenant,p_entries:[command]}]]);
 assert.equal(timeContract.resourceTimeWeeklyDraftReadback(tenant,[command],readback),true);
 assert.equal(timeContract.resourceTimeWeeklyDraftReadback(tenant,[command],[]),false);
 const source=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
 assert.match(source,/catch\{\/\* The transaction may have completed before the response was lost\. \*\/\}\s*if\(!await refreshWeek\(attempt\)\)/);
 assert.match(source,/expected_updated_at:existing\?\.updated_at\?\?null/);
 assert.match(source,/scopeUnavailable/);
});

test('a weekly receipt exposes only the same, currently readable personal draft and version',()=>{
 const tenant='10000000-0000-4000-8000-000000000001';
 const project='30000000-0000-4000-8000-000000000001';
 const stamp='2026-11-06T17:00:00.000Z';
 const first={id:'20000000-0000-4000-8000-000000000001',organization_id:tenant,employee_id:'self',canonical_project_id:project,
  activity_date:'2026-11-06',status:'draft',validation_manager_status:'draft',updated_at:stamp,total_hours:1,archived_at:null};
 const second={...first,id:'20000000-0000-4000-8000-000000000002',activity_date:'2026-11-07'};
 const refs=timeAlerts.weeklyDraftReferences(tenant,'self',[first.id,second.id],[second,first]);
 assert.deepEqual(refs,[{id:first.id,canonical_project_id:project,activity_date:first.activity_date,updated_at:stamp},
  {id:second.id,canonical_project_id:project,activity_date:second.activity_date,updated_at:stamp}]);
 assert.deepEqual(timeAlerts.weeklyDraftReferences(tenant,'self',[first.id,second.id],[first]),[]);
 assert.deepEqual(timeAlerts.weeklyDraftReferences(tenant,'self',[first.id,first.id],[first]),[]);
 assert.deepEqual(timeAlerts.weeklyDraftReferences(tenant,'self',[first.id],[first,{...first,organization_id:'foreign'}]),[]);
 assert.deepEqual(timeAlerts.currentWeeklyDraftRows(tenant,'self',refs,[first,second]),[first,second]);
 for(const changed of [
  {...second,updated_at:'2026-11-06T17:00:01Z'}, {...second,employee_id:'other'}, {...second,organization_id:'foreign'},
  {...second,canonical_project_id:'other'}, {...second,activity_date:'2026-11-08'}, {...second,status:'submitted'},
  {...second,status:'rejected',validation_manager_status:'rejected'}, {...second,archived_at:stamp}, {...second,manager_validated_at:stamp},
 ]){
  assert.deepEqual(timeAlerts.currentWeeklyDraftRows(tenant,'self',refs,[first,changed]),[first]);
 }
 assert.deepEqual(timeAlerts.currentWeeklyDraftRows(tenant,'self',refs,[first,{...first,organization_id:'foreign'},second]),[second]);
 assert.deepEqual(timeAlerts.currentWeeklyDraftRows(tenant,'other',refs,[first,second]),[]);
 assert.equal(timeAlerts.weeklyDraftAlertSelection({...first,canonical_project_id:null,activity_type:'intercontract'}).project,'activity:intercontract');
 assert.equal(timeContract.resourceTimeSubmissionIssue(first,tenant,'self'),undefined);
});



test('weekly submission accepts only the exact saved batch with its submitted stamp and current versions',()=>{
 const tenant='10000000-0000-4000-8000-000000000001';
 const stamp='2026-11-06T17:00:00.000Z',previous='2026-11-06T16:59:01.100Z';
 const values={employee_id:'self',canonical_project_id:'project',activity_date:'2026-11-06',activity_type:'project_delivery',
  avv_hours:0,management_hours:0,production_hours:4,rework_hours:0,training_hours:0,intercontract_hours:0,total_hours:4,
  purchase_cost:0,expense_cost:0,purchase_currency:null,expense_currency:null,comments:'Integration',
  ...timeContract.resourceTimeWeeklySaveState('submit',stamp),
 };
 const first={id:'20000000-0000-4000-8000-000000000001',expected_updated_at:previous,values};
 const second={id:'20000000-0000-4000-8000-000000000002',expected_updated_at:null,values:{...values,activity_date:'2026-11-07'}};
 const stored={id:first.id,organization_id:tenant,updated_at:stamp,...values,submitted_at:'2026-11-06T18:00:00+01:00'};
 const storedSecond={...stored,id:second.id,activity_date:second.values.activity_date};
 const verify=timeContract.resourceTimeWeeklySubmissionReadback;
 assert.equal(verify(tenant,[first,second],[stored,storedSecond]),true);
 assert.equal(verify(tenant,[first,second],[stored]),false);
 assert.equal(verify(tenant,[first,second],[stored,storedSecond,{...storedSecond,organization_id:'different'}]),false);
 for(const changed of [
  {...stored,updated_at:previous},{...stored,updated_at:'invalid'},{...stored,organization_id:'different'},
  {...stored,employee_id:'other'},{...stored,canonical_project_id:'other'},{...stored,activity_date:'2026-11-05'},
  {...stored,submitted_at:'2026-11-06T16:59:00Z'},{...stored,submitted_at:null},{...stored,validation_manager_status:'approved'},
  {...stored,finalized_at:stamp},{...stored,archived_at:stamp},{...stored,production_hours:0},{...stored,comments:'Other version'},
 ]){
  assert.equal(verify(tenant,[first,second],[changed,storedSecond]),false);
 }
 assert.equal(verify(tenant,[{...first,values:{...first.values,status:'draft'}}],[stored]),false);
});

test('a lost weekly submit acknowledgement is recoverable through the existing RPC contract and canonical read',async()=>{
 const tenant='10000000-0000-4000-8000-000000000001',id='20000000-0000-4000-8000-000000000001';
 const stamp='2026-11-06T17:00:00Z';
 const values={employee_id:'self',canonical_project_id:'atlas',activity_date:'2026-11-06',activity_type:'project_delivery',
  avv_hours:0,management_hours:0,production_hours:3,rework_hours:0,training_hours:0,intercontract_hours:0,total_hours:3,
  purchase_cost:0,expense_cost:0,purchase_currency:null,expense_currency:null,comments:'Per verified assignment',
  ...timeContract.resourceTimeWeeklySaveState('submit',stamp)};
 const command={id,expected_updated_at:null,values};
 const writes:unknown[]=[];
 const stored:Parameters<typeof timeContract.resourceTimeWeeklySubmissionReadback>[2][number][]=[];
 const client={rpc(name:string,args:unknown){
  writes.push([name,args]);
  stored.push({id,organization_id:tenant,updated_at:'2026-11-06T17:00:01Z',...values});
  return Promise.resolve({data:null,error:{code:'NETWORK'},status:503});
 }};
 const source=readFileSync('src/lib/hr/saveTimeEntries.ts','utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 const exports:Record<string,unknown>={};
 new Function('require','exports',compiled)((name:string)=>name==='./resourceTime'?timeContract:{createClient:()=>client},exports);
 const save=exports.saveTimeEntries as typeof import('../../src/lib/hr/saveTimeEntries.ts').saveTimeEntries;
 await assert.rejects(save(tenant,[command]),/non confirmée/);
 assert.equal(timeContract.resourceTimeWeeklySubmissionReadback(tenant,[command],[]),false);
 assert.equal(timeContract.resourceTimeWeeklySubmissionReadback(tenant,[command],stored),true);
 assert.deepEqual(writes,[['p6one_hr_save_time_entries',{p_organization_id:tenant,p_entries:[command]}]]);
 const editor=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
 const verify=editor.slice(editor.indexOf('async function verifyWeekOnly()'),editor.indexOf("async function save(mode:'draft'"));
 assert.match(verify,/if\(!unconfirmed\|\|!canVerifyWeek\|\|pending.current\)return/);
 assert.match(verify,/await refreshWeek\(unconfirmed\)/);
 assert.doesNotMatch(verify,/saveTimeEntries|\.rpc/);
 assert.match(editor,/resourceTimeWeeklySubmissionReadback\(data\.organization\.id,commands,refreshed\.entries\)\)return false;\s*onSubmitted/);
 assert.match(editor,/!recoveringArchive&&!recoveringWeek/);
 assert.match(editor,/onSubmitted=\{ids=>\{if\(ownedWeeklyDraft\.assignment\)setWeeklySubmissionReceipt/);
 assert.match(editor,/tab:'alerts'[^\n]+submittedTimeAlertSelection\(row\.id,'submitted'\)/);
 const location=new URL('https://local.test/asteria/rh/temps-activites?tab=alerts&timeAlert=submitted&timeAlertEntry='+id);
 const reloaded=new URL(location.href);
 const queued=timeAlerts.resourceTimeAlerts(stored,row=>row.total_hours??0,()=>0).rows.submitted;
 assert.equal(timeAlerts.resourceTimeAlertEntry(queued,reloaded.searchParams.getAll('timeAlertEntry'),tenant)?.id,id);
 assert.equal(timeAlerts.resourceTimeAlertEntry(queued,reloaded.searchParams.getAll('timeAlertEntry'),'outside'),null);
});

test('the alert action checks tenant authority and uses a readback before updating the outcome',()=>{
 const source=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
 assert.match(source,/canSubmitAlert=canVerifySubmission&&!query\.isError&&!query\.isFetching/);
 assert.match(source,/submissionPending\.current=true/);
 assert.match(source,/await submitOwnTimeEntry\(data\.organization\.id,data\.selfEmployeeId,row,submittedAt\)/);
 assert.match(source,/refreshed\.data\.entries,rejected\)/);
 assert.match(source,/alertSubmission\.state!=='unchanged'/);
 assert.match(source,/Verify submission/);
 assert.match(source,/Resubmit for approval/);
});

test('the mounted rejection waits for confirmation, retains a reason on failure and rechecks the batch after refresh',()=>{
 const source=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
 assert.match(source,/detailRows=resourceTimeDecisionRows\(summary\.detailRows,'rejected',selfEmployeeId\)/);
 assert.match(source,/sameRejection=!!rejection&&resourceTimeSameDecisionRows\(rejection\.summary\.detailRows,checkedRows\)/);
 assert.match(source,/await onReject\(rejection\.summary,comment\);\s*if\(resumed\)setRejection\([\s\S]*?else setRejection\(null\);/);
 assert.match(source,/submitting\.current=true/);
 assert.match(source,/onReject=\{async\(summary,comment\)=>\{await bulkStatusMutation\.mutateAsync/);
 assert.match(source,/onSettled:\(\)=>queryClient\.invalidateQueries/);
 assert.match(source,/Your reason is preserved in this drawer/);
 assert.match(source,/Ce lot a changé/);
 assert.match(source,/onClick=\{reviewRemainder\}/);
 assert.match(source,/rejection\.summary\.detailRows\.map\(row=>/);
 assert.match(source,/remainder\.unavailable/);
 assert.match(source,/refreshFailed&&<P6Button[^>]*onClick=\{onRefresh\}/);
 assert.match(source,/status==='rejected'&&\(query\.isError\|\|query\.isFetching/);
 assert.match(source,/canDecide=\{Boolean\(!query\.isError&&viewCapabilities\.canWrite&&viewCapabilities\.canValidate/);
});
