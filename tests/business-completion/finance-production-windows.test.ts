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
