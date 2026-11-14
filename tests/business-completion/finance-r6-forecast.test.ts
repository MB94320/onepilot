import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {financeLatestPortfolioForecast,financePeriodForecast,summarizeFinancePeriods} from '../../src/lib/business/financePeriods.ts';

test('Atlas keeps its canonical cost and derives ETC and EAC without double counting the breakdown',()=>{
 const atlas={project_id:'atlas',period_start:'2026-09-01',production_amount:124000,actual_cost:98000,purchase_amount:61000,expense_amount:37000,forecast_to_complete:515000};
 assert.deepEqual(financePeriodForecast(atlas),{etc:515000,eac:613000});
 assert.equal(summarizeFinancePeriods([atlas]).totals.costs,98000);
 assert.deepEqual(financePeriodForecast({...atlas,forecast_to_complete:0}),{etc:0,eac:98000});
 assert.deepEqual(financePeriodForecast({...atlas,forecast_to_complete:null}),{etc:null,eac:null});
});

test('portfolio forecast uses only the latest dated snapshot of each project',()=>{
 const periods=[
  {project_id:'p1',period_start:'2026-09-01',actual_cost:50,forecast_to_complete:200},
  {project_id:'p1',period_start:'2026-10-01',actual_cost:80,forecast_to_complete:150},
  {project_id:'p2',period_start:'2026-10-01',actual_cost:20,forecast_to_complete:30},
 ];
 assert.deepEqual(financeLatestPortfolioForecast(periods),{etc:180,eac:280,projectCount:2,incompleteProjectCount:0,excludedPeriodCount:0});
 const unscoped=financeLatestPortfolioForecast([...periods,{project_id:'p3',period_start:'invalid',actual_cost:10,forecast_to_complete:10}]);
 assert.deepEqual(unscoped,{etc:null,eac:null,projectCount:2,incompleteProjectCount:0,excludedPeriodCount:1});
 const incomplete=financeLatestPortfolioForecast([{project_id:'p1',period_start:'2026-10-01',actual_cost:80,forecast_to_complete:null}]);
 assert.deepEqual(incomplete,{etc:null,eac:null,projectCount:1,incompleteProjectCount:1,excludedPeriodCount:0});
});

test('Finance exposes and validates the explicit ETC while EAC remains derived',()=>{
 const source=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(source,/financePeriodForecast\(row\)/);
 assert.match(source,/label: isValuation\?valuationCopy\.columns\.etc:"ETC · reste à dépenser"/);
 assert.match(source,/label: isValuation\?valuationCopy\.columns\.eac:"EAC · coût à terminaison"/);
 assert.match(source,/forecast_to_complete:forecastToComplete/);
 assert.match(source,/forecastToComplete===null\|\|forecastToComplete<0/);
 assert.match(source,/ETC\) est obligatoire et ne peut pas être négatif, y compris lorsqu’il vaut zéro/);
 assert.doesNotMatch(source,/forecast_cost_amount\s*\+\s*forecast_to_complete/);
});
