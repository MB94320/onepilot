import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {financeProjectScopeTransition} from '../../src/lib/finance/billingCollectionsNavigation.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const currentProject='11111111-1111-4111-8111-111111111111';
const nextProject='22222222-2222-4222-8222-222222222222';
const period='33333333-3333-4333-8333-333333333333';
const report='44444444-4444-4444-8444-444444444444';
const defaults={
 finance_view:'pilotage',finance_layout:'table',finance_project:'',finance_invoice:'',finance_period:'',finance_year:'',
 finance_search:'',finance_alert:'',finance_status:'',finance_record:'',finance_cash_check:'',finance_origin:'',
 finance_report_origin:'',finance_report_project:'',finance_report_filters:'',finance_billing_period:'',finance_billing_filters:'',
};

test('changing project clears stale exact invoice and return contexts while preserving independent register filters',()=>{
 const current=new URLSearchParams({
  finance_view:'pilotage',finance_layout:'cards',finance_project:currentProject,finance_invoice:'INV-42',
  finance_period:period,finance_year:'2026',finance_search:'Atlas',finance_alert:'overdue',finance_status:'reminded',
  finance_record:period,finance_cash_check:'reconcile',finance_origin:'cash-reconciliation',
  finance_report_origin:report,finance_report_project:currentProject,finance_report_filters:'pilotage_status=open',
  finance_billing_period:period,finance_billing_filters:'finance_search=Atlas',locale:'EN',
 });
 const changed=new URLSearchParams(mergeWorkspaceQuery(current,defaults,financeProjectScopeTransition(nextProject)));
 const restored=readWorkspaceQuery(changed,defaults);

 assert.equal(restored.finance_project,nextProject);
 for(const key of ['finance_invoice','finance_period','finance_record','finance_origin','finance_report_origin','finance_report_project',
  'finance_report_filters','finance_billing_period','finance_billing_filters'] as const)assert.equal(changed.has(key),false,key);
 assert.deepEqual({
  year:restored.finance_year,search:restored.finance_search,alert:restored.finance_alert,status:restored.finance_status,
  view:restored.finance_view,layout:restored.finance_layout,cashCheck:restored.finance_cash_check,locale:changed.get('locale'),
 },{year:'2026',search:'Atlas',alert:'overdue',status:'reminded',view:'pilotage',layout:'cards',cashCheck:'reconcile',locale:'EN'});
});

test('the active project selector uses the governed transition and clears all exact origins',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(page,/const setProjectFilter = \(finance_project:string\) => setWorkspace\(financeProjectScopeTransition\(finance_project\)\)/);
 assert.match(page,/finance_origin:"",finance_report_origin:"",finance_report_project:"",finance_report_filters:""/);
 assert.match(page,/finance_period:"",finance_invoice:"",finance_record:"",finance_origin:"",finance_report_origin:"",finance_report_project:"",finance_report_filters:""/);
 assert.deepEqual(financeProjectScopeTransition('not-a-project').finance_project,'');
});
