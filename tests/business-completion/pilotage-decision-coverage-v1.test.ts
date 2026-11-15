import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import type {P6DataTable} from '../../src/components/p6/P6DataTable.tsx';
import {getPilotageDecisionCopy} from '../../src/components/pilotage/pilotageDecisionCopy.ts';
import {getPilotageExecutiveCopy} from '../../src/components/pilotage/pilotageExecutiveCopy.ts';
import {matchesColumnFilter} from '../../src/lib/p6-ui/columnFilters.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {mergeWorkspaceQuery,readWorkspaceColumnFilters} from '../../src/lib/p6-ui/workspaceQuery.ts';
import * as decisionCoverage from '../../src/lib/pilotage/decisionCoverage.ts';
import * as dashboard from '../../src/lib/pilotage/executiveDashboard.ts';
import * as executiveSignals from '../../src/lib/pilotage/executiveSignals.ts';
import * as projectScope from '../../src/lib/pilotage/projectScope.ts';

const {pilotageDecisionCoverage,pilotageDecisionState} = decisionCoverage;

test('decision coverage counts every visible project once without turning gaps into measured totals',()=>{
 const coverage=pilotageDecisionCoverage([
  {marginState:'complete',billingState:'complete',receivableState:'complete',reconciliationState:'complete'},
  {marginState:'empty',billingState:'empty',receivableState:'empty',reconciliationState:'empty'},
  {marginState:'partial',billingState:'complete',receivableState:'complete',reconciliationState:'complete'},
  {marginState:'complete',billingState:'partial',receivableState:'complete',reconciliationState:'complete'},
  {marginState:'complete',billingState:'complete',receivableState:'partial',reconciliationState:'complete'},
  {marginState:'complete',billingState:'complete',receivableState:'complete',reconciliationState:'partial'},
  {marginState:'unavailable',billingState:'unavailable',receivableState:'unavailable',reconciliationState:'unavailable'},
  {marginState:'denied',billingState:'denied',receivableState:'denied',reconciliationState:'denied'},
 ]);
 assert.deepEqual(coverage,{total:8,measured:1,empty:1,partial:4,unavailable:2});
 assert.equal(coverage.measured+coverage.empty+coverage.partial+coverage.unavailable,coverage.total);
});

test('decision state never treats no project or a project without periods as a verified absence of alerts',()=>{
 const none=pilotageDecisionCoverage([]);
 assert.equal(pilotageDecisionState(0,'complete',false,none),'empty');
 assert.equal(pilotageDecisionState(null,'complete',false,none),'unavailable');
 assert.equal(pilotageDecisionState(1,'unavailable',false,none),'unavailable');
 const withoutPeriod=pilotageDecisionCoverage([{marginState:'empty',billingState:'empty',receivableState:'empty',reconciliationState:'empty'}]);
 assert.equal(pilotageDecisionState(1,'complete',false,withoutPeriod),'partial');
 const measured=pilotageDecisionCoverage([{marginState:'complete',billingState:'complete',receivableState:'complete',reconciliationState:'complete'}]);
 assert.equal(pilotageDecisionState(1,'complete',false,measured),'complete');
 assert.equal(pilotageDecisionState(1,'complete',true,measured),'partial');
 assert.equal(pilotageDecisionState(2,'complete',false,measured),'partial');
});

test('the cockpit partial notice exposes the real project coverage in FR and EN',()=>{
 const source=readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
 assert.match(source,/const coverage = pilotageDecisionCoverage\(summary\.projectFinance\)/);
 assert.match(source,/pilotageDecisionState\(summary\.portfolio,financeState,[\s\S]*?summary\.currencyGap \|\| \(summary\.unmatchedPeriodCount \?\? 0\) > 0,coverage\)/);
 assert.match(source,/decisionState==='empty'&&<P6EmptyState title=\{copy\.noPortfolio\}/);
 assert.match(source,/summary\.portfolio > 0 && canReadFinance/);
 assert.match(source,/copy\.coverageCounts\(coverage\.measured,coverage\.empty,coverage\.partial,coverage\.unavailable\)/);
 assert.equal(getPilotageDecisionCopy('FR').coverageCounts(1,2,3,4),'1 projet(s) mesuré(s) · 2 sans période · 3 partiel(s) · 4 indisponible(s).');
 assert.equal(getPilotageDecisionCopy('EN').coverageCounts(1,2,3,4),'1 measured project(s) · 2 without a period · 3 partial · 4 unavailable.');
 assert.equal(getPilotageDecisionCopy('FR').noPortfolio,'Aucun projet dans le périmètre');
 assert.equal(getPilotageDecisionCopy('EN').noPortfolio,'No project in scope');
});

type FinanceRow=ReturnType<typeof dashboard.executiveDashboard>['projectFinance'][number];
type TableProps=React.ComponentProps<typeof P6DataTable<FinanceRow>>;

test('cockpit reconciliation renders localized coverage and restores an exact year and table filter after reload',()=>{
 const file='src/components/pilotage/PilotageDecisionWorkspace.tsx';
 const javascript=ts.transpileModule(readFileSync(file,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
 }).outputText;
 const capture:{table?:TableProps}={};
 const Block=({title,children}:{title:string;children:React.ReactNode})=>React.createElement('section',{'aria-label':title},children);
 const Pass=({children}:{children:React.ReactNode})=>children;
 const modules:Record<string,unknown>={
  'next/link':{default:'a'},
  '@/components/golden/GoldenPage':{GoldenBlock:Block},
  '@/components/p6/P6BusinessAlert':{P6BusinessAlert:()=>null},
  '@/components/p6/P6Primitives':{P6CoverageNotice:Block,P6EmptyState:()=>null,P6SemanticBadge:({label}:{label:string})=>label},
  '@/components/p6/P6DataTable':{P6DataTable:(props:TableProps)=>{capture.table=props;return null;}},
  '@/components/p6/P6ExportPolicy':{P6ExportPolicyProvider:Pass},
  '@/lib/p6-ui/formatters':formatters,
  '@/lib/pilotage/executiveDashboard':dashboard,
  '@/lib/pilotage/executiveSignals':executiveSignals,
  '@/lib/pilotage/projectScope':projectScope,
  '@/lib/pilotage/decisionCoverage':decisionCoverage,
  './pilotageDecisionCopy':{getPilotageDecisionCopy},
  './pilotageExecutiveCopy':{getPilotageExecutiveCopy},
 };
 const exports:Record<string,unknown>={};
 const require=createRequire(import.meta.url);
 new Function('require','exports',javascript)((id:string)=>modules[id]??require(id),exports);
 const Workspace=exports.PilotageDecisionWorkspace as typeof import('../../src/components/pilotage/PilotageDecisionWorkspace.tsx').PilotageDecisionWorkspace;
 const partial='11111111-1111-4111-8111-111111111111';
 const empty='22222222-2222-4222-8222-222222222222';
 const projects:dashboard.ExecutiveRead<dashboard.ExecutiveProject>={state:'complete',rows:[
  {id:partial,name:'Atlas',code:'ATL',status:'in_progress',currency:'EUR',project_manager_name:null},
  {id:empty,name:'Boreal',code:'BOR',status:'planned',currency:null,project_manager_name:null},
 ]};
 const periods:dashboard.ExecutiveRead<dashboard.ExecutivePeriod>={state:'complete',rows:[
  {project_id:partial,period_start:'2026-02-01',production_amount:100,actual_cost:30},
  {project_id:empty,period_start:'2025-12-01',production_amount:400,actual_cost:40},
 ]};
 const before=new URLSearchParams('pilotage_year=2026');
 const scope=dashboard.readExecutiveScope({pilotage_year:before.get('pilotage_year')??undefined});
 const summary=dashboard.executiveDashboard(projects,periods,scope,'2026-04-01');
 assert.deepEqual(pilotageDecisionCoverage(summary.projectFinance),{total:2,measured:0,empty:1,partial:1,unavailable:0});
 const render=(language:string,canReadFinance:boolean)=>{
  delete capture.table;
  const readOnly=async()=>{};
  const html=renderToStaticMarkup(React.createElement(Workspace,{orgId:'asteria',scope,summary,financeState:'complete',
   objectives:{state:'complete',measurementState:'complete',rows:[]},canReadFinance,canWriteObjectives:false,
   language,exportPolicy:{allowed:false,authorize:readOnly,copy:{allowed:true,authorize:readOnly}},
  }));
  return {html,table:capture.table as TableProps|undefined};
 };
 for(const [language,label,state] of [['FR','Couverture des mesures','Partiel'],['EN','Measurement coverage','Partial']]){
  const {html,table}=render(language,true);
  assert.ok(table);
  assert.match(html,language==='FR'?/1 sans période · 1 partiel/:/1 without a period · 1 partial/);
  assert.equal(table.selectablePageSize,true);
  assert.equal(table.canCopy,true);
  assert.equal(table.canExport,false);
  const column=table.columns.find(column=>column.key==='coverage');
  assert.ok(column?.filter);
  assert.equal(column.label,label);
  assert.equal(column.filter.options?.find(option=>option.value==='partial')?.label,state);
  const filtersKey=`table.${table.contextKey}.filters`;
  const query=new URLSearchParams(mergeWorkspaceQuery(before,{filters:''},{filters:JSON.stringify({coverage:{values:['partial']}})},{filters:filtersKey}));
  const selection=readWorkspaceColumnFilters(query.get(filtersKey)??'',table.columns.filter(column=>column.filter).map(column=>column.key));
  assert.equal(query.get('pilotage_year'),'2026');
  const filtered=table.rows.filter(row=>matchesColumnFilter(column.value(row),column.filter!,selection.coverage));
  assert.deepEqual(filtered.map(row=>row.id),[partial]);
  assert.equal(renderToStaticMarkup(column.render!(filtered[0])),state);
  const exportedCoverage=table.exportConfig?.columns?.find(column=>column.key==='coverage');
  assert.ok(exportedCoverage);
  assert.equal(exportedCoverage.value(filtered[0]),state);
 }
 const denied=render('EN',false);
 assert.equal(denied.table,undefined);
 assert.doesNotMatch(denied.html,/Reconciliation by project/);
});
