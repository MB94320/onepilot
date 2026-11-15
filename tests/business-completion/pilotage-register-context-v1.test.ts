import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';
import {getPilotageReportsCopy} from '../../src/components/pilotage/pilotageReportsCopy.ts';
import {emptyPilotageRegisterFilters,pilotageRegisterWorkspaceDefaults,pilotageReportTypeFilterValue,readPilotageReportTypeFilter} from '../../src/lib/pilotage/registerContext.ts';
import {pilotageRecordMatchesEndDate} from '../../src/lib/pilotage/registerDateFilter.ts';
import {pilotageReportFinanceReturnHref,pilotageReportFinanceSources} from '../../src/lib/pilotage/reportFinanceSources.ts';
import {matchesColumnFilter} from '../../src/lib/p6-ui/columnFilters.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

test('Pilotage register filters survive reload and preserve the selected record and workspace',()=>{
 const report='99999999-9999-4999-8999-999999999999';
 const initial=new URLSearchParams({
  pilotage_view:'pilotage',pilotage_layout:'table',pilotage_report:report,
  pilotage_search:'Atlas',pilotage_status:'published',pilotage_owner:'PMO',
  pilotage_axis:'performance',pilotage_end:'2026-12-31',
 });
 const reloaded=readWorkspaceQuery(initial,pilotageRegisterWorkspaceDefaults);
 assert.deepEqual({
  search:reloaded.pilotage_search,status:reloaded.pilotage_status,owner:reloaded.pilotage_owner,
  axis:reloaded.pilotage_axis,end:reloaded.pilotage_end,report:reloaded.pilotage_report,
 },{search:'Atlas',status:'published',owner:'PMO',axis:'performance',end:'2026-12-31',report});

 const analysis=new URLSearchParams(mergeWorkspaceQuery(initial,pilotageRegisterWorkspaceDefaults,{pilotage_view:'analyses'}));
 assert.equal(analysis.get('pilotage_report'),report);
 assert.equal(analysis.get('pilotage_search'),'Atlas');
 assert.equal(analysis.get('pilotage_status'),'published');
 assert.equal(analysis.get('pilotage_view'),'analyses');
});

test('reset removes only register filters and keeps exact navigation context',()=>{
 const report='99999999-9999-4999-8999-999999999999';
 const initial=new URLSearchParams({pilotage_project:'11111111-1111-4111-8111-111111111111',pilotage_report:report,
  pilotage_search:'Atlas',pilotage_status:'published',pilotage_owner:'PMO',pilotage_axis:'performance',pilotage_end:'2026-12-31'});
 const reset=new URLSearchParams(mergeWorkspaceQuery(initial,pilotageRegisterWorkspaceDefaults,emptyPilotageRegisterFilters));
 for(const key of Object.keys(emptyPilotageRegisterFilters))assert.equal(reset.has(key),false);
 assert.equal(reset.get('pilotage_report'),report);
 assert.equal(reset.get('pilotage_project'),'11111111-1111-4111-8111-111111111111');
});

test('the active register binds URL filters and does not present them as analysis or alert scope',()=>{
 const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 assert.match(page,/useWorkspaceQuery\(pilotageRegisterWorkspaceDefaults\)/);
 assert.match(page,/const search=workspace\.pilotage_search, status=workspace\.pilotage_status/);
 assert.match(page,/setWorkspace\(emptyPilotageRegisterFilters\)/);
 assert.match(page,/scope: tab === "pilotage" && \(!focus \|\| focusedProject\) && <P6FilterBar/);
 assert.doesNotMatch(page,/const \[search, setSearch\] = useState/);
});

test('the active Reports register restores and applies the canonical type alongside its other filters',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/pilotage/rapports/page.tsx','utf8');
 assert.match(route,/<PilotageModulePage params=\{params\} mode="reports"/);
 const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 const ast=ts.createSourceFile('PilotageModulePage.tsx',page,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const body=ast.statements.filter(ts.isFunctionDeclaration).find(node=>node.name?.text==='PilotageModulePage')?.body;
 const declaration=body?.statements.filter(ts.isVariableStatement).flatMap(node=>[...node.declarationList.declarations]).find(node=>node.name.getText()==='visibleRows');
 assert.ok(declaration?.initializer);
 // Use the active view's predicate, the same source for its cards, table and export.
 const filterRows=new Function('rows','columns','valueFor','locale','mode','effectiveEnd','search','status','owner','axis','reportType','matchesColumnFilter','columnFilters','pilotageRecordMatchesEndDate',`return ${declaration.initializer.getText()}`);
 const reports=[
  {id:'atlas',title:'Atlas margin review',report_type:'finance',owner_name:'PMO',status:'published',period_end:'2026-09-30'},
  {id:'roadmap',title:'Atlas roadmap',report_type:'executive',owner_name:'PMO',status:'published',period_end:'2026-09-30'},
  {id:'later',title:'Atlas later margin review',report_type:'finance',owner_name:'PMO',status:'published',period_end:'2026-11-30'},
  {id:'unissued',title:'Atlas draft margin review',report_type:'finance',owner_name:'PMO',status:'planned',period_end:'2026-09-30'},
 ];
 const project='11111111-1111-4111-8111-111111111111';
 const selectedReport='99999999-9999-4999-8999-999999999999';
 const initial=new URLSearchParams({pilotage_layout:'table',pilotage_search:'Atlas',pilotage_status:'published',pilotage_owner:'PMO',
  pilotage_end:'2026-09-30',pilotage_report:selectedReport,pilotage_project:project});
 const after=mergeWorkspaceQuery(initial,pilotageRegisterWorkspaceDefaults,{pilotage_axis:pilotageReportTypeFilterValue('finance')});
 const reloaded=new URLSearchParams(after);
 const restored=readWorkspaceQuery(reloaded,pilotageRegisterWorkspaceDefaults);
 const type=readPilotageReportTypeFilter(reloaded);
 assert.equal(type,'finance');
 assert.equal(restored.pilotage_report,selectedReport);
 assert.equal(restored.pilotage_project,project);
 assert.equal(restored.pilotage_layout,'table');
 const result=filterRows(reports,['title'],(row:typeof reports[number])=>row.title,'en','reports',restored.pilotage_end,
  restored.pilotage_search,restored.pilotage_status,restored.pilotage_owner,'',type,matchesColumnFilter,{},pilotageRecordMatchesEndDate);
 assert.deepEqual(result.map((row:typeof reports[number])=>row.id),['atlas']);
 assert.equal(readPilotageReportTypeFilter(new URLSearchParams('pilotage_axis=performance')),null);
 assert.equal(readPilotageReportTypeFilter(new URLSearchParams('pilotage_axis=report-type:unrecognised')),null);
 reloaded.append('pilotage_axis','report-type:finance');
 assert.equal(readPilotageReportTypeFilter(reloaded),null);
 assert.equal(getPilotageReportsCopy('FR').filters.reportType,'Type de rapport');
 assert.equal(getPilotageReportsCopy('EN').filters.reportType,'Report type');
 assert.match(page,/mode==='reports'\?'':workspace\.pilotage_axis/);
 assert.match(page,/aria-label=\{reportCopy\.filters\.reportType\} value=\{reportType\?\?''\}/);
 assert.match(page,/<DataExportMenu data=\{visibleRows\}/);
 assert.match(page,/<P6CardGrid className="p-4">\{visibleRows\.map/);
 assert.match(page,/<tbody>\{visibleRows\.map/);
});

test('a report type remains selected through the exact finance period and return',()=>{
 const project='11111111-1111-4111-8111-111111111111';
 const report={id:'22222222-2222-4222-8222-222222222222',period_start:'2026-09-01',period_end:'2026-09-30',source_modules:['finance']};
 const row={id:'33333333-3333-4333-8333-333333333333',project_id:project,period_start:'2026-09-01',period_end:'2026-09-30'};
 const context=new URLSearchParams({pilotage_project:project,pilotage_axis:pilotageReportTypeFilterValue('finance')});
 const [outbound]=pilotageReportFinanceSources('asteria',report,[project],[row],context);
 const financeUrl=new URL(outbound.href,'https://p6one.invalid');
 const href=pilotageReportFinanceReturnHref('asteria',financeUrl.searchParams,row);
 assert.ok(href);
 const returned=new URL(href,'https://p6one.invalid');
 assert.equal(returned.pathname,'/asteria/pilotage/rapports');
 assert.equal(returned.searchParams.get('pilotage_report'),report.id);
 assert.equal(returned.searchParams.get('pilotage_project'),project);
 assert.equal(readPilotageReportTypeFilter(returned.searchParams),'finance');
});
