import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFinanceWorkspace} from '../../src/lib/finance/financeWorkspaceNavigation.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {summarizeFinancePeriods, financeSeriesCoverage, financialMonthAlreadyRegistered, financialPeriodSaveError, financeProjectHref, readFinanceProjectScope, financeReceivable, financeReceivableStatus, financeReceivableAlertMatches,financePeriodNetCash,financeCashOutflowNeedsReconciliation, financeLatestProjectPeriods, financeReceivableAge, summarizeFinanceReceivableAge} from '../../src/lib/business/financePeriods.ts';

test('finance consolidates the supplied scope and keeps the billing and production forecasts separate',()=>{
 const atlas={period_start:'2026-10-01',production_amount:900,actual_cost:900,invoiced_amount:300,collected_amount:50,
  outstanding:250,cash_outflow_amount:125,forecast_production_amount:1000,forecast_invoice_amount:350,invoice_due_date:'2026-11-01'};
 const other={...atlas,period_start:'2026-11-01',outstanding:10,invoice_due_date:'2026-11-11'};
 const all=summarizeFinancePeriods([atlas,other],'2026-11-11');
 const filtered=summarizeFinancePeriods([atlas],'2026-11-11');
 assert.equal(all.totals.outstanding,260);
 assert.equal(filtered.totals.outstanding,250);
 assert.equal(filtered.totals.overdue,250);
 assert.equal(filtered.totals.undated,0);
 assert.equal(filtered.months.length,1);
 assert.equal(filtered.months[0].forecastInvoice,350);
 assert.equal(filtered.months[0].forecastProduction,1000);
 assert.equal(filtered.margin,0);
 assert.equal(filtered.net,-75);
});

test('unknown finance totals, zero and collection exclusions have different meanings',()=>{
 assert.equal(summarizeFinancePeriods([]).totals.outstanding,null);
 const unknown=summarizeFinancePeriods([{period_start:'2026-10-01',collected_amount:0}]);
 assert.equal(unknown.totals.collected,0);
 assert.equal(unknown.net,null);
 const amounts=summarizeFinancePeriods([
  {period_start:'2026-10-01',outstanding:25,collection_status:'due',invoice_due_date:null},
  {period_start:'2026-10-01',outstanding:30,collection_status:'written_off',invoice_reference:'INV-WO-30',invoiced_amount:100,collected_amount:70,comment:'Solde abandonné et attesté',invoice_due_date:'2026-09-01'},
 ],'2026-11-11');
 assert.equal(amounts.totals.undated,25);
 assert.equal(amounts.totals.overdue,0);
});

test('cash balances in cents agree across monthly and total scopes',()=>{
 const rows=[
  {period_start:'2026-10-01',collected_amount:0.10,cash_outflow_amount:0.30},
  {period_start:'2026-10-01',collected_amount:'0.20',cash_outflow_amount:0},
  {period_start:'2026-11-01',collected_amount:0.31,cash_outflow_amount:0.30},
  {period_start:'2026-12-01',collected_amount:0.29,cash_outflow_amount:0.30},
 ];
 const summary=summarizeFinancePeriods(rows);
 assert.equal(summary.totals.collected,0.90);
 assert.equal(summary.totals.outflow,0.90);
 assert.equal(summary.net,0);
 assert.deepEqual(summary.months.map(month=>month.net),[0,0.01,-0.01]);
 const incomplete=summarizeFinancePeriods([...rows,{period_start:'2026-10-01',collected_amount:0,cash_outflow_amount:null}]);
 assert.equal(incomplete.net,null);
 assert.deepEqual(incomplete.months.map(month=>month.net),[null,0.01,-0.01]);
});

test('cash reconciliation detects the historical total plus its full breakdown without replacing the value',()=>{
 const atlas={actual_cost:98000,purchase_amount:61000,expense_amount:37000,cash_outflow_amount:196000,collected_amount:84000};
 assert.equal(financeCashOutflowNeedsReconciliation(atlas),true);
 assert.equal(financeCashOutflowNeedsReconciliation({...atlas,cash_outflow_amount:98000}),false);
 assert.equal(financeCashOutflowNeedsReconciliation({...atlas,purchase_amount:null}),false);
 assert.equal(financePeriodNetCash(atlas),-112000);
 assert.equal(financePeriodNetCash({collected_amount:0.29,cash_outflow_amount:0.30}),-0.01);
 assert.equal(financePeriodNetCash({collected_amount:0,cash_outflow_amount:null}),null);
});

test('finance requires server confirmation and preserves conflicts',()=>{
 assert.equal(financialPeriodSaveError(false,undefined,'new-period'),null);
 assert.match(financialPeriodSaveError(false,'23505',null)??'',/existe déjà/);
 assert.match(financialPeriodSaveError(true,undefined,null)??'',/brouillon est conservé/);
 assert.match(financialPeriodSaveError(true,'42501',null)??'',/droit/);
});


test('a visible legacy period starting mid-month also blocks a second creation',()=>{
 const periods=[{project_id:'atlas',period_start:'2026-10-15'}];
 assert.equal(financialMonthAlreadyRegistered(periods,'atlas','2026-10'),true);
 assert.equal(financialMonthAlreadyRegistered(periods,'atlas','2026-11'),false);
 assert.equal(financialMonthAlreadyRegistered(periods,'another','2026-10'),false);
});

test('Finance regroupe les dates valides sans exclure silencieusement des montants des totaux', () => {
 const report = summarizeFinancePeriods([
  {period_start:'2026-02-15', production_amount:0, actual_cost:10, invoiced_amount:0},
  {period_start:'2026-02-30', production_amount:20, actual_cost:0},
  {period_start:null, production_amount:30, actual_cost:5},
 ]);
 assert.equal(report.undatedPeriodCount,2);
 assert.equal(report.totals.production,50);
 assert.deepEqual(report.months.map(row=>[row.key,row.production,row.costs]),[['2026-02',0,10]]);
 assert.deepEqual(financeSeriesCoverage(report.months,['production','collected']),{hasValues:true,hasGaps:true});
 assert.deepEqual(financeSeriesCoverage(report.months,['collected']),{hasValues:false,hasGaps:true});
 assert.deepEqual(financeSeriesCoverage(report.months,['invoiced']),{hasValues:true,hasGaps:false});
 assert.deepEqual(financeSeriesCoverage([],['invoiced']),{hasValues:false,hasGaps:false});
});

test('Finance project scope persists without widening invalid or ambiguous requests',()=>{
 const id='C2900000-0000-4000-8000-000000000001';
 const href=financeProjectHref('qa demo',id);
 assert.equal(href,'/qa%20demo/finance?finance_project='+id.toLowerCase());
 assert.equal(financeProjectHref('qa demo','not-a-project'),null);
 const search=new URL(href!, 'http://localhost').searchParams;
 assert.deepEqual(readFinanceProjectScope(search),{id:id.toLowerCase()});
 assert.equal(readFinanceProjectScope(new URLSearchParams()),null);
 for(const value of ['finance_project=', 'finance_project=wrong', 'finance_project='+id+'&finance_project='+id]){
  assert.deepEqual(readFinanceProjectScope(new URLSearchParams(value)),{id:null});
 }
});

test('recouvrement exclut seulement les clôtures encaissées ou irrécouvrables attestées', () => {
 const period_start = '2026-11-01';
 const writtenOff = {period_start, outstanding_amount:300, collection_status:'written_off', invoice_reference:'INV-WO',invoiced_amount:500,collected_amount:200,comment:'Client liquidé',invoice_due_date:'2026-11-01'};
 const collected = {period_start, outstanding_amount:50, collection_status:'collected', invoice_reference:'INV-OK',invoiced_amount:100,collected_amount:100,invoice_due_date:null};
 const unsupportedCollected = {period_start, outstanding_amount:50, collection_status:'collected', invoice_reference:'INV-GAP',invoiced_amount:100,collected_amount:50,invoice_due_date:null};
 const open = {period_start, invoiced_amount:220, collected_amount:100, collection_status:'disputed', invoice_due_date:'2026-11-10'};
 assert.equal(financeReceivable(writtenOff).outstanding,0);
 assert.equal(financeReceivable(collected).outstanding,0);
 assert.equal(financeReceivable(unsupportedCollected).outstanding,50);
 assert.equal(financeReceivable(open).outstanding,120);
 const result = summarizeFinancePeriods([writtenOff,collected,unsupportedCollected,open],'2026-11-11');
 assert.equal(result.totals.outstanding,170);
 assert.equal(result.totals.overdue,120);
 assert.equal(result.totals.undated,50);
 assert.equal(result.months[0].outstanding,170);
});

test('recouvrement distingue les dates invalides, le jour d’échéance, le montant nul et le montant inconnu', () => {
 const period_start = '2026-11-01';
 const invalidDate = {period_start,outstanding_amount:75,invoice_due_date:'2026-02-30'};
 const dueToday = {period_start,outstanding_amount:20,invoice_due_date:'2026-11-11'};
 assert.equal(financeReceivable(invalidDate).dueDate,null);
 const known = summarizeFinancePeriods([invalidDate,dueToday],'2026-11-11');
 assert.equal(known.totals.outstanding,95);
 assert.equal(known.totals.overdue,0);
 assert.equal(known.totals.undated,75);
 assert.equal(financeReceivable({invoiced_amount:0,collected_amount:0}).outstanding,0);
 assert.equal(financeReceivable({invoiced_amount:10,collected_amount:null}).outstanding,null);
 const incomplete = summarizeFinancePeriods([invalidDate,{period_start,invoice_due_date:'2026-11-01'}],'2026-11-11');
 assert.equal(incomplete.totals.outstanding,null);
 assert.equal(incomplete.totals.overdue,null);
 assert.equal(incomplete.totals.undated,75);
});

test('un solde Atlas de 28 000 sans date est sans échéance dans le détail et le recouvrement',()=>{
 const today='2026-11-13';
 const atlas={period_start:'2026-11-01',outstanding_amount:28000,invoice_due_date:null,collection_status:'not_due'};
 const receivable=financeReceivable(atlas);
 assert.deepEqual(financeReceivableStatus(receivable,atlas.collection_status,today),{status:'undated',dueState:'undated'});
 assert.equal(financeReceivableAlertMatches(receivable,'undated',today),true);
 assert.equal(financeReceivableAlertMatches(receivable,'overdue',today),false);
 const report=summarizeFinancePeriods([atlas],today);
 assert.equal(report.totals.undated,28000);
 assert.equal(report.totals.overdue,0);
 assert.equal(report.months[0].undated,28000);
});

test('statut de workflow et échéance sont indépendants et la borne du jour est explicite',()=>{
 const today='2026-11-13';
 for(const [dueDate,expected] of [[null,'undated'],['2026-02-30','undated'],['2026-11-12','overdue'],[today,'due_today'],['2026-11-14','not_due']] as const){
  const value=financeReceivable({outstanding_amount:100,invoice_due_date:dueDate});
  assert.deepEqual(financeReceivableStatus(value,'due',today),{status:expected,dueState:expected});
 }
 for(const state of ['disputed','promise_received','reminded'] as const){
  assert.deepEqual(financeReceivableStatus({outstanding:100,dueDate:null},state,today),{status:state,dueState:'undated'});
 }
 for(const state of ['collected','written_off'] as const){
  const value=financeReceivable({outstanding_amount:100,collection_status:state});
  assert.deepEqual(financeReceivableStatus(value,state,today),{status:'unknown_balance',dueState:'unknown_balance'});
 }
 assert.equal(financeReceivableStatus({outstanding:0,dueDate:null},'not_due',today).status,'no_balance');
 assert.equal(financeReceivableStatus({outstanding:null,dueDate:null},'not_due',today).status,'unknown_balance');
});

test('ageing preserves due-today and overdue boundaries plus unknown balances', () => {
 const today='2026-11-30';
 const invoice=(invoice_due_date:string|null,outstanding=1)=>({invoice_due_date,outstanding});
 assert.equal(financeReceivableAge(invoice(today),today),'current');
 assert.equal(financeReceivableAge(invoice('2026-10-31'),today),'1-30');
 assert.equal(financeReceivableAge(invoice('2026-10-30'),today),'31-60');
 assert.equal(financeReceivableAge(invoice('2026-10-01'),today),'31-60');
 assert.equal(financeReceivableAge(invoice('2026-09-30'),today),'61-90');
 assert.equal(financeReceivableAge(invoice('2026-09-01'),today),'61-90');
 assert.equal(financeReceivableAge(invoice('2026-08-31'),today),'91-plus');
 assert.equal(financeReceivableAge(invoice(null),today),'undated');
 const summary=summarizeFinanceReceivableAge([
  invoice('2026-10-31',0.1),invoice('2026-10-31',0.2),invoice(null,5),
  invoice(today,0),{invoice_due_date:'2026-08-31'},
 ],today);
 assert.equal(summary.unavailableCount,1);
 assert.deepEqual(summary.bands.find(band=>band.band==='1-30'),{band:'1-30',count:2,amount:0.3});
 assert.deepEqual(summary.bands.find(band=>band.band==='91-plus'),{band:'91-plus',count:0,amount:null});
});

test('reference budgets use a single latest valid snapshot per project', () => {
 const early={project_id:'first',period_start:'2026-09-01',baseline:100};
 const newer={project_id:'FIRST',period_start:'2026-10-01',baseline:200};
 const other={project_id:'second',period_start:'2026-08-01',baseline:50};
 const result=financeLatestProjectPeriods([newer,early,other,{project_id:'third',period_start:'2026-02-30',baseline:400}]);
 assert.deepEqual(result.periods,[newer,other]);
 assert.equal(result.excludedPeriodCount,1);
});

test('Finance keeps historical links while separating sections from presentation',()=>{
 const defaults={finance_section:'',finance_view:'',finance_layout:'table',finance_year:''};
 const legacy=new URLSearchParams('finance_view=forecast&finance_layout=cards&finance_year=2026');
 const read=(mode:string,query:URLSearchParams)=>readFinanceWorkspace(mode,readWorkspaceQuery(query,defaults));

 assert.deepEqual(read('overview',legacy),{section:'forecast',presentation:'summary'});
 assert.deepEqual(read('margins',legacy),{section:'forecast',presentation:'summary'});
 assert.deepEqual(read('billing',legacy),{section:'operations',presentation:'pilotage'});
 assert.deepEqual(read('collections',new URLSearchParams('finance_view=aging')),{section:'aging',presentation:'summary'});
 assert.deepEqual(read('overview',new URLSearchParams('finance_view=alerts')),{section:'operations',presentation:'alerts'});

 const chart=new URLSearchParams(mergeWorkspaceQuery(legacy,defaults,{finance_section:'forecast',finance_view:'analyses'}));
 assert.deepEqual(read('overview',chart),{section:'forecast',presentation:'analyses'});
 const register=new URLSearchParams(mergeWorkspaceQuery(chart,defaults,{finance_view:'pilotage'}));
 assert.deepEqual(read('overview',register),{section:'forecast',presentation:'pilotage'});
 assert.equal(register.get('finance_layout'),'cards');
 assert.equal(register.get('finance_year'),'2026');
 assert.deepEqual(read('collections',new URLSearchParams('finance_section=aging&finance_view=alerts')),{section:'aging',presentation:'summary'});
});
