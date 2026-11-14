import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {financeCollectionFollowUpReason,financeCollectionNeedsFollowUp,financeCollectionFollowUpSummary} from '../../src/lib/finance/collectionFollowUp.ts';

const today='2026-11-14';
const overdue={outstanding:100,dueDate:'2026-11-01',owner:'Finance',nextReminder:'2026-11-20',status:'due'};

test('follow-up decisions distinguish ownership, scheduling and a reminder due today',()=>{
  assert.equal(financeCollectionFollowUpReason({...overdue,owner:''},today),'missing_owner');
  assert.equal(financeCollectionFollowUpReason({...overdue,nextReminder:null},today),'missing_reminder');
  assert.equal(financeCollectionFollowUpReason({...overdue,nextReminder:today},today),'reminder_due');
  assert.equal(financeCollectionFollowUpReason({...overdue,nextReminder:'2026-11-13'},today),'reminder_due');
  assert.equal(financeCollectionFollowUpReason(overdue,today),null);
});

test('terminal collection statuses never create reminder work from a historical positive balance',()=>{
  for(const status of ['collected','written_off']){
    const row={...overdue,status,owner:'',nextReminder:null};
    assert.equal(financeCollectionFollowUpReason(row,today),null);
    assert.equal(financeCollectionNeedsFollowUp(row,today),false);
  }
  assert.deepEqual(financeCollectionFollowUpSummary([
    {...overdue,status:'collected',owner:'',nextReminder:null},
    {...overdue,status:'written_off',owner:'',nextReminder:null},
    {...overdue,status:'due',owner:'',nextReminder:null},
  ],today),{count:1,amount:100});
});

test('non-actionable or unmeasured balances fail closed',()=>{
  assert.equal(financeCollectionFollowUpReason({...overdue,outstanding:null},today),null);
  assert.equal(financeCollectionFollowUpReason({...overdue,outstanding:0},today),null);
  assert.equal(financeCollectionFollowUpReason({...overdue,dueDate:today},today),null);
  assert.equal(financeCollectionFollowUpReason({...overdue,dueDate:'invalid'},today),null);
  assert.equal(financeCollectionFollowUpReason(overdue,'invalid'),null);
});

test('the exact alert drawer explains the actionable decision in FR and EN',()=>{
  const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
  assert.match(page,/status:row\.period\.collection_status/);
  assert.match(page,/collectionAlert==='followup'\?financeCollectionFollowUpReason\(selectedReceivable,asOf\):null/);
  assert.match(page,/selectedFollowUpReason&&<P6CoverageNotice title=\{collectionsCopy\.alerts\.followupDecision\}/);
  assert.match(page,/collectionsCopy\.alerts\.followupReasons\[selectedFollowUpReason\]/);
  const fr=getFinanceCollectionsCopy('FR').alerts,en=getFinanceCollectionsCopy('EN').alerts;
  assert.equal(fr.followupDecision,'Décision de relance');
  assert.equal(en.followupDecision,'Reminder decision');
  assert.match(fr.followupReasons.reminder_due,/arrivée à échéance/);
  assert.match(en.followupReasons.reminder_due,/is due/);
});
