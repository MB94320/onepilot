import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {executiveDashboard, executiveScopeHref, readExecutiveScope, type ExecutivePeriod, type ExecutiveProject, type ExecutiveRead} from '../../src/lib/pilotage/executiveDashboard.ts';
import {getPilotageExecutiveCopy} from '../../src/components/pilotage/pilotageExecutiveCopy.ts';

const atlas = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const complete = <Row>(rows: Row[]): ExecutiveRead<Row> => ({state: 'complete', rows});
const projects: ExecutiveProject[] = [
  {id: atlas, code: 'ATLAS', name: 'Atlas', status: 'active', currency: 'EUR', project_manager_name: null},
  {id: other, code: 'OTHER', name: 'Other', status: 'blocked', currency: 'EUR', project_manager_name: null},
];
const atlasPeriod = {
  project_id: atlas, period_start: '2026-03-01', production_amount: 124_000, actual_cost: 98_000,
  purchase_amount: 60_000, expense_amount: 38_000,
};
const periods: ExecutivePeriod[] = [
  atlasPeriod,
  {project_id: atlas, period_start: '2025-12-01', production_amount: 80, actual_cost: 20},
  {project_id: other, period_start: '2026-03-01', production_amount: 100, actual_cost: 200},
];

test('project and period retain their exact scope across dashboard and Finance links', () => {
  const scoped = readExecutiveScope({pilotage_project: atlas, pilotage_year: '2026'});
  assert.deepEqual(scoped, {projectId: atlas, year: '2026', valid: true});
  const href = executiveScopeHref('tenant a', scoped);
  assert.equal(href, '/tenant%20a/pilotage?pilotage_project=' + atlas + '&pilotage_year=2026');
  assert.equal(executiveScopeHref('tenant a', scoped, 'finance'), '/tenant%20a/finance?finance_project=' + atlas + '&finance_year=2026');
  const summary = executiveDashboard(complete(projects), complete(periods), scoped);
  assert.deepEqual([summary.portfolio, summary.production, summary.cost, summary.margin], [1, 124_000, 98_000, 26_000]);
  assert.deepEqual(summary.months, [{key: '2026-03', production: 124_000, costs: 98_000}]);
});

test('invalid or inaccessible scopes cannot fall back to the tenant portfolio', () => {
  for (const search of [{pilotage_year: ['2026', '2025']}, {pilotage_project: ['x', atlas]}, {pilotage_project: '../finance'}, {pilotage_year: '2200'}, {pilotage_project: other}]) {
    const summary = executiveDashboard(complete([projects[0]]), complete(periods), readExecutiveScope(search));
    assert.equal(summary.validScope, false);
    assert.equal(summary.portfolio, null);
    assert.equal(summary.cost, null);
    assert.deepEqual(summary.visible, []);
  }
});

test('portfolio uses current statuses; incomplete, non-EUR and unknown measures cannot become zeros', () => {
  const scope = readExecutiveScope({});
  const current = executiveDashboard(complete(projects), complete(periods), scope);
  assert.equal(current.portfolio, 2);
  assert.deepEqual(current.statuses, [{key: 'active', count: 1}, {key: 'blocked', count: 1}]);
  assert.deepEqual(current.blocked.map(project => project.id), [other]);
  assert.equal(executiveDashboard(complete([]), complete([]), scope).portfolio, 0);
  assert.equal(executiveDashboard({state: 'unavailable'}, complete(periods), scope).portfolio, null);
  assert.equal(executiveDashboard(complete(projects), {state: 'denied'}, scope).production, null);
  const missingCost = executiveDashboard(complete(projects), complete([{...atlasPeriod, production_amount: 0, actual_cost: null}]), scope);
  assert.equal(missingCost.production, 0);
  assert.equal(missingCost.cost, null);
  assert.equal(missingCost.margin, null);
  assert.equal(missingCost.missingAmounts, true);
  const multiCurrency = executiveDashboard(complete([projects[0], {...projects[1], currency: 'USD'}]), complete(periods), scope);
  assert.equal(multiCurrency.currencyGap, true);
  assert.equal(multiCurrency.production, null);
  assert.deepEqual(multiCurrency.months, []);
});

test('Executive route authorizes the tenant and each source before reading scoped projections', () => {
  const route = readFileSync('src/app/[orgId]/(protected)/pilotage/page.tsx', 'utf8');
  const boundary = readFileSync('src/app/[orgId]/(protected)/pilotage/layout.tsx', 'utf8');
  assert.match(boundary, /P6ModuleBoundary[^>]*moduleKey="pilotage"/);
  assert.ok(route.indexOf('pilotageReadAuthority(orgId') < route.indexOf('const db = await createClient()'));
  assert.match(route, /!canReadProjects \? \{state: 'denied'\}/);
  assert.match(route, /!canReadFinance \|\| !canReadProjects \? \{state: 'denied'\}/);
  assert.match(route, /!canReadScope \|\| projects\.state !== 'complete'/);
  assert.equal(route.match(/\.eq\('organization_id', authority\.organizationId\)/g)?.length, 2);
  assert.match(route, /\.eq\('project_id', scope\.projectId\)/);
  assert.match(route, /\.gte\('period_start', scope\.year \+ '-01-01'\)\.lte\('period_start', scope\.year \+ '-12-31'\)/);
  assert.match(route, /resourcePagedCollection\(read, row => row.id\)/);
  assert.doesNotMatch(route, /service_role|\.insert\(|\.update\(|\.delete\(/);
});

test('Executive Golden composition and source-specific copy/export guards are wired', () => {
  const ui = readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx', 'utf8');
  const reports = readFileSync('src/components/pilotage/PilotageModulePage.tsx', 'utf8');
  assert.deepEqual(Object.keys(getPilotageExecutiveCopy('EN')), Object.keys(getPilotageExecutiveCopy('FR')));
  assert.equal(getPilotageExecutiveCopy('EN').statuses.blocked, 'Blocked');
  assert.equal(getPilotageExecutiveCopy('FR').statuses.blocked, 'Bloqué');
  assert.equal(ui.match(/<P6KpiCard\b/g)?.length, 4);
  const grid = ui.slice(ui.indexOf('<P6ChartGrid>'), ui.indexOf('</P6ChartGrid>'));
  assert.equal(grid.match(/<P6ChartCard\b/g)?.length, 2);
  assert.match(ui, /requestPilotageAuthority\(orgId, 'dashboard', action\)/);
  assert.match(ui, /cache: 'no-store', credentials: 'same-origin'/);
  assert.match(ui, /modules.every\(module => allowed.includes\(module\)\)/);
  assert.match(ui, /policy\(\['projects', 'finance'\]\)/);
  assert.match(ui, /executiveScopeHref\(orgId, scope, 'finance'\)/);
  assert.match(reports, /<P6ViewSwitcher value=\{view\} onChange=\{setView\}/);
  assert.match(reports, /setWorkspace\(\{pilotage_layout\}\)/);
});
