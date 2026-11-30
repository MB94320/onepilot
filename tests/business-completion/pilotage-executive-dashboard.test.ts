import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {executiveCollectionsHref, executiveDashboard, executiveFinancialDecisions, executiveScopeHref, readExecutiveScope, type ExecutivePeriod, type ExecutiveProject, type ExecutiveRead} from '../../src/lib/pilotage/executiveDashboard.ts';
import {getPilotageExecutiveCopy} from '../../src/components/pilotage/pilotageExecutiveCopy.ts';
import {executiveCommerceSignal, executiveObjectiveHref, executiveObjectiveRequest, executiveObjectiveReturnHref, executiveObjectiveSourceHref, executiveObjectives, executiveQualityActionHref, executiveQualitySignal, executiveQualityWithEvidence, executiveStaffingHref, executiveStaffingPeriodSignal, executiveStaffingSignal, objectiveMatchesDueYear, readExecutiveObjectiveNavigation, readExecutiveObjectiveReturnScope, type ExecutiveObjective} from '../../src/lib/pilotage/executiveSignals.ts';
import {getPilotageSignalsCopy} from '../../src/components/pilotage/pilotageSignalsCopy.ts';
import {getPilotageDecisionCopy} from '../../src/components/pilotage/pilotageDecisionCopy.ts';
import {readProjectRecordSelection, resolveProjectRecordSelection} from '../../src/lib/projects/planningWorkspaceNavigation.ts';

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

test('portfolio uses current statuses; incomplete, mixed-currency and unknown measures cannot become zeros', () => {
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
  assert.equal(multiCurrency.currency, null);
  assert.equal(multiCurrency.production, null);
  assert.deepEqual(multiCurrency.months, []);
  const unknownCurrency = executiveDashboard(complete([{...projects[0], currency: null}]), complete([atlasPeriod]), scope);
  assert.equal(unknownCurrency.currencyGap, true);
  assert.equal(unknownCurrency.production, null);
});

test('one attested project currency propagates from Finance periods to executive amounts and project decisions', () => {
  const scope = readExecutiveScope({pilotage_project:atlas,pilotage_year:'2026'});
  const usd = executiveDashboard(complete([{...projects[0], currency:' usd '}]), complete([{
    ...atlasPeriod, outstanding_amount:26_000, invoice_due_date:'2026-01-31',
  }]), scope, '2026-12-01');
  assert.equal(usd.currencyGap,false);
  assert.equal(usd.currency,'USD');
  assert.deepEqual([usd.production,usd.cost,usd.margin],[124_000,98_000,26_000]);
  assert.deepEqual(usd.months,[{key:'2026-03',production:124_000,costs:98_000}]);
  assert.deepEqual(usd.projectFinance.map(row=>[row.id,row.currency,row.margin,row.overdue]),[[atlas,'USD',26_000,26_000]]);
});

test('executive Finance totals exclude periods outside the visible Project projection and expose the coverage gap', () => {
  const scope = readExecutiveScope({pilotage_year:'2026'});
  const summary = executiveDashboard(complete([projects[0]]), complete([
    atlasPeriod,
    {...periods[2], production_amount:999_999, actual_cost:1, invoice_due_date:'2026-01-01'},
    {...periods[2], project_id:'orphan', production_amount:888_888, actual_cost:2},
    {...periods[2], period_start:'invalid', production_amount:777_777, actual_cost:3},
  ]), scope, '2026-12-01');
  assert.deepEqual([summary.production,summary.cost,summary.margin],[124_000,98_000,26_000]);
  assert.deepEqual(summary.months,[{key:'2026-03',production:124_000,costs:98_000}]);
  assert.equal(summary.unmatchedPeriodCount,2);
  assert.deepEqual(summary.projectFinance.map(row=>[row.id,row.periodCount]),[[atlas,1]]);
  assert.equal(summary.currencyGap,false);

  const exact = executiveDashboard(complete(projects), complete(periods),
    readExecutiveScope({pilotage_project:atlas,pilotage_year:'2026'}));
  assert.equal(exact.unmatchedPeriodCount,0);
  assert.equal(exact.projectFinance[0].periodCount,1);
  assert.equal(executiveDashboard({state:'unavailable'},complete(periods),scope).unmatchedPeriodCount,null);
  assert.equal(executiveDashboard(complete(projects),{state:'denied'},scope).unmatchedPeriodCount,null);
  const decisions = readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
  assert.match(decisions,/summary\.currencyGap \|\| \(summary\.unmatchedPeriodCount \?\? 0\) > 0/);
});

test('Executive route authorizes the tenant and each source before reading scoped projections', () => {
  const route = readFileSync('src/app/[orgId]/(protected)/pilotage/page.tsx', 'utf8');
  const boundary = readFileSync('src/app/[orgId]/(protected)/pilotage/layout.tsx', 'utf8');
  assert.match(boundary, /P6ModuleBoundary[^>]*moduleKey="pilotage"/);
  assert.ok(route.indexOf('pilotageReadAuthority(orgId') < route.indexOf('const db = await createClient()'));
  assert.match(route, /!canReadProjects \? \{state: 'denied'\}/);
  assert.match(route, /!canReadFinance \|\| !canReadProjects \? Promise\.resolve\(\{state: 'denied'\}\)/);
  assert.match(route, /!canReadScope \|\| projects\.state !== 'complete'/);
  assert.equal(route.match(/\.eq\('organization_id', authority\.organizationId\)/g)?.length, 10);
  assert.match(route, /!canReadCommerce \? Promise\.resolve\(executiveSignal\('denied'\)\)/);
  assert.match(route, /!canReadStaffing \? Promise\.resolve\(executiveSignal\('denied'\)\)/);
  assert.match(route, /!canReadProjects \? Promise\.resolve\(executiveMilestoneSourceSignal\(\{state:'denied'\}/);
  assert.match(route, /documentReadAuthority\(orgId, async \(\) => context\)/);
  assert.match(route, /\.eq\('organization_id', organizationId\)\.is\('archived_at', null\)\.in\('status', documentReviewStatuses\)/);
  assert.match(route, /!canReadQuality \? Promise\.resolve\(executiveSignal\('denied'\)\)/);
  assert.match(route, /\.in\('objective_id', group\.map\(objective => objective\.id\)\)/);
  assert.match(route, /\.eq\('project_id', scope\.projectId\)/);
  assert.match(route, /\.gte\('period_start', scope\.year \+ '-01-01'\)\.lte\('period_start', scope\.year \+ '-12-31'\)/);
  assert.match(route, /from\('project_staffing_needs'\)[\s\S]*\.in\('staffing_status', \[\.\.\.executiveStaffingNeedStatusValues\]\)[\s\S]*\.lte\('start_date', scope\.year \+ '-12-31'\)\.gte\('end_date', scope\.year \+ '-01-01'\)/);
  assert.match(route, /from\('project_staffing_assignments'\)[\s\S]*\.in\('assignment_status', \[\.\.\.executiveStaffingAssignmentStatusValues\]\)[\s\S]*\.lte\('start_date', scope\.year \+ '-12-31'\)\.gte\('end_date', scope\.year \+ '-01-01'\)/);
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
  assert.match(ui, /requestPilotageAuthority\(orgId, authorityScope, action\)/);
  assert.match(ui, /cache: 'no-store', credentials: 'same-origin'/);
  assert.match(ui, /modules.every\(module => allowed.includes\(module\)\)/);
  assert.match(ui, /policy\(\['projects', 'finance'\]\)/);
  assert.match(ui, /executiveScopeHref\(orgId, scope, 'finance'\)/);
  assert.match(ui, /const financeMoney = \(value: number \| null\) => currencyMoney\(value, summary\.currency\)/);
  assert.match(ui, /financeChartDetailForCurrency\(summary\.currency\)/);
  assert.match(ui, /unit: summary\.currency\?\?undefined/);
  assert.match(ui, /series: financeExportSeries/);
  assert.match(ui, /summary\.unmatchedPeriodCount !== null && summary\.unmatchedPeriodCount > 0 && copy\.financeProjectGap/);
  assert.match(ui, /<P6ChartTooltip formatter=\{\(value,name\)=>\[financeChartValue\(value\),name\]\}/);
  assert.match(reports, /<P6ViewSwitcher value=\{view\} onChange=\{setView\}/);
  assert.match(reports, /setWorkspace\(\{pilotage_layout\}\)/);
});

test('the two executive charts mount only after real positive frame dimensions', () => {
  const ui = readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx', 'utf8');
  const plot = readFileSync('src/components/pilotage/PilotageMeasuredPlot.tsx', 'utf8');
  assert.equal(ui.match(/<PilotageMeasuredPlot>/g)?.length, 2);
  assert.doesNotMatch(ui, /<ResponsiveContainer/);
  assert.match(plot, /element\.getBoundingClientRect\(\)/);
  assert.match(plot, /measuredWidth > 0 && measuredHeight > 0/);
  assert.match(plot, /resize\.disconnect\(\)/);
  const require = createRequire(import.meta.url);
  const exports: Record<string, unknown> = {};
  const source = ts.transpileModule(plot,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  new Function('require','exports',source)(require,exports);
  const Frame = exports.PilotageMeasuredPlot as React.ComponentType<React.PropsWithChildren>;
  const size = exports.pilotagePlotSize as (width:number,height:number)=>{width:number;height:number}|null;
  assert.equal(size(-1,-1),null);
  assert.equal(size(390,0),null);
  assert.equal(size(390,Infinity),null);
  assert.deepEqual(size(352.8,298.3),{width:352,height:298});
  const html = renderToStaticMarkup(React.createElement(Frame,null,React.createElement('svg',{'aria-label':'Measured plot'})));
  assert.match(html,/data-pilotage-plot="measuring"/);
  assert.doesNotMatch(html,/<svg/);
});

test('Golden chart composition renders measured Pilotage bar and line plots with real Recharts imports', () => {
  const require = createRequire(import.meta.url);
  function load(path: string, dependencies: Record<string, unknown>) {
    const exports: Record<string, unknown> = {};
    const source = ts.transpileModule(readFileSync(path, 'utf8'), {
      compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX},
    }).outputText;
    new Function('require', 'exports', source)(
      (name: string) => Object.hasOwn(dependencies, name) ? dependencies[name] : require(name),
      exports,
    );
    return exports;
  }
  // Supply the ResizeObserver result through the plot's state only. React's
  // actual child mapping and cloning and the actual Golden/Recharts rendering
  // remain in the path, which used to pass a children array to cloneElement.
  const Frame = load('src/components/pilotage/PilotageMeasuredPlot.tsx', {
    react: {...React, useState: () => [{width:352,height:298}, () => {}]},
  }).PilotageMeasuredPlot as React.ComponentType<React.PropsWithChildren>;
  const GoldenPlot = load('src/components/p6/P6ChartPlot.tsx', {
    './p6SelectorLanguage': {useP6SelectorLanguage: () => 'EN'},
    '@/lib/p6-ui/chartPresentation': {p6ChartExactValue: String},
    '@/lib/p6-ui/chartStyle': {p6ChartTooltip: {}},
  }).P6ChartPlot as React.ComponentType<React.PropsWithChildren<{config: Record<string, unknown>}>>;
  const charts = require('recharts') as typeof import('recharts');
  const data = [{name:'Atlas', value:26_000}];
  const series = [{key:'value', label:'Margin', color:'#4f46e5'}];
  const bar = React.createElement(charts.BarChart, {data, accessibilityLayer:true},
    React.createElement(charts.CartesianGrid),
    React.createElement(charts.XAxis, {dataKey:'name'}),
    React.createElement(charts.YAxis, {allowDecimals:false}),
    React.createElement(charts.Tooltip),
    React.createElement(charts.Bar, {dataKey:'value', isAnimationActive:false}));
  const line = React.createElement(charts.LineChart, {data, accessibilityLayer:true},
    React.createElement(charts.CartesianGrid),
    React.createElement(charts.XAxis, {dataKey:'name'}),
    React.createElement(charts.YAxis),
    React.createElement(charts.Tooltip),
    React.createElement(charts.Legend),
    React.createElement(charts.Line, {dataKey:'value', isAnimationActive:false}));
  for (const [type, chart] of [['bar', bar], ['line', line]] as const) {
    const html = renderToStaticMarkup(React.createElement(GoldenPlot, {config:{type,data,series,nameKey:'name'}},
      React.createElement(Frame, null, chart)));
    assert.match(html, /data-pilotage-plot="ready"/);
    assert.match(html, /width="352" height="298" class="recharts-wrapper"/);
  }
});

test('Commerce, Staffing and Quality signal contracts distinguish a proven zero from gaps', () => {
  const opportunity = {id: atlas, title: 'Atlas', stage: 'proposal', status: 'active', third_party_id: null, currency: 'EUR', estimated_revenue: 1200,
    probability_percent: 25, target_date: null, created_at: '2026-01-01'};
  assert.deepEqual(executiveCommerceSignal([opportunity], false), {state: 'complete', value: 300});
  assert.equal(executiveCommerceSignal([opportunity], true).state, 'partial');
  assert.equal(executiveCommerceSignal([{...opportunity, currency: undefined}], false).state, 'partial');
  assert.equal(executiveCommerceSignal([{...opportunity, probability_percent: null}], false).state, 'partial');
  assert.equal(executiveCommerceSignal([{...opportunity, currency: 'USD'}], false).state, 'empty');
  const need = {staffing_need_count: 2, requested_hours: 100, assigned_hours: 0, remaining_to_staff_hours: 100};
  assert.deepEqual(executiveStaffingSignal([need]), {state: 'complete', value: 0});
  assert.equal(executiveStaffingSignal([{...need, assigned_hours: null}]).state, 'partial');
  assert.equal(executiveStaffingSignal([]).state, 'empty');
  const today = '2026-11-13';
  assert.deepEqual(executiveQualitySignal([], today), {state: 'complete', value: 0});
  assert.deepEqual(executiveQualitySignal([{status:'done', priority:'critical', due_date:'2026-10-01'}], today), {state: 'complete', value: 1});
  assert.deepEqual(executiveQualitySignal([{status:'open', due_date:'2026-10-01', replanned_due_date:'2026-12-01'}], today), {state: 'complete', value: 0});
  assert.equal(executiveQualitySignal([{status:'open', due_date: null}], today).state, 'partial');
});

test('the executive Staffing signal is exact for one exercise and keeps the same RH scope on drill-down', () => {
  const need = {id:'n-1',project_id:atlas,staffing_status:'open',start_date:'2026-01-01',end_date:'2026-12-31',requested_hours:100};
  const assignment = {id:'a-1',project_id:atlas,assignment_status:'active',start_date:'2026-02-01',end_date:'2026-11-30',planned_hours:40};
  const visible = new Set([atlas]);
  assert.deepEqual(executiveStaffingPeriodSignal([need],[assignment],visible,'2026-01-01','2026-12-31'),{state:'complete',value:40});
  assert.deepEqual(executiveStaffingPeriodSignal([],[],visible,'2026-01-01','2026-12-31'),{state:'empty',value:null});
  assert.equal(executiveStaffingPeriodSignal([{...need,end_date:'2027-01-10'}],[assignment],visible,'2026-01-01','2026-12-31').state,'partial');
  assert.equal(executiveStaffingPeriodSignal([need],[{...assignment,planned_hours:null}],visible,'2026-01-01','2026-12-31').state,'partial');
  assert.deepEqual(executiveStaffingPeriodSignal([{...need,project_id:other}],[],visible,'2026-01-01','2026-12-31'),{state:'empty',value:null});

  assert.equal(executiveStaffingHref('asteria',{projectId:atlas,year:'2026',valid:true}),
    '/asteria/rh/charge?charge_view=needs&projectId='+atlas+'&charge_period=custom&charge_from=2026-01-01&charge_to=2026-12-31&charge_scale=month&charge_offset=0');
  assert.equal(executiveStaffingHref('asteria',{projectId:null,year:null,valid:true}),'/asteria/rh/charge?charge_view=needs');
  assert.equal(executiveStaffingHref('asteria',{projectId:'invalid',year:'2026',valid:true}),null);
  assert.equal(getPilotageSignalsCopy('FR').staffingPeriodDetail('2026').includes('à cheval'),true);
  assert.equal(getPilotageSignalsCopy('EN').staffingPeriodDetail('2026').includes('spanning'),true);
  const ui = readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx','utf8');
  assert.match(ui,/href: executiveStaffingHref\(orgId, scope\)/);
  assert.match(ui,/scope\.year \? signalsCopy\.staffingPeriodDetail\(scope\.year\) : signalsCopy\.staffingDetail/);
});

test('the overdue Quality signal preserves verified records when another action has no usable date', () => {
  const action={id:other,code:'ACT-1',title:'Fix issue',project_id:atlas,owner_name:'Owner',status:'done',priority:'critical',due_date:'2026-10-04',replanned_due_date:'2026-10-07'};
  const today='2026-11-13';
  const reading=executiveQualityWithEvidence([
    action,{...action,id:atlas,due_date:null,replanned_due_date:null,status:'open'},
    {...action,id:'invalid',status:'closed',closure_validated:true,closure_validated_by:atlas,closure_validated_at:'2026-10-06',closed_at:'2026-10-06',proof_reference:'proof'},
    {...action,id:'same-day',status:'open',replanned_due_date:today},
  ],today);
  assert.deepEqual(reading,{state:'partial',value:null,evidence:{confirmedCount:1,undatedCount:1,actions:[
    {id:other,code:'ACT-1',title:'Fix issue',projectId:atlas,owner:'Owner',due:'2026-10-07'},
  ]}});
  const href=executiveQualityActionHref('nexa conseil',reading.evidence.actions[0]);
  assert.equal(href,'/nexa%20conseil/qualite/actions?view=pilotage&recordId='+other+'&projectId='+atlas);
  assert.equal(executiveQualityActionHref('nexa',{id:other,projectId:null}),'/nexa/qualite/actions?view=pilotage&recordId='+other);
  assert.equal(executiveQualityActionHref('nexa',{id:other,projectId:'foreign'}),null);
  assert.equal(executiveQualityActionHref('nexa',{id:'not-uuid',projectId:atlas}),null);
});

test('overdue Quality evidence limits displayed records and keeps the measured total', () => {
  const rows=Array.from({length:12},(_,index)=>({
    id:`00000000-0000-4000-8000-${String(index).padStart(12,'0')}`,title:'Follow up',code:'ACT-'+index,
    due_date:index===11?'2025-01-01':'2026-01-01',status:'open',
  }));
  const reading=executiveQualityWithEvidence(rows,'2026-11-13');
  assert.equal(reading.state,'complete');
  assert.equal(reading.value,12);
  assert.equal(reading.evidence.actions.length,8);
  assert.equal(reading.evidence.confirmedCount,12);
  assert.equal(reading.evidence.actions[0].code,'ACT-11');
  assert.deepEqual(executiveQualityWithEvidence([],'2026-11-13').evidence,{actions:[],confirmedCount:0,undatedCount:0});
});

test('the active cockpit reads Quality evidence only with its granted tenant scope and opens exact records',()=>{
  const route=readFileSync('src/app/[orgId]/(protected)/pilotage/page.tsx','utf8');
  const ui=readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx','utf8');
  const actions=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
  assert.match(route,/canReadQuality = context.allowedModules.includes\('quality'\)/);
  assert.match(route,/qualityRead = !canReadQuality \? Promise.resolve\(executiveSignal\('denied'\)\)[\s\S]*?!canReadScope \? Promise.resolve\(executiveSignal\('notApplicable'\)\)/);
  assert.match(route,/db.from\('project_actions'\).select\([\s\S]+?\.eq\('organization_id', authority.organizationId\)\.is\('archived_at', null\)/);
  assert.match(route,/if \(scope.projectId\) query = query.eq\('project_id', scope.projectId\);\s*return query.order\('id'\).range\(from, to\)/);
  assert.match(route,/result.state === 'complete' \? executiveQualityWithEvidence\(result.rows, today\) : executiveSignal\(result.state\)/);
  assert.match(ui,/summary.validScope && qualityEvidence[\s\S]*?<P6BusinessAlert tone="warning" title=\{qualityCopy.title\}/);
  assert.match(ui,/qualityEvidence.actions.length < qualityEvidence.confirmedCount/);
  assert.match(ui,/executiveQualityActionHref\(orgId, action\)[\s\S]*?<Link href=\{href\} prefetch=\{false\}/);
  assert.match(actions,/const selectedRecordId=readProjectRecordSelection\(searchParams\)/);
  assert.match(actions,/const rows = rawRows\.filter\(/);
  assert.match(actions,/const selected=resolveProjectRecordSelection\(rows,selectedRecordId\)/);

  const action={id:other,projectId:atlas};
  const href=executiveQualityActionHref('asteria',action);
  assert.ok(href);
  const search=new URL(href,'http://localhost').searchParams;
  assert.equal(search.get('projectId'),atlas);
  const visible={id:action.id,project_id:atlas,organization_id:'asteria'};
  const otherAction={...visible,id:atlas};
  assert.equal(resolveProjectRecordSelection([otherAction,visible],readProjectRecordSelection(search)),visible);
  assert.equal(resolveProjectRecordSelection([otherAction],readProjectRecordSelection(search)),null);
  assert.equal(resolveProjectRecordSelection([visible,{...visible,project_id:other}],readProjectRecordSelection(search)),null);
  search.append('recordId',atlas);
  assert.equal(resolveProjectRecordSelection([otherAction,visible],readProjectRecordSelection(search)),null);
  assert.equal(getPilotageSignalsCopy('FR').qualityEvidence.shown,'Fiches affichées');
  assert.equal(getPilotageSignalsCopy('EN').qualityEvidence.confirmed,'Confirmed overdue actions');
});

test('strategic objectives use the visible project, due year and latest valid measurement', () => {
  const objective: ExecutiveObjective = {id: atlas, code:'OBJ-1', title:'Resolve faster', status:'open', owner_name:null,
    target_date:'2026-11-01', source_entity_id:atlas, source_module:'projects', baseline_value:100, current_value:60, target_value:20,
    improvement_direction:'decrease', unit:'h'};
  const history = [
    {id:'a', objective_id:atlas, measured_on:'2026-10-01', measured_value:40},
    {id:'b', objective_id:atlas, measured_on:'2026-09-01', measured_value:55},
    {id:'c', objective_id:atlas, measured_on:'2027-01-01', measured_value:0},
    {id:'d', objective_id:other, measured_on:'2026-10-02', measured_value:12},
  ];
  const result = executiveObjectives([objective, {...objective, id: other, source_module:'commerce'}], history, atlas, '2026', '2026-11-13');
  assert.equal(result.length, 1);
  assert.deepEqual([result[0].current,result[0].target,result[0].progress,result[0].gap,result[0].measuredOn], [40,20,75,20,'2026-10-01']);
  const duplicateZero = [
    {id:'duplicate-a',objective_id:atlas,measured_on:'2026-10-10',measured_value:0,target_value:20},
    {id:'duplicate-b',objective_id:atlas,measured_on:'2026-10-10',measured_value:0,target_value:20},
  ];
  for (const rows of [duplicateZero,duplicateZero.slice().reverse()]) {
    const [reading] = executiveObjectives([objective],rows,atlas,'2026','2026-11-13');
    assert.deepEqual([reading.current,reading.target,reading.measuredOn,reading.measurementAmbiguous,reading.missingPeriodMeasurement],
      [0,20,'2026-10-10',false,false]);
  }
  const divergent = [duplicateZero[0],{...duplicateZero[1],measured_value:5}];
  for (const rows of [divergent,divergent.slice().reverse()]) {
    const [reading] = executiveObjectives([objective],rows,atlas,'2026','2026-11-13');
    assert.deepEqual([reading.current,reading.measuredOn,reading.measurementAmbiguous,reading.missingPeriodMeasurement,reading.fromRegister,reading.attention],
      [null,null,true,false,false,'missing']);
  }
  const [targetConflict] = executiveObjectives([objective],[duplicateZero[0],{...duplicateZero[1],target_value:21}],atlas,'2026','2026-11-13');
  assert.equal(targetConflict.measurementAmbiguous,true);
  assert.equal(result[0].sourceProjectId,atlas);
  assert.equal(executiveObjectives([{...objective,source_module:'commerce'}],null,null,'2026','2026-11-13')[0].sourceProjectId,null);
  assert.equal(executiveObjectives([objective], history, atlas, '2025', '2026-11-13').length, 0);
  assert.equal(executiveObjectives([objective], null, atlas, null, '2026-11-13')[0].fromRegister, true);
  assert.equal(executiveObjectives([objective], [...history,{id:'e',objective_id:atlas,measured_on:'2026-11-01',measured_value:null}], atlas, null, '2026-11-13')[0].current, null);
  const crossYear = [
    {id:'before',objective_id:atlas,measured_on:'2025-12-01',measured_value:55},
    {id:'inside',objective_id:atlas,measured_on:'2026-10-01',measured_value:40},
    {id:'after',objective_id:atlas,measured_on:'2027-12-01',measured_value:5},
  ];
  const [inYear] = executiveObjectives([objective],crossYear,atlas,'2026','2028-01-01');
  assert.deepEqual([inYear.current,inYear.measuredOn,inYear.missingPeriodMeasurement,inYear.periodMeasurementUnavailable],[40,'2026-10-01',false,false]);
  const [missingYear] = executiveObjectives([{...objective,target_date:'2024-11-01'}],crossYear,atlas,'2024','2028-01-01');
  assert.deepEqual(
    [missingYear.current,missingYear.gap,missingYear.progress,missingYear.measuredOn,missingYear.fromRegister,missingYear.missingPeriodMeasurement,missingYear.periodMeasurementUnavailable,missingYear.attention],
    [null,null,null,null,false,true,false,'missing'],
  );
  const [unavailableYear] = executiveObjectives([{...objective,target_date:'2024-11-01'}],null,atlas,'2024','2028-01-01');
  assert.deepEqual(
    [unavailableYear.current,unavailableYear.fromRegister,unavailableYear.missingPeriodMeasurement,unavailableYear.periodMeasurementUnavailable],
    [null,false,false,true],
  );
  const [allYears] = executiveObjectives([objective],crossYear,atlas,null,'2028-01-01');
  assert.deepEqual([allYears.current,allYears.measuredOn,allYears.missingPeriodMeasurement],[5,'2027-12-01',false]);
});

test('objective links preserve tenant and project and open only an authorized visible record', () => {
  assert.equal(executiveObjectiveHref('tenant a', atlas, other), '/tenant%20a/pilotage/objectifs?pilotage_project='+atlas+'&pilotage_objective='+other);
  assert.equal(executiveObjectiveHref('tenant a', null, undefined, true), '/tenant%20a/pilotage/objectifs?pilotage_create=1');
  assert.equal(executiveObjectiveHref('tenant a', atlas, undefined, true), '/tenant%20a/pilotage/objectifs?pilotage_project='+atlas);
  assert.equal(executiveObjectiveRequest([atlas, other]), null);
  assert.equal(executiveObjectiveRequest(['../objectifs']), null);
  assert.equal(executiveObjectiveRequest([atlas]), atlas);
  const page = readFileSync('src/components/pilotage/PilotageModulePage.tsx', 'utf8');
  assert.match(page, /const selectedId = mode === 'objectives' \? requestedObjective : reportSelection\?\.id/);
  assert.match(page, /rows\.find\(row => row\.id === selectedId\)/);
  assert.match(page, /directCreate = objectiveCreateFromUrl && canWrite && !focus/);
  assert.match(page, /setWorkspace\(\{pilotage_create:""\}\)/);
  const ui = readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx', 'utf8');
  assert.doesNotMatch(ui, /reportsHref|registerHref|navigation: <nav/);
  assert.match(ui, /objectiveWrite\.data\?\.canWrite === true/);
  assert.match(ui, /<P6BusinessAlert/);
  assert.deepEqual(Object.keys(getPilotageSignalsCopy('FR')), Object.keys(getPilotageSignalsCopy('EN')));
});

test('objective attention uses the dated target and separates missing past-due measurements', () => {
  const objective: ExecutiveObjective = {id:atlas,code:'OBJ-1',title:'Reduce defects',status:'open',owner_name:null,
    target_date:'2026-11-01',source_entity_id:atlas,source_module:'projects',baseline_value:10,current_value:6,target_value:3,
    improvement_direction:'decrease',unit:'%'};
  const [measured] = executiveObjectives([objective], [{id:'x',objective_id:atlas,measured_on:'2026-10-10',measured_value:4,target_value:0}],
    atlas,'2026','2026-11-13');
  assert.deepEqual([measured.current,measured.target,measured.gap,measured.progress,measured.targetFromMeasurement,measured.attention],
    [4,0,4,60,true,'overdue']);
  const [missing] = executiveObjectives([{...objective,current_value:null}],null,atlas,null,'2026-11-13');
  assert.equal(missing.attention,'missing');
  assert.equal(missing.gap,null);
  assert.equal(executiveObjectives([{...objective,status:'completed',current_value:null}],null,atlas,null,'2026-11-13')[0].attention,null);
  const url = executiveObjectiveHref('tenant a',atlas,other,false,'2026');
  assert.equal(url,'/tenant%20a/pilotage/objectifs?pilotage_project='+atlas+'&pilotage_objective='+other+'&pilotage_year=2026&pilotage_origin=executive');
});

test('objective attention view exports only its displayed localized rows and uses independent authority', () => {
  const ui = readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx', 'utf8');
  const register = readFileSync('src/components/pilotage/PilotageModulePage.tsx', 'utf8');
  assert.match(ui, /requestPilotageAuthority\(orgId, 'objectives', 'export'\)/);
  assert.match(ui, /policy\(selected \? \['projects'\] : \[\], 'objectives'\)/);
  assert.match(ui, /rows=\{visibleObjectives\} copyMode="data" canCopy=\{canCopy\} canExport=\{objectivePolicy\.allowed\}/);
  assert.match(ui, /value:column\.displayValue\?\?column\.value/);
  assert.match(ui, /<P6ViewSwitcher label=\{signalsCopy\.objectiveView\}/);
  assert.match(ui, /missingPeriodMeasurementCount > 0 && <P6CoverageNotice[\s\S]*signalsCopy\.periodMeasurementsMissing\(missingPeriodMeasurementCount\)/);
  assert.match(ui, /ambiguousMeasurementCount > 0 && <P6CoverageNotice[\s\S]*signalsCopy\.ambiguousMeasurements\(ambiguousMeasurementCount\)/);
  assert.match(ui, /row\.missingPeriodMeasurement\?signalsCopy\.noPeriodMeasurement/);
  assert.match(ui, /row\.periodMeasurementUnavailable\?signalsCopy\.periodMeasurementUnavailable/);
  assert.match(ui, /row\.measurementAmbiguous\?signalsCopy\.ambiguousMeasurement/);
  assert.equal(getPilotageSignalsCopy('FR').noPeriodMeasurement,'Aucune mesure dans l’exercice');
  assert.equal(getPilotageSignalsCopy('EN').noPeriodMeasurement,'No measurement in selected year');
  assert.match(getPilotageSignalsCopy('FR').ambiguousMeasurements(1),/contradictoires à la même date/);
  assert.match(getPilotageSignalsCopy('EN').ambiguousMeasurements(1),/conflicting measurements or targets on the same date/);
  assert.match(register, /executiveReturnHref && <Link href=\{executiveReturnHref\}/);
});

test('executive objectives register and record links keep the due year and restore the cockpit attention view', () => {
  const org = 'tenant a';
  for (const record of [undefined, other]) {
    const link = executiveObjectiveHref(org, atlas, record, false, '2026', true);
    const url = new URL(link, 'https://app.example');
    const navigation = readExecutiveObjectiveNavigation(url.searchParams);
    assert.deepEqual(navigation, {scope:{projectId:atlas,year:'2026',valid:true},fromExecutive:true,attention:true});
    assert.equal(url.searchParams.get('pilotage_objective'),record??null);
    assert.equal(executiveObjectiveReturnHref(org,navigation.scope,navigation.attention),
      '/tenant%20a/pilotage?pilotage_project='+atlas+'&pilotage_year=2026&pilotage_objectives_view=attention');
  }
  const invalid = readExecutiveObjectiveNavigation(new URLSearchParams('pilotage_origin=executive&pilotage_year=2026&pilotage_year=2025'));
  assert.equal(invalid.scope.valid,false);
  assert.equal(executiveObjectiveReturnHref(org,invalid.scope,invalid.attention),null);
  const all = new URL(executiveObjectiveHref(org,null,undefined,true,null,true),'https://app.example');
  assert.equal(all.searchParams.get('pilotage_create'),'1');
  assert.equal(executiveObjectiveReturnHref(org,readExecutiveObjectiveNavigation(all.searchParams).scope,true),
    '/tenant%20a/pilotage?pilotage_objectives_view=attention');
  assert.equal(objectiveMatchesDueYear('2026-01-01','2026'),true);
  assert.equal(objectiveMatchesDueYear('2026-02-30','2026'),false);
  assert.equal(objectiveMatchesDueYear('2025-12-31','2026'),false);
  assert.equal(objectiveMatchesDueYear(null,'2026'),false);
  assert.equal(objectiveMatchesDueYear(null,null),true);
  const register = readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
  assert.match(register,/const scopedObjectives = .*\.filter\(row => objectiveMatchesDueYear\(row.target_date, objectiveYear\)\)/);
  assert.match(register,/mode === "objectives" \? scopedObjectives : dashboardRows/);
  assert.match(register,/enabled: !invalidObjectiveScope/);
  assert.match(register,/pilotage_year:"",pilotage_objective:"",pilotage_create:""/);
  assert.match(register,/objectives=\{scopedObjectives\}/);
  const ui = readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx','utf8');
  assert.match(ui,/executiveObjectiveHref\(orgId, selected\?\.id, undefined, false, scope.year, attentionView\)/);
  assert.match(ui,/executiveObjectiveSourceHref\(orgId, row, scope, attentionView\)/);
  assert.match(ui,/executiveObjectiveHref\(orgId, selected\?\.id, row\.id, false, scope.year, attentionView\)/);
});

test('portfolio objective drill-down uses its canonical source project and restores the original executive scope', () => {
  const objective: ExecutiveObjective = {id:other,code:'OBJ-2',title:'Recover source',status:'blocked',owner_name:null,
    target_date:'2026-12-01',source_entity_id:atlas,source_module:'projects',baseline_value:10,current_value:8,target_value:3,
    improvement_direction:'decrease',unit:'%'};
  const reading = executiveObjectives([objective],null,null,'2026','2026-11-13')[0];
  const origin = {projectId:null,year:'2026',valid:true};
  const href = executiveObjectiveSourceHref('tenant a',reading,origin,true);
  assert.equal(href,'/tenant%20a/pilotage/objectifs?pilotage_project='+atlas+'&pilotage_objective='+other+
    '&pilotage_origin=executive&pilotage_origin_project=all&pilotage_year=2026&pilotage_objectives_view=attention');
  const search = new URL(href!,'https://app.example').searchParams;
  const navigation = readExecutiveObjectiveNavigation(search);
  assert.deepEqual(navigation.scope,{projectId:atlas,year:'2026',valid:true});
  const returnScope = readExecutiveObjectiveReturnScope(search,navigation.scope);
  assert.deepEqual(returnScope,{projectId:null,year:'2026',valid:true});
  assert.equal(executiveObjectiveReturnHref('tenant a',returnScope,navigation.attention),
    '/tenant%20a/pilotage?pilotage_year=2026&pilotage_objectives_view=attention');
  assert.equal(executiveObjectiveSourceHref('tenant a',{...reading,sourceProjectId:null},origin,true),null);
  assert.equal(executiveObjectiveSourceHref('tenant a',reading,{projectId:other,year:'2026',valid:true},true),null);
  const invalid = new URLSearchParams(search);
  invalid.append('pilotage_origin_project','all');
  assert.equal(readExecutiveObjectiveReturnScope(invalid,navigation.scope).valid,false);
  const register = readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
  assert.match(register,/readExecutiveObjectiveReturnScope\(searchParams, objectiveNavigation\.scope\)/);
  assert.match(register,/executiveObjectiveReturnHref\(orgId, objectiveReturnScope \?\? objectiveNavigation\.scope/);
});

test('opening and closing a record in the register changes only the exact objective context',()=>{
  const source=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
  assert.match(source,/const selectedId = mode === 'objectives' \? requestedObjective : reportSelection\?\.id/);
  assert.match(source,/rows\.find\(row => row\.id === selectedId\)/);
  assert.match(source,/if\(mode === 'objectives'\)setWorkspace\(\{pilotage_objective:String\(row\.id\),pilotage_measurement:''\}\)/);
  assert.match(source,/if\(mode === 'objectives'\)setWorkspace\(\{pilotage_objective:"",pilotage_measurement:""\}\)/);
  assert.equal(source.match(/onView=\{\(\)\s*=>\s*openDetail\(row\)\}/g)?.length,3);
  assert.match(source,/executiveReturnHref && <Link href=\{executiveReturnHref\} className=\{goldenSecondaryButtonClassName\}/);
  assert.match(source,/objectiveCopy\.objectiveNavigation\.backToRegister/);
  assert.match(source,/objectiveCopy\.objectiveNavigation\.registerTarget/);
  assert.match(source,/columns\.filter\(column=>!\['code','title','current'\]\.includes\(column\.key\)\)/);
  assert.equal(getPilotageSignalsCopy('EN').objectiveNavigation.backToRegister,'Back to the objectives register');
});

test('project reconciliation uses canonical costs and does not offset loss alerts against another project', () => {
  const scope = readExecutiveScope({pilotage_year:'2026'});
  const result = executiveDashboard(complete(projects), complete(periods), scope, '2026-12-01');
  const decision = executiveFinancialDecisions(result.projectFinance);
  assert.equal(result.margin, 25_900);
  const atlasRow = result.projectFinance.find(row => row.id === atlas);
  assert.deepEqual([atlasRow?.periodCount,atlasRow?.production,atlasRow?.cost,atlasRow?.margin], [1,124_000,98_000,26_000]);
  assert.deepEqual(decision.margin.map(row => [row.id,row.margin]), [[other,-100]]);
  assert.equal(executiveFinancialDecisions(executiveDashboard(complete(projects),{state:'denied'},scope).projectFinance).margin.length, 0);
});

test('collections decisions exclude paid balances and separate overdue, undated and unmeasured records', () => {
  const scope = readExecutiveScope({pilotage_year:'2026'});
  const source = [
    {...atlasPeriod, outstanding_amount:125, invoice_due_date:'2026-10-01', collection_status:'due'},
    {...atlasPeriod, outstanding_amount:300, invoice_reference:'INV-PAID', invoiced_amount:300, collected_amount:300, invoice_due_date:'2026-11-01', collection_status:'collected'},
    {...atlasPeriod, outstanding_amount:200, invoice_due_date:null, collection_status:'not_due'},
    {...atlasPeriod, outstanding_amount:100, invoice_due_date:'2026-12-01', collection_status:'not_due'},
    {...atlasPeriod, project_id:other, outstanding_amount:null, invoice_due_date:'2026-10-01'},
  ];
  const result = executiveDashboard(complete(projects), complete(source), scope, '2026-12-01');
  const decision = executiveFinancialDecisions(result.projectFinance);
  assert.deepEqual(decision.overdue.map(row => [row.id,row.overdue,row.overdueCount,row.earliestDueDate]), [[atlas,125,1,'2026-10-01']]);
  assert.deepEqual(decision.undated.map(row => [row.id,row.undated,row.undatedCount]), [[atlas,200,1]]);
  assert.equal(result.projectFinance.find(row => row.id === other)?.overdue, null);
  assert.deepEqual(decision.partial.map(row => row.id), [other]);
  assert.equal(executiveCollectionsHref('tenant a',{projectId:atlas,year:'2026'},'overdue'),
    '/tenant%20a/finance/recouvrement?finance_project='+atlas+'&finance_year=2026&finance_alert=overdue');
  assert.equal(executiveCollectionsHref('tenant a',{projectId:null,year:null},'undated'), '/tenant%20a/finance/recouvrement?finance_alert=undated');
});

test('decisions and reconciliation render the active finance links with source coverage and independent authority', () => {
  const ui = readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx', 'utf8');
  const dashboard = readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx', 'utf8');
  const finance = readFileSync('src/components/finance/FinanceOperationsPage.tsx', 'utf8');
  assert.match(dashboard, /<PilotageDecisionWorkspace[\s\S]*?objectives=\{objectives\}[\s\S]*?exportPolicy=\{policy\(\['projects', 'finance'\]\)\}/);
  assert.match(ui, /const objectiveCoverageComplete=objectives\.state==='complete'&&objectives\.measurementState==='complete'[\s\S]*?objectives\.rows\.every\(row=>!row\.measurementAmbiguous\)/);
  assert.match(ui, /const objectiveAttention=objectives\.state==='complete'\?objectives\.rows\.filter\(row=>row\.attention!==null\):\[\]/);
  assert.match(ui, /hasDecisions = [^\n]+objectiveAttention\.length > 0/);
  assert.match(ui, /complete && objectiveCoverageComplete && !hasDecisions && <P6EmptyState/);
  assert.match(ui, /!objectiveCoverageComplete&&<P6CoverageNotice title=\{copy\.objectiveUnavailable\}/);
  assert.match(ui, /objectiveAttention\.length>0&&<P6BusinessAlert title=\{copy\.objectiveAttention/);
  assert.match(ui, /executiveObjectiveSourceHref\(orgId,row,scope,true\)[\s\S]*?executiveObjectiveHref\(orgId,scope\.projectId,row\.id,false,scope\.year,true\)/);
  assert.match(ui, /decisionState==='partial'\|\|decisionState==='unavailable'/);
  assert.match(ui, /canReadFinance && financialGroups\.map/);
  assert.match(ui, /pilotageProjectDetailHref\(orgId, row\.id\)/);
  assert.match(ui, /row\.periodCount > 0 \? <Link href=\{executiveMarginSourceHref\(orgId, projectScope\(row\.id\)\)\}/);
  assert.match(ui, /\{copy\.marginSource\}<\/Link> : copy\.noPeriod/);
  assert.match(ui, /money\(row\.margin,row\.currency\)/);
  assert.match(ui, /financeMeasurement\(row\.production, row\.marginState,row\.currency\)/);
  assert.match(ui, /summary\.currencyGap \|\| decisions\.partial\.some\(row => row\.currency === null\)/);
  assert.match(finance, /readFinanceReceivableAlert\(workspace\.finance_alert\)/);
  assert.deepEqual(Object.keys(getPilotageDecisionCopy('EN')),Object.keys(getPilotageDecisionCopy('FR')));
  assert.match(getPilotageDecisionCopy('FR').objectiveUnavailableDetail,/ne peut pas être affirmée/);
  assert.match(getPilotageDecisionCopy('EN').objectiveUnavailableDetail,/cannot be asserted/);
});
