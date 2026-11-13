import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {pilotageFinancialSummary} from '../../src/lib/pilotage/financialSummary.ts';

test('Pilotage uses one latest Finance forecast per project and fails closed on incomplete sources',()=>{
 const rows=[
  {project_id:'atlas',period_start:'2026-08-01',production_amount:100000,actual_cost:80000,forecast_to_complete:540000},
  {project_id:'atlas',period_start:'2026-09-01',production_amount:124000,actual_cost:98000,forecast_to_complete:515000},
  {project_id:'orion',period_start:'2026-09-01',production_amount:4800,actual_cost:3100,forecast_to_complete:8400},
 ];
 const complete=pilotageFinancialSummary(rows,'complete');
 assert.deepEqual([complete.etc,complete.eac,complete.forecastProjectCount],[523400,624500,2]);
 const partial=pilotageFinancialSummary(rows,'partial');
 assert.deepEqual([partial.etc,partial.eac,partial.forecastProjectCount],[null,null,0]);
});

test('Pilotage labels ETC/EAC as latest-period portfolio forecasts without changing the margin contract',()=>{
 const source=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 const copy=readFileSync('src/components/pilotage/pilotageReportsCopy.ts','utf8');
 assert.match(copy,/uniquement la dernière période datée de chaque projet/);
 assert.match(source,/reportCopy\.analysis\.financeForecastRule/);
 assert.match(source,/label=\{reportCopy\.analysis\.etc\} value=\{reportMoney\(portfolioEtc\)\}/);
 assert.match(source,/label=\{reportCopy\.analysis\.eac\} value=\{reportMoney\(portfolioEac\)\}/);
 assert.match(source,/margin:marginRate,etc:portfolioEtc,eac:portfolioEac/);
});
