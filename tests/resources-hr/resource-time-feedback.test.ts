import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resourceTimeSaveError,resourceTimeSameDecisionRows,resourceTimeDecisionConfirmed,resourceTimeDecisionRows} from '../../src/lib/hr/resourceTime.ts';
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

test('the mounted rejection waits for confirmation, retains a reason on failure and rechecks the batch after refresh',()=>{
 const source=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
 assert.match(source,/detailRows=resourceTimeDecisionRows\(summary\.detailRows,'rejected',selfEmployeeId\)/);
 assert.match(source,/sameRejection=!!rejection&&resourceTimeSameDecisionRows\(rejection\.summary\.detailRows,currentRows\)/);
 assert.match(source,/await onReject\(rejection\.summary,comment\);\s*setRejection\(null\);/);
 assert.match(source,/submitting\.current=true/);
 assert.match(source,/onReject=\{async\(summary,comment\)=>\{await bulkStatusMutation\.mutateAsync/);
 assert.match(source,/onSettled:\(\)=>queryClient\.invalidateQueries/);
 assert.match(source,/Your reason is preserved in this drawer/);
 assert.match(source,/Ce lot a changé/);
 assert.match(source,/refreshFailed&&<P6Button[^>]*onClick=\{onRefresh\}/);
 assert.match(source,/status==='rejected'&&\(query\.isError\|\|query\.isFetching/);
 assert.match(source,/canDecide=\{Boolean\(!query\.isError&&viewCapabilities\.canWrite&&viewCapabilities\.canValidate/);
});
