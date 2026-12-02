import assert from 'node:assert/strict';
import test from 'node:test';
import { financeProductionReferenceMonth, financeProductionWindows } from '../../src/lib/finance/financeProductionWindows.ts';
import { readFinanceWorkspace } from '../../src/lib/finance/financeWorkspaceNavigation.ts';

const projects = [{id:'project-1',startDate:'2025-12-08'}];
const jan = {projectId:'project-1',currency:'EUR',period:{period_start:'2026-01-01',production_amount:350,actual_cost:110}};
const feb = {projectId:'project-1',currency:'EUR',period:{period_start:'2026-02-01',production_amount:50.01,actual_cost:20.22}};
const dec = {projectId:'project-1',currency:'EUR',period:{period_start:'2025-12-01',production_amount:10,actual_cost:5}};
const future = {projectId:'project-1',currency:'EUR',period:{period_start:'2026-03-01',production_amount:1000,actual_cost:130}};

test('period reference only accepts elapsed monthly buckets', () => {
  assert.equal(financeProductionReferenceMonth('2026-03-08'), '2026-02');
  assert.equal(financeProductionReferenceMonth('2026-03-08', '2026-03'), null);
  assert.equal(financeProductionReferenceMonth('2026-03-31', '2026-03'), '2026-03');
  assert.equal(financeProductionReferenceMonth('2026-01-01'), '2025-12');
  assert.equal(financeProductionReferenceMonth('2026-02-31'), null);
});

test('MTD YTD and PTD include each period once and keep their boundary', () => {
  const rows = financeProductionWindows([jan,feb,dec,future], projects, '2026-02', 'project-1');
  assert.deepEqual(rows.map(({kind,production,costs,coverage}) => [kind,production,costs,coverage]), [
    ['MTD',50.01,20.22,'complete'], ['YTD',400.01,130.22,'complete'], ['PTD',410.01,135.22,'complete'],
  ]);
  assert.equal(financeProductionWindows([jan,feb], projects, '2026-02',null)[2].coverage, 'select_project');
});

test('missing and duplicated periods, missing costs and mixed currencies stay explicit', () => {
  const missing = financeProductionWindows([feb], projects, '2026-02','project-1');
  assert.equal(missing[0].production, 50.01);
  assert.equal(missing[1].production, null);
  assert.equal(missing[1].expectedPeriods, 2);
  const duplicated = financeProductionWindows([jan,feb,feb], projects, '2026-02','project-1');
  assert.equal(duplicated[0].costs, null);
  const missingCosts = financeProductionWindows([{...feb,period:{...feb.period,actual_cost:null}}], projects, '2026-02','project-1');
  assert.equal(missingCosts[0].production, 50.01);
  assert.equal(missingCosts[0].costs, null);
  const mixed = financeProductionWindows([jan,{...feb,currency:'USD'}], projects, '2026-02','project-1');
  assert.equal(mixed[1].production, null);
});

test('production, cut-off and overview resolve to separate user views', () => {
  assert.deepEqual(readFinanceWorkspace('overview',{finance_section:'',finance_view:''}),{section:'operations',presentation:'summary'});
  assert.deepEqual(readFinanceWorkspace('overview',{finance_section:'operations',finance_view:'analyses'}),{section:'operations',presentation:'analyses'});
  assert.deepEqual(readFinanceWorkspace('margins',{finance_section:'production',finance_view:'summary'}),{section:'production',presentation:'summary'});
  assert.deepEqual(readFinanceWorkspace('overview',{finance_section:'cutoff',finance_view:'pilotage'}),{section:'cutoff',presentation:'pilotage'});
  assert.deepEqual(readFinanceWorkspace('billing',{finance_section:'cutoff',finance_view:'pilotage'}),{section:'operations',presentation:'pilotage'});
});

test('period margins use consolidated amounts and do not add itemized charges to the recorded total', () => {
  const adjustedFeb = {...feb, period:{...feb.period, purchase_amount:15, expense_amount:5}};
  const [,ytd] = financeProductionWindows([jan,adjustedFeb], [...projects, ...projects], '2026-02','project-1');
  assert.equal(ytd.periodCount, 2);
  assert.equal(ytd.costs, 130.22);
  assert.ok(Math.abs(ytd.margin! - 269.79) < 1e-8);
  assert.ok(Math.abs(ytd.marginRate! - 269.79/400.01*100) < 1e-8);

  const [missing] = financeProductionWindows([{...feb,period:{...feb.period,actual_cost:null}}], projects, '2026-02','project-1');
  assert.equal(missing.margin, null);
  assert.equal(missing.marginRate, null);

  const [zero] = financeProductionWindows([{...feb,period:{...feb.period,production_amount:0}}], projects, '2026-02','project-1');
  assert.equal(zero.margin, -20.22);
  assert.equal(zero.marginRate, null);
});

test('a prior-year comparison requires the same projects, currency and complete period coverage', () => {
  const longRunning = [{...projects[0],startDate:'2024-01-01'}];
  const previousJan = {...jan,period:{...jan.period,period_start:'2025-01-01'}};
  const previousFeb = {...jan,period:{...jan.period,period_start:'2025-02-01'}};
  const [mtd,ytd,ptd] = financeProductionWindows([jan,feb,previousJan,previousFeb],longRunning,'2026-02','project-1');
  assert.equal(mtd.previousYear?.reference, '2025-02');
  assert.equal(mtd.previousYear?.margin, 240);
  assert.equal(ytd.previousYear?.production, 700);
  assert.equal(ytd.previousYear?.costs, 220);
  assert.equal(ptd.previousYear, null);

  assert.equal(financeProductionWindows([jan,feb,previousFeb],longRunning,'2026-02','project-1')[1].previousYear,null);
  assert.equal(financeProductionWindows([jan,feb,{...previousFeb,currency:'USD'}],longRunning,'2026-02','project-1')[0].previousYear,null);
  assert.equal(financeProductionWindows([jan,feb,previousFeb],[{...projects[0],startDate:'2025-02-01'}],'2026-02','project-1')[1].previousYear,null);
});

test('Finance workspace keeps dedicated workflows in their submodules and resolves older alert links', () => {
  assert.deepEqual(readFinanceWorkspace('margins',{finance_section:'time-costs',finance_view:'analyses'}),
    {section:'time-costs',presentation:'summary'});
  assert.deepEqual(readFinanceWorkspace('overview',{finance_section:'time-costs',finance_view:'analyses'}),
    {section:'operations',presentation:'analyses'});
  assert.deepEqual(readFinanceWorkspace('billing',{finance_section:'delivery',finance_view:'pilotage'}),
    {section:'delivery',presentation:'summary'});
  assert.deepEqual(readFinanceWorkspace('margins',{finance_section:'delivery',finance_view:'pilotage'}),
    {section:'operations',presentation:'pilotage'});

  assert.deepEqual(readFinanceWorkspace('cash',{finance_section:'controls',finance_view:'analyses'}),
    {section:'controls',presentation:'alerts'});
  assert.deepEqual(readFinanceWorkspace('billing',{finance_section:'operations',finance_view:'alerts'}),
    {section:'controls',presentation:'alerts'});
  assert.deepEqual(readFinanceWorkspace('expenses',{finance_section:'',finance_view:'alerts'}),
    {section:'controls',presentation:'alerts'});
  assert.deepEqual(readFinanceWorkspace('overview',{finance_section:'operations',finance_view:'alerts'}),
    {section:'operations',presentation:'alerts'});
  assert.deepEqual(readFinanceWorkspace('margins',{finance_section:'cutoff',finance_view:'alerts'}),
    {section:'cutoff',presentation:'alerts'});
});

test('reported purchases and expenses remain independent breakdowns and budgets use the reporting snapshot', () => {
  const opening = {...dec, period: {...dec.period, purchase_amount: 2, expense_amount: 0, baseline_budget: 100}};
  const first = {...jan, period: {...jan.period, purchase_amount: '0.10', expense_amount: 12, baseline_budget: 120}};
  const last = {...feb, period: {...feb.period, purchase_amount: 0.20, expense_amount: 8, baseline_budget: 150}};
  const [mtd,ytd,ptd] = financeProductionWindows([opening,first,last], projects, '2026-02','project-1');
  assert.equal(mtd.purchases, 0.20);
  assert.equal(ytd.purchases, 0.30);
  assert.equal(ptd.purchases, 2.30);
  assert.equal(ptd.expenses, 20);
  assert.equal(ptd.costs, 135.22);
  assert.equal(ptd.referenceBudget, 150);
  assert.ok(Math.abs(ptd.budgetConsumptionRate! - 135.22 / 150 * 100) < 1e-8);
  assert.equal(ytd.budgetConsumptionRate, null);

  const missingExpense = {...last, period: {...last.period, expense_amount: null, baseline_budget: 0}};
  const [, , unavailable] = financeProductionWindows([opening,first,missingExpense], projects, '2026-02','project-1');
  assert.equal(unavailable.purchases, 2.30);
  assert.equal(unavailable.expenses, null);
  assert.equal(unavailable.referenceBudget, null);
  assert.equal(unavailable.budgetConsumptionRate, null);
  assert.equal(unavailable.costs, 135.22);
});

test('budget usage stays unavailable if elapsed project periods are missing', () => {
  const last = {...feb, period: {...feb.period, purchase_amount: 4, expense_amount: 3, baseline_budget: 150}};
  const [, , ptd] = financeProductionWindows([last], projects, '2026-02','project-1');
  assert.equal(ptd.referenceBudget, 150);
  assert.equal(ptd.budgetConsumptionRate, null);
  assert.equal(ptd.expenses, null);
});

test('source coverage distinguishes absent, duplicate and unmeasured project periods', () => {
  const opening = {...dec, period: {...dec.period, purchase_amount: 0}};
  const noUsableCost = {...feb, currency: null, period: {...feb.period, actual_cost: null, expense_amount: 0}};
  const [, , ptd] = financeProductionWindows([opening, jan, jan, noUsableCost], projects, '2026-03', 'project-1');
  assert.equal(ptd.coverage, 'missing');
  assert.equal(ptd.expectedPeriods, 4);
  assert.deepEqual(ptd.sourceCoverage, {
    absentPeriods: 1, duplicatePeriods: 1, missingCurrency: 1, mixedCurrencies: false,
    amounts: {production: 2, costs: 1, purchases: 1, expenses: 1},
  });
  assert.equal(ptd.production, null);
  assert.equal(ptd.purchases, null);
});

test('coverage reports mixed currencies without aggregating project measures', () => {
  const [, ytd] = financeProductionWindows([jan, {...feb, currency: 'USD'}], projects, '2026-02', 'project-1');
  assert.equal(ytd.sourceCoverage?.mixedCurrencies, true);
  assert.equal(ytd.sourceCoverage?.missingCurrency, 0);
  assert.equal(ytd.sourceCoverage?.amounts.costs, 2);
  assert.equal(ytd.margin, null);
});

test('a selected project with no periods remains distinct from no project selection', () => {
  const empty = financeProductionWindows([], [], '2026-02', 'project-1');
  assert.equal(empty[2].coverage, 'missing');
  const expected = financeProductionWindows([], projects, '2026-02', 'project-1');
  assert.equal(expected[2].sourceCoverage?.absentPeriods, 3);
  assert.equal(financeProductionWindows([], [], '2026-02', null)[2].coverage, 'select_project');
});
