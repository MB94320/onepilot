import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
const defaults={
 finance_view:'pilotage',finance_layout:'table',finance_project:'',finance_invoice:'',finance_period:'',finance_year:'',
 finance_search:'',finance_status:'',finance_alert:'',finance_record:'',finance_cash_check:'',finance_report_origin:'',finance_report_project:'',
};

test('receivables filter by a locale-independent business status while rendering localized labels',()=>{
 assert.match(page,/finance_search:"",finance_alert:"",finance_status:""/);
 assert.match(page,/const localizedRegister=collectionMode\|\|isCash/);
 assert.match(page,/const storesRegisterFilters=localizedRegister\|\|isValuation/);
 assert.match(page,/const requestedStatusFilter=storesRegisterFilters\?workspace\.finance_status:localStatusFilter/);
 assert.match(page,/const requestedStatusKnown=isCash\?Object\.hasOwn\(cashCopy\.status,requestedStatusFilter\)/);
 assert.match(page,/Object\.hasOwn\(collectionsCopy\.statuses,requestedStatusFilter\)/);
 assert.match(page,/const statusFilter=requestedStatusKnown\?requestedStatusFilter:""/);
 assert.match(page,/receivableStatus===receivableDueState\?receivableDueState:receivableStatus/);
 assert.match(page,/row\.displayStatusKey===statusFilter/);
 assert.match(page,/const missingStatusLabel=statusFilter&&!statuses\.some\(status=>status\.key===statusFilter\)/);
 assert.match(page,/keyedLabel\(collectionsCopy\.statuses,statusFilter\)\?\?keyedLabel\(collectionsCopy\.dueState,statusFilter\)/);
 assert.match(page,/const statusOptions=missingStatusLabel\?\[\.\.\.statuses,\{key:statusFilter,label:missingStatusLabel\}\]/);
 assert.match(page,/statusOptions\.map\(\(status\) => <option key=\{status\.key\} value=\{status\.key\}>\{status\.label\}<\/option>\)/);

 const fr=getFinanceCollectionsCopy('FR');
 const en=getFinanceCollectionsCopy('EN');
 assert.equal(fr.statuses.promise_received,'Promesse reçue');
 assert.equal(en.statuses.promise_received,'Promise received');
 assert.notEqual(fr.statuses.promise_received,en.statuses.promise_received);
});

test('the exact receivables status survives F5 with project, search and selected record',()=>{
 const project='11111111-1111-4111-8111-111111111111';
 const record='22222222-2222-4222-8222-222222222222';
 const initial=new URLSearchParams({finance_project:project,finance_search:'atlas',finance_record:record});
 const serialized=mergeWorkspaceQuery(initial,defaults,{finance_status:'promise_received'});
 const restored=readWorkspaceQuery(new URLSearchParams(serialized),defaults);
 assert.equal(restored.finance_status,'promise_received');
 assert.equal(restored.finance_project,project);
 assert.equal(restored.finance_search,'atlas');
 assert.equal(restored.finance_record,record);

 const reset=mergeWorkspaceQuery(new URLSearchParams(serialized),defaults,{finance_status:''});
 assert.equal(new URLSearchParams(reset).has('finance_status'),false);
 assert.match(page,/setLocalStatusFilter\(""\); setWorkspace\(\{finance_search:"",finance_status:""/);
});

test('an unknown URL status is ignored instead of producing a false empty register',()=>{
 assert.match(page,/const statusFilter=requestedStatusKnown\?requestedStatusFilter:""/);
 assert.match(page,/!statusFilter\|\|row\.displayStatusKey===statusFilter/);
});
