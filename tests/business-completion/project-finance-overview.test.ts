import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectFinanceOverview,projectManagementForecast,projectScopedEarnedValue} from '../../src/lib/projects/projectFinanceOverview.ts';
import {financialMarginRate} from '../../src/lib/business/financialMargin.ts';
import {p6MeasuredNumber} from '../../src/lib/p6-ui/formatters.ts';
import {financePeriodActualCost, summarizeFinancePeriods} from '../../src/lib/business/financePeriods.ts';
import ts from 'typescript';

test('portfolio uses the same forecast periods as Finance, never Project default zeroes',()=>{
 const periods=[{project_id:'p',forecast_production_amount:12000,forecast_cost_amount:8400},{project_id:'p',forecast_production_amount:60000,forecast_cost_amount:42000},{project_id:'p',forecast_production_amount:48000,forecast_cost_amount:33600},{project_id:'other',forecast_production_amount:999999,forecast_cost_amount:999999}];
 assert.deepEqual(projectFinanceOverview('p',periods),{forecast_revenue:120000,forecast_cost:84000});
 assert.deepEqual(projectFinanceOverview('unknown',periods),{forecast_revenue:null,forecast_cost:null});
 assert.deepEqual(projectFinanceOverview('p',[{project_id:'p',forecast_production_amount:0,forecast_cost_amount:0}]),{forecast_revenue:0,forecast_cost:0});
 assert.deepEqual(projectFinanceOverview('p',[...periods,{project_id:'p',forecast_production_amount:null,forecast_cost_amount:0}]),{forecast_revenue:null,forecast_cost:84000});
});

test('portfolio no longer presents raw historical defaults as a green remaining budget or alternate risk threshold',()=>{
 const page=readFileSync(new URL('../../src/components/golden/GoldenProjectPage.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(page,/label="Budget restant"|budget - consumed|value=\{marginAtRisk\}|>= 12/);
 assert.match(page,/alerts\.filter\(alert=>alert\.kind==='risk'\)/);
 assert.match(page,/label: "CA prévu"/);
 assert.match(page,/label: "Coûts prévus"/);
 assert.match(page,/projects\.every\(row=>row\.forecast_revenue!=null\)/);
 const charts=readFileSync(new URL('../../src/components/golden/GoldenProjectCharts.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(charts,/row\.inherent_score \?\? row\.probability \* row\.impact/);
 assert.match(charts,/riskScore\(row\.probability,row\.impact\) \?\? copy\.missing/);
 assert.match(page,/<GoldenProjectCharts[^>]+canExport=\{canExport\}/);
 assert.match(charts,/<ProjectChartPanel[^>]+canCopy=\{canExport\} canExport=\{canExport\}/);
 const loader=readFileSync(new URL('../../src/lib/projects/loadGoldenProjects.ts',import.meta.url),'utf8');
 assert.match(loader,/projectFinanceOverview\(row\.id,financials\)/);
});

test('Project 360 keeps a measured zero and a recorded loss distinct from an unknown value', () => {
 const path = 'src/components/projects/ProjectDetailPage.tsx';
 const page = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
 const names = ['recorded', 'recordedRevenue', 'recordedCosts', 'recordedMargin', 'financialSeries'];
 const declarations = new Map<string, string>();
 function visit(node: ts.Node): void {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && names.includes(node.name.text)) {
   declarations.set(node.name.text, node.getText(page));
  }
  ts.forEachChild(node, visit);
 }
 visit(page);
 const statements = names.map(name => {
  const declaration = declarations.get(name);
  assert.ok(declaration, name + ' must be declared in Project 360');
  return 'const ' + declaration + ';';
 });
 const script = ts.transpileModule(
  statements.concat('return { recordedMargin, financialSeries };').join('\n'),
  {compilerOptions: {target: ts.ScriptTarget.ES2022}},
 ).outputText;
 const project = new Function(
  'scopedFinancials', 'summarizeFinancePeriods', 'financePeriodActualCost', 'measuredNumber', 'financialMarginRate', 'formatMonth', script,
 );
 const render = (rows: Record<string, unknown>[]) =>
  project(rows, summarizeFinancePeriods, financePeriodActualCost, p6MeasuredNumber, financialMarginRate, (month: string) => month);
 const measured = render([{period_start: '2026-10-01', production_amount: 0, ac: 120.5, pv: 0, ev: 0, invoiced_amount: 0}]);
 assert.equal(measured.recordedMargin, -120.5);
 assert.deepEqual(measured.financialSeries[0], {
  month: '2026-10-01', pv: 0, ev: 0, ac: 120.5, costs: 120.5, production: 0,
  billed: 0, margin: null, plannedCosts: null, plannedProduction: null,
 });
 const unknown = render([{period_start: '2026-11-01', production_amount: 100}]);
 assert.equal(unknown.recordedMargin, null);
 assert.deepEqual(unknown.financialSeries[0], {
  month: '2026-11-01', pv: null, ev: null, ac: null, costs: null, production: 100,
  billed: null, margin: null, plannedCosts: null, plannedProduction: null,
 });
 const baseline = render([{production_amount: 0, ac: 0, invoiced_amount: 0}]);
 assert.equal(baseline.recordedMargin, null);
 assert.equal(baseline.financialSeries[0].costs, 0);
 assert.equal(baseline.financialSeries[0].margin, null);
 const historical = render([{production_amount: 100, actual_cost: 0, planned_value: 40, earned_value: 25}]);
 assert.equal(historical.recordedMargin, 100);
 assert.equal(historical.financialSeries[0].margin, 100);
 assert.equal(historical.financialSeries[0].pv, 40);
 assert.equal(historical.financialSeries[0].ev, 25);
 const atlas = {period_start: '2026-09-01', production_amount: 124000, ac: 98000, purchase_amount: 61000, expense_amount: 37000};
 assert.equal(render([atlas]).recordedMargin, 26000);
 assert.equal(render([atlas]).financialSeries[0].costs, 98000);
 assert.equal(render([atlas, {period_start: '2026-10-01', production_amount: 100, expense_amount: 10}]).recordedMargin, null);
});


test('Project 360 earned value follows the selected periods and never substitutes a later period', () => {
 const september = {period_start:'2026-09-01',bac:685000,pv:160000,ev:124000,ac:98000,cpi:1.27,spi:0.775,
  estimate_at_completion:613000,cost_variance:26000,schedule_variance:-36000,fae:12000,pca:0};
 const october = {period_start:'2026-10-01',cpi:0.8,spi:0.6,ac:200000,pv:220000,estimate_at_completion:710000};
 assert.deepEqual(projectScopedEarnedValue([september]), {
  periodStart:'2026-09-01',bac:685000,cpi:1.27,spi:0.775,eac:613000,costVariance:26000,scheduleVariance:-36000,fae:12000,pca:0,
 });
 assert.equal(projectScopedEarnedValue([october,september]).eac,710000);
 assert.equal(projectScopedEarnedValue([]).periodStart,null);
 assert.equal(projectScopedEarnedValue([{period_start:'2026-09-01',cpi:2,ac:0}]).cpi,null);
 const page = readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(page,/projectScopedEarnedValue\(scopedFinancials\)/);
 assert.match(page,/tab === "finance" && earnedValue\.periodStart/);
 assert.match(page,/financeMoney\(earnedValue\.eac\)/);
});


test('Atlas management forecast comes from the exact canonical period independently of EVM', () => {
 const september = {period_start:'2026-09-01',actual_cost:98000,forecast_to_complete:515000};
 const october = {period_start:'2026-10-01',actual_cost:200000,forecast_to_complete:500000};
 const evm = projectScopedEarnedValue([{period_start:'2026-09-01',estimate_at_completion:541370.97}]);
 const page = readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(page,/scopedFinanceHref && <ProjectManagementForecastCards/);
 assert.match(page,/\.eq\('organization_id', organizationId\)\.eq\('project_id', projectId\)\s*\.eq\('period_start', periodStart\)\.is\('archived_at', null\)/);
 assert.match(page,/EAC · projection EVM/);
 assert.equal(evm.eac,541370.97);
 assert.deepEqual(projectManagementForecast(evm.periodStart,[october,september]),{etc:515000,eac:613000});
 assert.deepEqual(projectManagementForecast(evm.periodStart,[october]),{etc:null,eac:null});
 assert.deepEqual(projectManagementForecast(evm.periodStart,[september,september]),{etc:null,eac:null});
 assert.deepEqual(projectManagementForecast(evm.periodStart,null),{etc:null,eac:null});
 assert.deepEqual(projectManagementForecast(evm.periodStart,[{...september,forecast_to_complete:0}]),{etc:0,eac:98000});
});
