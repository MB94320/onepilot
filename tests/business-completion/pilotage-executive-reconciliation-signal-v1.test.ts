import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getPilotageDecisionCopy} from '../../src/components/pilotage/pilotageDecisionCopy.ts';
import {
  executiveCollectionsHref,
  executiveDashboard,
  executiveFinancialDecisions,
  executiveReceivableSourceHref,
  type ExecutivePeriod,
  type ExecutiveProject,
} from '../../src/lib/pilotage/executiveDashboard.ts';
import {pilotageDecisionCoverage,pilotageDecisionState} from '../../src/lib/pilotage/decisionCoverage.ts';

const projectId='11111111-1111-4111-8111-111111111111';
const periodId='22222222-2222-4222-8222-222222222222';
const project:ExecutiveProject={id:projectId,code:'ATLAS',name:'Atlas',status:'active',currency:'EUR',project_manager_name:null};
const period:ExecutivePeriod={
 id:periodId,project_id:projectId,period_start:'2026-09-01',production_amount:100,actual_cost:60,
 invoiced_amount:100,collected_amount:40,outstanding_amount:50,invoice_due_date:'2026-09-30',invoice_reference:'INV-1',
};
const scope={projectId,year:'2026',valid:true};

test('Pilotage exposes a confirmed Finance reconciliation variance with its exact project-period source',()=>{
 const result=executiveDashboard({state:'complete',rows:[project]},{state:'complete',rows:[period]},scope,'2026-11-15');
 const row=result.projectFinance[0];
 assert.deepEqual([row.reconciliationState,row.reconciliationIssueCount,row.reconciliationSource],[
  'complete',1,{periodId,periodStart:'2026-09-01'},
 ]);
 assert.deepEqual(executiveFinancialDecisions(result.projectFinance).reconcile.map(item=>item.id),[projectId]);
 const exact=executiveReceivableSourceHref('asteria',projectId,row.reconciliationSource);
 assert.equal(exact,'/asteria/finance/recouvrement?finance_view=pilotage&finance_layout=table&finance_project='+projectId
  +'&finance_period='+periodId+'&finance_year=2026&finance_record='+periodId);
 assert.equal(executiveCollectionsHref('asteria',scope,'reconcile'),
  '/asteria/finance/recouvrement?finance_project='+projectId+'&finance_year=2026&finance_alert=reconcile');
});

test('zero, missing and invalid measures remain distinct and never manufacture a verified reconciliation',()=>{
 const aligned=executiveDashboard({state:'complete',rows:[project]},
  {state:'complete',rows:[{...period,outstanding_amount:60}]},scope).projectFinance[0];
 assert.deepEqual([aligned.reconciliationState,aligned.reconciliationIssueCount,aligned.reconciliationSource],['complete',0,null]);

 const missing=executiveDashboard({state:'complete',rows:[project]},
  {state:'complete',rows:[{...period,outstanding_amount:null}]},scope).projectFinance[0];
 assert.deepEqual([missing.reconciliationState,missing.reconciliationIssueCount,missing.reconciliationSource],['partial',0,null]);
 assert.equal(pilotageDecisionState(1,'complete',false,pilotageDecisionCoverage([missing])),'partial');

 const invalid=executiveDashboard({state:'complete',rows:[project]},
  {state:'complete',rows:[{...period,outstanding_amount:-1}]},scope).projectFinance[0];
 assert.deepEqual([invalid.reconciliationState,invalid.reconciliationIssueCount,invalid.reconciliationSource],[
  'partial',1,{periodId,periodStart:'2026-09-01'},
 ]);
 assert.deepEqual(executiveFinancialDecisions([invalid]).reconcile.map(item=>item.id),[projectId]);
});

test('the bilingual alert stays behind Finance READ and uses the canonical Recouvrement filter',()=>{
 const ui=readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
 const route=readFileSync('src/app/[orgId]/(protected)/pilotage/page.tsx','utf8');
 const projection=route.match(/db\.from\('project_financial_periods'\)[\s\S]*?\.select\('([^']+)'/)?.[1]??'';
 for(const field of ['id','project_id','period_start','invoiced_amount','collected_amount','outstanding_amount']){
  assert.equal(projection.split(',').includes(field),true,`missing ${field}`);
 }
 assert.match(route,/!canReadFinance \|\| !canReadProjects \? Promise\.resolve\(\{state: 'denied'\}\)/);
 assert.match(ui,/canReadFinance && financialGroups\.map/);
 assert.match(ui,/rows:decisions\.reconcile/);
 assert.match(ui,/executiveReceivableSourceHref\(orgId,id,row\.reconciliationSource\)[\s\S]*?executiveCollectionsHref\(orgId, projectScope\(id\), 'reconcile'\)/);
 assert.match(ui,/row\.reconciliationState==='partial'/);
 assert.equal(getPilotageDecisionCopy('FR').reconcile,'Écarts de rapprochement');
 assert.equal(getPilotageDecisionCopy('EN').reconcile,'Reconciliation variances');
 assert.match(getPilotageDecisionCopy('FR').reconcileMeasure(1,true),/couverture partielle/);
 assert.match(getPilotageDecisionCopy('EN').reconcileMeasure(1,true),/partial coverage/);
});
