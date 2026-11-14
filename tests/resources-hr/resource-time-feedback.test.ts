import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as timeContract from '../../src/lib/hr/resourceTime.ts';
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
