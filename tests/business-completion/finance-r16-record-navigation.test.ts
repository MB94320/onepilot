import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const source=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
const defaults={finance_view:'pilotage',finance_layout:'table',finance_project:'',finance_invoice:'',finance_period:'',finance_year:'',finance_alert:'',finance_record:''};

test('a selected receivable survives F5 with its Finance scope',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const opened=mergeWorkspaceQuery(new URLSearchParams('finance_project=project-a&finance_year=2026&finance_alert=overdue'),defaults,{finance_record:id});
 const reloaded=readWorkspaceQuery(new URLSearchParams(opened),defaults);
 assert.equal(reloaded.finance_record,id);
 assert.equal(reloaded.finance_project,'project-a');
 assert.equal(reloaded.finance_year,'2026');
 assert.equal(reloaded.finance_alert,'overdue');
});

test('closing the receivable keeps project, invoice and alert filters',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const query=new URLSearchParams(`finance_project=project-a&finance_invoice=INV-42&finance_period=period-a&finance_alert=overdue&finance_record=${id}`);
 const closed=mergeWorkspaceQuery(query,defaults,{finance_record:''});
 assert.doesNotMatch(closed,/finance_record=/);
 for(const value of ['finance_project=project-a','finance_invoice=INV-42','finance_period=period-a','finance_alert=overdue'])assert.match(closed,new RegExp(value));
});

test('the drawer resolves only a row returned by the loaded tenant source',()=>{
 assert.match(source,/finance_record:""/);
 assert.match(source,/sourceRows\.find\(row=>row\.id===workspace\.finance_record\)\?\?null/);
 assert.match(source,/setWorkspace\(\{finance_record:row\?\.id\?\?""\}\)/);
 assert.match(source,/onClose=\{\(\)=>setSelected\(null\)\}/);
 assert.doesNotMatch(source,/service_role|supabase\.auth\.admin/);
});
