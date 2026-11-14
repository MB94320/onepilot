import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
const defaults={
  finance_view:'pilotage',finance_layout:'table',finance_project:'',finance_invoice:'',finance_period:'',
  finance_year:'',finance_search:'',finance_alert:'',finance_record:'',finance_cash_check:'',
  finance_report_origin:'',finance_report_project:'',
};

test('the active receivables registers persist their text search in the allowlisted workspace URL',()=>{
  assert.match(page,/finance_year:"",finance_search:"",finance_alert:/);
  assert.match(page,/const localizedRegister=collectionMode\|\|isCash/);
  assert.match(page,/const storesRegisterFilters=localizedRegister\|\|isValuation/);
  assert.match(page,/const search=storesRegisterFilters\?workspace\.finance_search:localSearch/);
  assert.match(page,/const setSearch=\(value:string\)=>storesRegisterFilters\?setWorkspace\(\{finance_search:value\}\):setLocalSearch\(value\)/);
  assert.match(page,/<P6FilterBar search=\{search\} onSearch=\{setSearch\}/);
  assert.match(page,/function resetFilters\(\) \{ setLocalSearch\(""\); setLocalStatusFilter\(""\); setWorkspace\(\{finance_search:"",finance_status:"",finance_project:"",finance_invoice:"",finance_period:"",finance_year:"",/);
});

test('an F5 restores search together with the exact tenant-scoped receivable context',()=>{
  const project='11111111-1111-4111-8111-111111111111';
  const period='22222222-2222-4222-8222-222222222222';
  const initial=new URLSearchParams({
    finance_view:'pilotage',finance_layout:'table',finance_project:project,finance_year:'2026',finance_record:period,
  });
  const serialized=mergeWorkspaceQuery(initial,defaults,{finance_search:'INV-2026 client atlas'});
  const restored=readWorkspaceQuery(new URLSearchParams(serialized),defaults);

  assert.equal(restored.finance_search,'INV-2026 client atlas');
  assert.equal(restored.finance_project,project);
  assert.equal(restored.finance_year,'2026');
  assert.equal(restored.finance_record,period);

  const cleared=mergeWorkspaceQuery(new URLSearchParams(serialized),defaults,{finance_search:''});
  const afterClear=readWorkspaceQuery(new URLSearchParams(cleared),defaults);
  assert.equal(afterClear.finance_search,'');
  assert.equal(afterClear.finance_project,project);
  assert.equal(afterClear.finance_record,period);
});
