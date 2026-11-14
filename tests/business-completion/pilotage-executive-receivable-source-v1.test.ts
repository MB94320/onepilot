import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {
  executiveCollectionsHref,
  executiveDashboard,
  executiveReceivableSourceHref,
  type ExecutivePeriod,
  type ExecutiveProject,
} from '../../src/lib/pilotage/executiveDashboard.ts';

const projectId='11111111-1111-4111-8111-111111111111';
const overdueId='22222222-2222-4222-8222-222222222222';
const secondId='33333333-3333-4333-8333-333333333333';
const projects:{state:'complete';rows:ExecutiveProject[]}={state:'complete',rows:[{
  id:projectId,code:'AST-01',name:'Atlas',status:'active',currency:'EUR',project_manager_name:null,
}]};
const scope={projectId,year:'2026',valid:true};
const overdue:ExecutivePeriod={
  id:overdueId,project_id:projectId,period_start:'2026-10-01',outstanding_amount:250,
  invoice_due_date:'2026-10-31',invoice_reference:'AST-INV-01',collection_status:'reminded',
};

test('a single fully measured executive receivable opens its exact Finance record',()=>{
  const summary=executiveDashboard(projects,{state:'complete',rows:[overdue]},scope,'2026-11-14');
  const row=summary.projectFinance[0];
  assert.deepEqual(row.overdueSource,{periodId:overdueId,periodStart:'2026-10-01'});
  assert.equal(row.undatedSource,null);
  const href=executiveReceivableSourceHref('asteria',projectId,row.overdueSource);
  const url=new URL(href!,'http://localhost');
  assert.equal(url.pathname,'/asteria/finance/recouvrement');
  assert.deepEqual(Object.fromEntries(url.searchParams),{
    finance_view:'pilotage',finance_layout:'table',finance_project:projectId,
    finance_period:overdueId,finance_year:'2026',finance_record:overdueId,
  });
});

test('multiple, partial or invalid receivable sources never claim an exact record',()=>{
  const multiple=executiveDashboard(projects,{state:'complete',rows:[overdue,{
    ...overdue,id:secondId,period_start:'2026-11-01',invoice_reference:'AST-INV-02',
  }]},scope,'2026-11-14').projectFinance[0];
  assert.equal(multiple.overdueCount,2);
  assert.equal(multiple.overdueSource,null);
  assert.equal(executiveCollectionsHref('asteria',scope,'overdue'),
    '/asteria/finance/recouvrement?finance_project='+projectId+'&finance_year=2026&finance_alert=overdue');

  const partial=executiveDashboard(projects,{state:'complete',rows:[overdue,{
    ...overdue,id:secondId,period_start:'2026-11-01',outstanding_amount:null,
  }]},scope,'2026-11-14').projectFinance[0];
  assert.equal(partial.receivableState,'partial');
  assert.equal(partial.overdueSource,null);
  assert.equal(executiveReceivableSourceHref('asteria',projectId,{periodId:'invalid',periodStart:'2026-10-01'}),null);
});

test('the decision alert selects exact provenance only inside the existing Finance READ branch',()=>{
  const ui=readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
  assert.match(ui,/canReadFinance && financialGroups\.map/);
  assert.match(ui,/executiveReceivableSourceHref\(orgId,id,row\.overdueSource\)[\s\S]*?executiveCollectionsHref\(orgId, projectScope\(id\), 'overdue'\)/);
  assert.match(ui,/executiveReceivableSourceHref\(orgId,id,row\.undatedSource\)[\s\S]*?executiveCollectionsHref\(orgId, projectScope\(id\), 'undated'\)/);
  assert.match(ui,/group\.href\(row\.id,row\)/);
});
