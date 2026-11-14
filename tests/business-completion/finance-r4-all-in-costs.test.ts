import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {financePeriodActualCost,financePeriodCashOutflow,financePeriodCostReconciliation,financePeriodEconomics,summarizeFinancePeriods} from '../../src/lib/business/financePeriods.ts';

test('le coût Finance total ne se cumule jamais avec sa propre ventilation',()=>{
 const period={period_start:'2026-11-01',production_amount:1000,actual_cost:400,purchase_amount:150,expense_amount:250,cash_outflow_amount:800};
 assert.equal(financePeriodActualCost(period),400);
 assert.deepEqual(financePeriodCostReconciliation(period),{total:400,breakdown:400,variance:0,source:'canonical-total'});
 assert.deepEqual(financePeriodEconomics(period),{production:1000,costs:400,margin:600,marginRate:60});
 const summary=summarizeFinancePeriods([period]);
 assert.equal(summary.totals.costs,400);
 assert.equal(summary.totals.outflow,800);
 assert.equal(summary.margin,600);
 assert.equal(summary.months[0].costs,400);
 assert.equal(summary.months[0].margin,600);
});

test('Atlas conserve 98 kEUR et 26 kEUR de marge malgré le décaissement historique',()=>{
 const atlas={period_start:'2026-09-01',production_amount:124000,actual_cost:98000,purchase_amount:61000,expense_amount:37000,cash_outflow_amount:196000,collected_amount:84000};
 assert.deepEqual(financePeriodCostReconciliation(atlas),{total:98000,breakdown:98000,variance:0,source:'canonical-total'});
 assert.equal(financePeriodCashOutflow(atlas),196000);
 const summary=summarizeFinancePeriods([atlas]);
 assert.equal(summary.totals.costs,98000);
 assert.equal(summary.totals.outflow,196000);
 assert.equal(summary.margin,26000);
 assert.equal(financePeriodEconomics(atlas).marginRate?.toFixed(2),'20.97');
});

test('un décaissement absent reste inconnu même avec un coût connu',()=>{
 assert.equal(financePeriodCashOutflow({actual_cost:900,cash_outflow_amount:125}),125);
 assert.equal(financePeriodCashOutflow({actual_cost:900}),null);
});

test('une ventilation ne remplace pas le coût total absent',()=>{
 assert.equal(financePeriodActualCost({purchase_amount:150,expense_amount:50}),null);
 assert.equal(financePeriodActualCost({purchase_amount:150}),null);
});

test('la page consomme le calcul complet et non les marges partielles stockées',()=>{
 const source=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(source,/const economics=financePeriodEconomics\(row\)/);
 assert.match(source,/totalCost:economics\.costs, cashOutflow, marginAmount:economics\.margin, marginRate:economics\.marginRate/);
 assert.match(source,/label: isValuation\?valuationCopy\.columns\.costs:"Coût total"[\s\S]*?row\.period\?\.totalCost/);
 assert.match(source,/label: isValuation\?valuationCopy\.columns\.margin:"Marge"[\s\S]*?row\.period\?\.marginAmount/);
 assert.doesNotMatch(source,/financialMarginRate\(row\.production_amount,row\.actual_cost/);
 assert.doesNotMatch(source,/value: row => euro\(row\.period\?\.period_margin_amount\)/);
});

test('le statut de marge utilise le résultat économique initialisé de la période',()=>{
 const pageSource=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(pageSource,/economics\.marginRate===null/);
 assert.doesNotMatch(pageSource,/(?<!economics\.)marginRate===null/);
});
