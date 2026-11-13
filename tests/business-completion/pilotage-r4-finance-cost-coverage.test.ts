import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pilotageFinanceCostCoverage} from '../../src/lib/pilotage/sourceCoverage.ts';

test('Pilotage accepte un coût total autoritaire et suit son rapprochement',()=>{
 assert.deepEqual(pilotageFinanceCostCoverage('complete',[
  {actual_cost:400,purchase_amount:150,expense_amount:250},
  {actual_cost:700},
 ]),{state:'complete',authoritative:2,reconciled:1,variance:0,incomplete:0});
});

test('Pilotage dégrade une source complète lorsque le coût total manque',()=>{
 assert.deepEqual(pilotageFinanceCostCoverage('complete',[
  {actual_cost:400,purchase_amount:150},
  {actual_cost:null,purchase_amount:80,expense_amount:20},
 ]),{state:'partial',authoritative:1,reconciled:0,variance:0,incomplete:1});
 assert.equal(pilotageFinanceCostCoverage('unavailable',[{actual_cost:1,purchase_amount:2}]).state,'unavailable');
 assert.equal(pilotageFinanceCostCoverage('partial',[{actual_cost:1,purchase_amount:2,expense_amount:3}]).state,'partial');
});

test('le consommateur Pilotage utilise la couverture coût complet pour KPI et analyses',()=>{
 const source=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 assert.match(source,/pilotageFinanceCostCoverage\(financialSource,data\?\.financials \?\? \[\]\)/);
 assert.match(source,/pilotageFinancialSummary\(data\?\.financials \?\? \[\], financialCostCoverage\.state\)/);
 assert.match(source,/item\.code==="KPI-FIN"\?financialCostCoverage\.state/);
 const copy=readFileSync('src/components/pilotage/pilotageReportsCopy.ts','utf8');
 assert.match(copy,/coût total canonique est rapproché de sa ventilation achats \+ notes de frais/);
 assert.match(source,/reportCopy\.analysis\.financeCostRule/);
 assert.match(source,/label=\{reportCopy\.analysis\.costs\} value=\{reportMoney\(totalCost\)\}/);
});
