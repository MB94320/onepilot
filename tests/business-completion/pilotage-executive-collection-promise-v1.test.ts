import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getPilotageDecisionCopy} from '../../src/components/pilotage/pilotageDecisionCopy.ts';
import {executiveDashboard,executiveFinancialDecisions,executivePromiseSourceHref,type ExecutivePeriod,type ExecutiveProject} from '../../src/lib/pilotage/executiveDashboard.ts';
import {pilotageDecisionCoverage,pilotageDecisionState} from '../../src/lib/pilotage/decisionCoverage.ts';

const projectId='11111111-1111-4111-8111-111111111111';
const dueId='22222222-2222-4222-8222-222222222222';
const futureId='33333333-3333-4333-8333-333333333333';
const project:ExecutiveProject={id:projectId,code:'ATLAS',name:'Atlas',status:'active',currency:'EUR',project_manager_name:null};
const base:ExecutivePeriod={id:dueId,project_id:projectId,period_start:'2026-10-01',production_amount:100,actual_cost:60,
 baseline_budget:100,forecast_to_complete:30,invoice_reference:'INV-1',invoiced_amount:100,collected_amount:40,
 outstanding_amount:60,invoice_due_date:'2026-10-31',collection_status:'promise_received',forecast_collection_date:'2026-11-15'};
const scope={projectId,year:'2026',valid:true};

test('a due measured collection promise reaches the Pilotage decision and exact Finance row',()=>{
 const future={...base,id:futureId,period_start:'2026-11-01',forecast_collection_date:'2026-12-15'};
 const summary=executiveDashboard({state:'complete',rows:[project]},{state:'complete',rows:[base,future]},scope,'2026-11-15');
 const row=summary.projectFinance[0];
 assert.deepEqual([row.promiseState,row.promiseCount,row.promiseUnavailableCount,row.promiseReasons,row.promiseSource],[
  'complete',1,0,{missing_date:0,invalid_date:0,date_due:1},{periodId:dueId,periodStart:'2026-10-01'},
 ]);
 assert.deepEqual(executiveFinancialDecisions(summary.projectFinance).promise.map(item=>item.id),[projectId]);
 assert.equal(executivePromiseSourceHref('asteria',projectId,row.promiseSource),
  '/asteria/finance/recouvrement?finance_view=pilotage&finance_layout=table&finance_project='+projectId+
  '&finance_period='+dueId+'&finance_year=2026&finance_record='+dueId+'&finance_alert=promise');
});

test('missing and invalid promise dates stay actionable while unknown balances make coverage partial',()=>{
 const missing={...base,forecast_collection_date:null};
 const invalid={...base,id:futureId,period_start:'2026-11-01',forecast_collection_date:'2026-02-30'};
 const unknown={...base,id:'44444444-4444-4444-8444-444444444444',period_start:'2026-09-01',outstanding_amount:null,invoiced_amount:null};
 const summary=executiveDashboard({state:'complete',rows:[project]},{state:'complete',rows:[missing,invalid,unknown]},scope,'2026-11-15');
 const row=summary.projectFinance[0];
 assert.deepEqual([row.promiseState,row.promiseCount,row.promiseUnavailableCount,row.promiseReasons],[
  'partial',2,1,{missing_date:1,invalid_date:1,date_due:0},
 ]);
 assert.equal(row.promiseSource,null,'multiple proven actions must not select an arbitrary row');
 assert.equal(pilotageDecisionState(1,'complete',false,pilotageDecisionCoverage(summary.projectFinance)),'partial');
 assert.deepEqual(executiveFinancialDecisions(summary.projectFinance).promise.map(item=>item.id),[projectId],
  'proven actions remain visible under explicitly partial coverage');
});

test('future, paid, invalid-clock and denied sources cannot manufacture a promise decision',()=>{
 for(const [periods,today] of [
  [[{...base,forecast_collection_date:'2026-12-15'}],'2026-11-15'],
  [[{...base,outstanding_amount:0,collected_amount:100}],'2026-11-15'],
  [[base],'invalid'],
 ] as const){
  const summary=executiveDashboard({state:'complete',rows:[project]},{state:'complete',rows:[...periods] as ExecutivePeriod[]},scope,today);
  assert.deepEqual(executiveFinancialDecisions(summary.projectFinance).promise,[]);
 }
 const denied=executiveDashboard({state:'complete',rows:[project]},{state:'denied'},scope,'2026-11-15');
 assert.deepEqual([denied.projectFinance[0].promiseState,denied.projectFinance[0].promiseCount],['denied',null]);
 assert.deepEqual(executiveFinancialDecisions(denied.projectFinance).promise,[]);
});

test('the active tenant-scoped projection and bilingual decision UI expose promise provenance',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/pilotage/page.tsx','utf8');
 const projection=route.match(/db\.from\('project_financial_periods'\)[\s\S]*?\.select\('([^']+)'/)?.[1]??'';
 assert.equal(projection.split(',').includes('forecast_collection_date'),true);
 assert.match(route,/!canReadFinance \|\| !canReadProjects \? Promise\.resolve\(\{state: 'denied'\}\)/);
 const ui=readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
 assert.match(ui,/rows:decisions\.promise/);
 assert.match(ui,/executivePromiseSourceHref\(orgId,id,row\.promiseSource\)/);
 assert.match(ui,/executiveCollectionsHref\(orgId,projectScope\(id\),'promise'\)/);
 assert.equal(getPilotageDecisionCopy('FR').promise,'Promesses d’encaissement à vérifier');
 assert.equal(getPilotageDecisionCopy('EN').promise,'Collection promises to review');
 assert.match(getPilotageDecisionCopy('FR').promiseMeasure(2,1,1,0,true),/couverture partielle/);
 assert.match(getPilotageDecisionCopy('EN').promiseMeasure(2,1,1,0,true),/partial coverage/);
});
