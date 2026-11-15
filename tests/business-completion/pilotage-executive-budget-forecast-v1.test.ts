import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getPilotageDecisionCopy} from '../../src/components/pilotage/pilotageDecisionCopy.ts';
import {executiveBudgetForecast} from '../../src/lib/pilotage/executiveBudgetForecast.ts';
import {executiveBudgetSourceHref, executiveDashboard, executiveFinancialDecisions, type ExecutivePeriod, type ExecutiveProject} from '../../src/lib/pilotage/executiveDashboard.ts';
import {pilotageDecisionCoverage,pilotageDecisionState} from '../../src/lib/pilotage/decisionCoverage.ts';

const projectId='11111111-1111-4111-8111-111111111111';
const oldId='22222222-2222-4222-8222-222222222222';
const latestId='33333333-3333-4333-8333-333333333333';
const project:ExecutiveProject={id:projectId,code:'ATLAS',name:'Atlas',status:'active',currency:'EUR',project_manager_name:null};
const scope={projectId,year:'2026',valid:true};
const rows:ExecutivePeriod[]=[
 {id:oldId,project_id:projectId,period_start:'2026-09-01',baseline_budget:100,actual_cost:60,forecast_to_complete:35,
  production_amount:80,invoiced_amount:50,collected_amount:40,outstanding_amount:10},
 {id:latestId,project_id:projectId,period_start:'2026-10-01',baseline_budget:100,actual_cost:70,forecast_to_complete:40,
  production_amount:90,invoiced_amount:60,collected_amount:50,outstanding_amount:10},
];

test('latest dated Finance snapshot produces the project budget, EAC and exact Valuation source',()=>{
 const forecast=executiveBudgetForecast(rows);
 assert.deepEqual(forecast,{state:'complete',budget:100,actualCost:70,etc:40,eac:110,variance:-10,
  source:{periodId:latestId,periodStart:'2026-10-01'}});
 const dashboard=executiveDashboard({state:'complete',rows:[project]},{state:'complete',rows},scope,'2026-11-15');
 const finance=dashboard.projectFinance[0];
 assert.deepEqual([finance.budgetState,finance.baselineBudget,finance.etc,finance.eac,finance.budgetVariance],
  ['complete',100,40,110,-10]);
 assert.deepEqual(executiveFinancialDecisions(dashboard.projectFinance).budget.map(row=>row.id),[projectId]);
 assert.equal(executiveBudgetSourceHref('asteria',projectId,finance.budgetSource),
  '/asteria/finance/marges?finance_view=pilotage&finance_layout=table&finance_project='+projectId+
  '&finance_period='+latestId+'&finance_year=2026&finance_record='+latestId);
});

test('zero is measured while missing, negative, ambiguous and undated snapshots fail closed',()=>{
 assert.deepEqual(executiveBudgetForecast([{...rows[1],baseline_budget:0,actual_cost:0,forecast_to_complete:0}]),{
  state:'complete',budget:0,actualCost:0,etc:0,eac:0,variance:0,source:{periodId:latestId,periodStart:'2026-10-01'},
 });
 for(const source of [
  [{...rows[1],forecast_to_complete:null}],
  [{...rows[1],baseline_budget:-1}],
  [{...rows[1],period_start:'invalid'}],
  [rows[1],{...rows[1],id:oldId,actual_cost:71}],
 ]) assert.equal(executiveBudgetForecast(source).state,'partial');
});

test('permission, currency and source gaps never become a verified budget decision',()=>{
 const denied=executiveDashboard({state:'complete',rows:[project]},{state:'denied'},scope);
 assert.deepEqual([denied.projectFinance[0].budgetState,denied.projectFinance[0].eac],['denied',null]);
 assert.deepEqual(executiveFinancialDecisions(denied.projectFinance).budget,[]);
 assert.equal(pilotageDecisionState(1,'denied',false,pilotageDecisionCoverage(denied.projectFinance)),'unavailable');

 const missing=executiveDashboard({state:'complete',rows:[project]},{state:'complete',rows:[{...rows[1],forecast_to_complete:null}]},scope);
 assert.deepEqual([missing.projectFinance[0].budgetState,missing.projectFinance[0].eac],['partial',null]);
 assert.equal(pilotageDecisionState(1,'complete',false,pilotageDecisionCoverage(missing.projectFinance)),'partial');

 const currency=executiveDashboard({state:'complete',rows:[{...project,currency:null}]},{state:'complete',rows},scope);
 assert.deepEqual([currency.projectFinance[0].budgetState,currency.projectFinance[0].baselineBudget],['partial',null]);
});

test('active Pilotage route and bilingual decision UI expose the governed budget projection',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/pilotage/page.tsx','utf8');
 const projection=route.match(/db\.from\('project_financial_periods'\)[\s\S]*?\.select\('([^']+)'/)?.[1]??'';
 for(const field of ['id','project_id','period_start','baseline_budget','actual_cost','forecast_to_complete']){
  assert.equal(projection.split(',').includes(field),true,`missing ${field}`);
 }
 assert.match(route,/!canReadFinance \|\| !canReadProjects \? Promise\.resolve\(\{state: 'denied'\}\)/);
 const ui=readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
 assert.match(ui,/rows:decisions\.budget/);
 assert.match(ui,/executiveBudgetSourceHref\(orgId,id,row\.budgetSource\)/);
 assert.match(ui,/row\.budgetState/);
 assert.equal(getPilotageDecisionCopy('FR').budget,'Projections au-delà du budget');
 assert.equal(getPilotageDecisionCopy('EN').budget,'Forecasts above budget');
 assert.match(getPilotageDecisionCopy('FR').budgetMeasure('110,00 €','100,00 €','10,00 €'),/Dépassement/);
 assert.match(getPilotageDecisionCopy('EN').budgetMeasure('€110.00','€100.00','€10.00'),/Overrun/);
});
