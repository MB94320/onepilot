import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getPilotageReportsCopy} from '../../src/components/pilotage/pilotageReportsCopy.ts';
import {pilotageReportFinanceReturnHref,pilotageReportFinanceSourceCoverage,pilotageReportFinanceSources,pilotageReportUsesFinance} from '../../src/lib/pilotage/reportFinanceSources.ts';

const project='11111111-1111-4111-8111-111111111111';
const otherProject='22222222-2222-4222-8222-222222222222';
const outsideProject='33333333-3333-4333-8333-333333333333';
const january='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const february='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const otherJanuary='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const reportId='99999999-9999-4999-8999-999999999999';

function datedProvenance(reportStart:string,reportEnd:string,periodStart:string,periodEnd:string){
 return new URLSearchParams({
  pilotage_report_start:reportStart,pilotage_report_end:reportEnd,
  pilotage_finance_start:periodStart,pilotage_finance_end:periodEnd,
 }).toString();
}

test('report source links keep the exact linked project and overlapping financial record',()=>{
 const sources=pilotageReportFinanceSources('asteria',
  {id:reportId,period_start:'2026-01-15',period_end:'2026-02-15',source_modules:['projects','finance']},[project,otherProject],[
   {id:january,project_id:project,period_start:'2026-01-01',period_end:'2026-01-31'},
   {id:february,project_id:project,period_start:'2026-02-01',period_end:'2026-02-28'},
   {id:otherJanuary,project_id:otherProject,period_start:'2026-01-01',period_end:'2026-01-31'},
   {id:'ffffffff-ffff-4fff-8fff-ffffffffffff',project_id:project,period_start:'2026-01-01',period_end:'2026-01-31',archived_at:'2026-02-01T00:00:00Z'},
   {id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',project_id:project,period_start:'2026-03-01',period_end:'2026-03-31'},
   {id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',project_id:outsideProject,period_start:'2026-01-01',period_end:'2026-01-31'},
  ]);
 assert.deepEqual(sources.map(source=>source.id),[january,otherJanuary,february]);
 for(const source of sources){
  const url=new URL(source.href,'http://localhost');
  assert.equal(url.pathname,'/asteria/finance/marges');
  assert.equal(url.searchParams.get('finance_project'),source.projectId);
  assert.equal(url.searchParams.get('finance_period'),source.id);
  assert.equal(url.searchParams.get('finance_record'),source.id);
  assert.equal(url.searchParams.get('finance_year'),'2026');
  assert.equal(url.searchParams.get('finance_report_origin'),reportId);
  assert.equal(url.searchParams.get('finance_report_project'),source.projectId);
  const provenance=new URLSearchParams(url.searchParams.get('finance_report_filters')??'');
  assert.equal(provenance.get('pilotage_report_start'),'2026-01-15');
  assert.equal(provenance.get('pilotage_report_end'),'2026-02-15');
  assert.equal(provenance.get('pilotage_finance_start'),source.periodStart);
  assert.equal(provenance.get('pilotage_finance_end'),source.periodEnd);
 }
});

test('Finance returns only from an exact selected period to the persisted project report',()=>{
 const search=new URLSearchParams({
  finance_period:january,finance_record:january,finance_report_origin:reportId,finance_report_project:project,
  finance_report_filters:datedProvenance('2026-01-01','2026-01-31','2026-01-01','2026-01-31'),
 });
 const selected={id:january,project_id:project,period_start:'2026-01-01',period_end:'2026-01-31'};
 assert.equal(pilotageReportFinanceReturnHref('asteria',search,selected),
  `/asteria/pilotage/rapports?pilotage_project=${project}&pilotage_report=${reportId}`);
 assert.equal(pilotageReportFinanceReturnHref('asteria',search,{...selected,id:february}),null);
 assert.equal(pilotageReportFinanceReturnHref('asteria',search,{...selected,project_id:otherProject}),null);
 assert.equal(pilotageReportFinanceReturnHref('asteria',search,{...selected,period_start:'2026-02-01',period_end:'2026-02-28'}),null);
 search.delete('finance_report_filters');
 assert.equal(pilotageReportFinanceReturnHref('asteria',search,selected),null);
 search.set('finance_report_filters',datedProvenance('2026-01-01','2026-01-31','2026-01-01','2026-01-31'));
 search.append('finance_report_filters',datedProvenance('2026-01-01','2026-01-31','2026-01-01','2026-01-31'));
 assert.equal(pilotageReportFinanceReturnHref('asteria',search,selected),null);
 search.delete('finance_report_filters');
 search.set('finance_report_filters',datedProvenance('2026-02-01','2026-02-28','2026-01-01','2026-01-31'));
 assert.equal(pilotageReportFinanceReturnHref('asteria',search,selected),null);
 search.set('finance_report_filters',datedProvenance('2026-01-01','2026-01-31','2026-01-01','2026-01-31'));
 search.append('finance_report_origin',reportId);
 assert.equal(pilotageReportFinanceReturnHref('asteria',search,selected),null);
});

test('Finance round trip restores only the validated report register context',()=>{
 const context=new URLSearchParams({
  pilotage_search:'margin review',pilotage_owner:'Finance',pilotage_axis:'Profitability',
  pilotage_end:'2026-02-28',pilotage_layout:'table',pilotage_view:'alerts',pilotage_project:project,
  returnTo:'/admin',
 });
 context.append('pilotage_status','draft');
 context.append('pilotage_status','published');
 const sources=pilotageReportFinanceSources('asteria',
  {id:reportId,period_start:'2026-01-01',period_end:'2026-01-31',source_modules:['finance']},[project],[
   {id:january,project_id:project,period_start:'2026-01-01',period_end:'2026-01-31'},
  ],context);
 assert.equal(sources.length,1);
 const outbound=new URL(sources[0].href,'http://localhost');
 const filters=new URLSearchParams(outbound.searchParams.get('finance_report_filters')??'');
 assert.equal(filters.get('pilotage_search'),'margin review');
 assert.equal(filters.get('pilotage_owner'),'Finance');
 assert.equal(filters.get('pilotage_axis'),'Profitability');
 assert.equal(filters.get('pilotage_end'),'2026-02-28');
 assert.equal(filters.get('pilotage_layout'),'table');
 assert.equal(filters.get('pilotage_view'),'alerts');
 assert.equal(filters.get('pilotage_project'),project);
 assert.equal(filters.has('pilotage_status'),false);
 assert.equal(filters.has('returnTo'),false);

 const selected={id:january,project_id:project,period_start:'2026-01-01',period_end:'2026-01-31'};
 const returned=new URL(pilotageReportFinanceReturnHref('asteria',outbound.searchParams,selected)!,'http://localhost');
 assert.equal(returned.searchParams.get('pilotage_report'),reportId);
 assert.equal(returned.searchParams.get('pilotage_project'),project);
 assert.equal(returned.searchParams.get('pilotage_search'),'margin review');
 assert.equal(returned.searchParams.get('pilotage_owner'),'Finance');
 assert.equal(returned.searchParams.get('pilotage_axis'),'Profitability');
 assert.equal(returned.searchParams.get('pilotage_end'),'2026-02-28');
 assert.equal(returned.searchParams.get('pilotage_layout'),'table');
 assert.equal(returned.searchParams.get('pilotage_view'),'alerts');
 assert.equal(returned.searchParams.has('returnTo'),false);

 filters.set('pilotage_project',otherProject);
 outbound.searchParams.set('finance_report_filters',filters.toString());
 const mismatchedScope=new URL(pilotageReportFinanceReturnHref('asteria',outbound.searchParams,selected)!,'http://localhost');
 assert.equal(mismatchedScope.searchParams.get('pilotage_project'),project);
 outbound.searchParams.append('finance_report_filters',filters.toString());
 assert.equal(pilotageReportFinanceReturnHref('asteria',outbound.searchParams,selected),null);

 const unsupported=new URLSearchParams(context);
 unsupported.set('pilotage_view','analyses');
 const unsupportedSource=pilotageReportFinanceSources('asteria',
  {id:reportId,period_start:'2026-01-01',period_end:'2026-01-31',source_modules:['finance']},[project],[
   {id:january,project_id:project,period_start:'2026-01-01',period_end:'2026-01-31'},
  ],unsupported);
 assert.equal(unsupportedSource.length,1);
 const unsupportedFilters=new URLSearchParams(new URL(unsupportedSource[0].href,'http://localhost').searchParams.get('finance_report_filters')??'');
 assert.equal(unsupportedFilters.has('pilotage_view'),false);
 const repeatedView=new URLSearchParams(context);
 repeatedView.append('pilotage_view','alerts');
 const repeatedSource=pilotageReportFinanceSources('asteria',
  {id:reportId,period_start:'2026-01-01',period_end:'2026-01-31',source_modules:['finance']},[project],[
   {id:january,project_id:project,period_start:'2026-01-01',period_end:'2026-01-31'},
  ],repeatedView);
 assert.equal(repeatedSource.length,1);
 const repeatedFilters=new URLSearchParams(new URL(repeatedSource[0].href,'http://localhost').searchParams.get('finance_report_filters')??'');
 assert.equal(repeatedFilters.has('pilotage_view'),false);
});

test('invalid report periods, malformed records and unrelated projects never produce inferred links',()=>{
 const validRow={id:january,project_id:project,period_start:'2026-01-01',period_end:'2026-01-31'};
 const report={period_start:'2026-01-01',period_end:'2026-01-31',source_modules:['finance']};
 assert.equal(pilotageReportUsesFinance(report),true);
 assert.equal(pilotageReportUsesFinance({...report,source_modules:['projects']}),false);
 assert.deepEqual(pilotageReportFinanceSources('asteria',{...report,period_start:'bad'},[project],[validRow]),[]);
 assert.deepEqual(pilotageReportFinanceSources('asteria',report,['not-a-project'],[validRow]),[]);
 assert.deepEqual(pilotageReportFinanceSources('asteria',report,[project],[
  {...validRow,id:'not-a-period'},
  {...validRow,period_end:'not-a-date'},
 ]),[]);
 assert.deepEqual(pilotageReportFinanceSources('asteria',{...report,source_modules:['projects']},[project],[validRow]),[]);
});

test('Finance provenance distinguishes missing scope, invalid periods, incomplete reads and empty overlap',()=>{
 const report={id:reportId,period_start:'2026-01-01',period_end:'2026-01-31',source_modules:['finance']};
 const period={id:january,project_id:project,period_start:'2026-01-01',period_end:'2026-01-31'};
 assert.equal(pilotageReportFinanceSourceCoverage('asteria',{...report,source_modules:['projects']},[project],[period],true).state,'not_declared');
 assert.equal(pilotageReportFinanceSourceCoverage('asteria',report,[project],[period],false).state,'unavailable');
 assert.equal(pilotageReportFinanceSourceCoverage('asteria',report,[],[period],true).state,'missing_project');
 assert.equal(pilotageReportFinanceSourceCoverage('asteria',{...report,period_end:'bad'},[project],[period],true).state,'invalid_period');
 assert.equal(pilotageReportFinanceSourceCoverage('asteria',report,[project],[],true).state,'empty');
 const available=pilotageReportFinanceSourceCoverage('asteria',report,[project],[period],true);
 assert.equal(available.state,'available');
 assert.deepEqual(available.items.map(item=>item.id),[january]);
});

test('the report drawer distinguishes Finance permission, coverage and empty overlap in both locales',()=>{
 const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 assert.match(page,/allowedModules\.includes\('finance'\)/);
 assert.match(page,/if\(!financeAllowed\)\{unavailableSources\.push\(financialPeriodSource\);return Promise\.resolve/);
 assert.match(page,/const pilotageEntitlementKey=\[\.\.\.allowedModules\]\.sort\(\)\.join\('\|'\)\|\|'none'/);
 assert.match(page,/"entitlements",pilotageEntitlementKey,"finance-authority", allowedFinanceOrganizationId\?\?"denied"/);
 assert.match(page,/read\(financialPeriodSource,\{archived:true,order:'period_start',projectId\}\)/);
 assert.match(page,/pilotageReportFinanceSourceCoverage\(orgId,selectedInScope,selectedProjects\.map\(project=>project\.id\),data\?\.financials\?\?\[\],financialSource==='complete',searchParams\)/);
 assert.match(page,/selectedReportFinanceCoverage\.state==='missing_project'/);
 assert.match(page,/selectedReportFinanceCoverage\.state==='invalid_period'/);
 assert.match(page,/selectedReportFinanceCoverage\.state==='empty'/);
 assert.match(page,/source\.href/);
 for(const language of ['FR','EN'] as const){
  const detail=getPilotageReportsCopy(language).detail;
  assert.ok(detail.financeSources&&detail.financeSourceAction&&detail.financeDenied&&detail.financeUnavailable&&detail.financeMissingProject&&detail.financeInvalidPeriod&&detail.financeEmpty);
 }
});

test('Finance mounts the authorized reverse link only for the selected margin record',()=>{
 const finance=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(finance,/reportReturnHref=mode==='margins'&&selected\?\.kind==='period'/);
 assert.match(finance,/activeFinanceScope&&allowedModules\.includes\('projects'\)&&allowedModules\.includes\('pilotage'\)/);
 assert.match(finance,/pilotageReportFinanceReturnHref\(orgId,searchParams,selected.period\)/);
 assert.match(finance,/href=\{reportReturnHref\} prefetch=\{false\}/);
});
