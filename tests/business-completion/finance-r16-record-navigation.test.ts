import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {financePeriodSourceHref,financeInvoiceScopeMatches,readFinanceInvoiceScope,readFinanceRecordRequest,readFinancePeriodOrigin} from '../../src/lib/business/financePeriods.ts';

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
 assert.match(source,/scopedSourceRows\.find\(row=>row\.id===recordRequest\?\.id\)\?\?null/);
 assert.match(source,/setWorkspace\(\{finance_record:row\?\.id\?\?""\}\)/);
 assert.match(source,/onClose=\{closeSelectedFinanceRecord\}/);
 assert.match(source,/const closeSelectedFinanceRecord=\(\)=>\{[^]*?setCollectionPayment\(null\);setSelected\(null\)/);
 assert.doesNotMatch(source,/service_role|supabase\.auth\.admin/);
});

test('duplicate and malformed Finance record selections fail closed and can be cleared',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 assert.equal(readFinanceRecordRequest(new URLSearchParams()),null);
 assert.deepEqual(readFinanceRecordRequest(new URLSearchParams({finance_record:id})),{id});
 assert.deepEqual(readFinanceRecordRequest(new URLSearchParams('finance_record='+id+'&finance_record='+id)),{id:null});
 assert.deepEqual(readFinanceRecordRequest(new URLSearchParams({finance_record:'other'})),{id:null});
 assert.match(source,/recordUnavailable&&<P6CoverageNotice[^]*?onClick=\{\(\)=>setSelected\(null\)\}/);
});

test('billing round trip preserves exact reconciliation period without trusting arbitrary return URLs',()=>{
 const project='11111111-1111-4111-8111-111111111111';
 const period='22222222-2222-4222-8222-222222222222';
 const billing=new URL(financePeriodSourceHref('asteria','facturation',project,period,'2026-09-01',true)!,'http://localhost');
 assert.equal(readFinancePeriodOrigin(billing.searchParams),true);
 billing.searchParams.append('finance_origin','https://example.com');
 assert.equal(readFinancePeriodOrigin(billing.searchParams),false);
 const back=new URL(financePeriodSourceHref('asteria','tresorerie',project,period,'2026-09-01',true)!,'http://localhost');
 assert.equal(back.pathname,'/asteria/finance/tresorerie');
 assert.equal(back.searchParams.get('finance_cash_check'),'reconcile');
 assert.deepEqual(readFinanceInvoiceScope(back.searchParams),{id:period,project,year:'2026'});
 assert.deepEqual(readFinanceRecordRequest(back.searchParams),{id:period});
});

test('cash and billing can open the same exact period without an invoice reference',()=>{
 const project='11111111-1111-4111-8111-111111111111';
 const period='22222222-2222-4222-8222-222222222222';
 for(const destination of ['tresorerie','facturation'] as const){
  const href=financePeriodSourceHref('Nexa Conseil',destination,project,period,'2026-03-01')!;
  const url=new URL(href,'http://localhost');
  assert.equal(url.pathname,'/Nexa%20Conseil/finance/'+destination);
  assert.equal(url.searchParams.get('finance_record'),period);
  const row={id:period,projectId:project,periodStart:'2026-03-01',reference:null};
  const scope=readFinanceInvoiceScope(url.searchParams)!;
  assert.equal(financeInvoiceScopeMatches(scope,row),true);
  assert.equal(financeInvoiceScopeMatches(scope,{...row,id:project}),false);
  assert.equal(financeInvoiceScopeMatches(scope,{...row,projectId:period}),false);
  assert.equal(financeInvoiceScopeMatches(scope,{...row,periodStart:'2025-03-01'}),false);
 }
 assert.equal(financePeriodSourceHref('nexa','facturation',project,period,'2026-02-30'),null);
 assert.match(source,/mode==='cash'\?'facturation':'tresorerie'/);
 assert.match(source,/active\?\.id===organizationId&&allowedModules\.includes\('finance'\)/);
 assert.match(source,/!scopedSourceRows\.length\?collectionsCopy\.periodSource\.unavailable/);
});
