import {pilotageAlertCoverage,pilotageSourceCountComplete,pilotageSourceMetric,pilotageSourceState} from '../../src/lib/pilotage/sourceCoverage.ts';
import {deliveryIsOverdue} from '../../src/lib/business/deliveryDate.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {financialMarginRate} from '../../src/lib/business/financialMargin.ts';
import {pilotageFinancialSummary} from '../../src/lib/pilotage/financialSummary.ts';
import {summarizeFinancePeriods} from '../../src/lib/business/financePeriods.ts';

test('Pilotage exposes a 0 percent margin only when a complete production equals its cost',()=>{
 const row={period_start:'2026-10-01',production_amount:100,actual_cost:100};
 const unavailable=pilotageFinancialSummary([row],'unavailable');
 const partial=pilotageFinancialSummary([row],'partial');
 const empty=pilotageFinancialSummary([],'complete');
 assert.deepEqual([unavailable.status,partial.status,empty.status],['unavailable','partial','empty']);
 for(const summary of [unavailable,partial,empty]) {
  assert.deepEqual([summary.production,summary.cost,summary.margin,summary.months],[null,null,null,[]]);
 }
 const zeroProduction=pilotageFinancialSummary([{...row,production_amount:0}],'complete');
 assert.deepEqual([zeroProduction.production,zeroProduction.cost,zeroProduction.margin],[0,100,null]);
 const breakEven=pilotageFinancialSummary([row],'complete');
 assert.deepEqual([breakEven.production,breakEven.cost,breakEven.margin],[100,100,0]);
 assert.equal(pilotageFinancialSummary([{...row,actual_cost:75}],'complete').margin,25);
});

test('Pilotage and Finance share the same monthly periods and preserve missing measures independently',()=>{
 const rows=[
  {period_start:'2026-10-01',production_amount:100,actual_cost:90,invoiced_amount:0,collected_amount:0},
  {period_start:'2026-10-12',production_amount:0,actual_cost:'',invoiced_amount:null,collected_amount:0},
  {period_start:'2026-11-01',production_amount:20,actual_cost:10,invoiced_amount:10,collected_amount:0},
 ];
 const finance=summarizeFinancePeriods(rows);
 const pilotage=pilotageFinancialSummary(rows,'complete');
 assert.deepEqual(pilotage.months,finance.months);
 assert.deepEqual([pilotage.production,pilotage.cost,pilotage.margin],[120,null,null]);
 assert.deepEqual(pilotage.months.map(row=>[row.key,row.costs,row.invoiced,row.collected]),[
  ['2026-10',null,null,0],['2026-11',10,10,0],
 ]);
});

test('Finance ignores historical zero ratios without production and keeps genuine reported zero',()=>{
 assert.equal(financialMarginRate(0,50,0),null);
 assert.equal(financialMarginRate(100,100,0),0);
 assert.equal(financialMarginRate(null,50,0),null);
 assert.equal(financialMarginRate(100,75),25);
 assert.equal(financialMarginRate(100,null),null);
});

test('Pilotage ne compte que les livrables ouverts et échus avec date connue',()=>{
 const today='2026-11-11';
 assert.equal(deliveryIsOverdue({planned_date:null,status:'planned'},today),false);
 assert.equal(deliveryIsOverdue({planned_date:'2026-10-31',status:'planned'},today),true);
 assert.equal(deliveryIsOverdue({planned_date:'2026-10-31',replanned_date:today,status:'planned'},today),false);
 assert.equal(deliveryIsOverdue({planned_date:'2026-10-31',actual_date:'2026-11-01',status:'planned'},today),false);
 assert.equal(deliveryIsOverdue({planned_date:'2026-10-31',status:'DELIVERED'},today),false);
});

test('Pilotage distingue un zéro confirmé et une lecture tronquée ou indisponible',()=>{
 assert.equal(pilotageSourceCountComplete(0,0),true);
 assert.equal(pilotageSourceCountComplete(1501,1000),false);
 assert.equal(pilotageSourceCountComplete(null,0),false);
 assert.deepEqual(pilotageAlertCoverage({unavailableSources:['risks'],cappedSources:['deliveries']},['actions','risks','deliveries']),{complete:false,missing:['risks','deliveries']});
 assert.equal(pilotageAlertCoverage({unavailableSources:[],cappedSources:[]},['risks']).complete,true);
});

test("un plafond PostgREST ne transforme pas mille lignes lues en total certifié", () => {
 assert.equal(pilotageSourceCountComplete(1248,1000),false);
 assert.equal(pilotageSourceCountComplete(1000,1000),true);
 const sources={unavailableSources:["audit"],cappedSources:["projects","reports"]};
 assert.equal(pilotageSourceState(sources,["projects"]),"partial");
 assert.equal(pilotageSourceState(sources,["reports","audit"]),"unavailable");
 assert.equal(pilotageSourceState(sources,["objectives"]),"complete");
 assert.equal(pilotageSourceState(undefined,["objectives"]),"unavailable");
});

test("un indicateur Pilotage conserve le zéro confirmé et ne calcule pas un sous-ensemble", () => {
 const rows=[{status:"cancelled"},{status:"completed"}];
 assert.equal(pilotageSourceMetric("complete",()=>rows.filter(row=>row.status==="active").length),0);
 assert.equal(pilotageSourceMetric("complete",()=>rows.length),2);
 for(const state of ["partial","unavailable"] as const) {
  assert.equal(pilotageSourceMetric(state,()=>assert.fail("Calcul sur une source non complète")),null);
 }
});
