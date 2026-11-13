import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {p6MeasuredNumber,p6SumMeasuredNumbers} from '../../src/lib/p6-ui/formatters.ts';

test('portfolio actual cost keeps canonical zero and only falls back to the project master total',()=>{
 const actual=(finance:Record<string,unknown>,project:Record<string,unknown>)=>p6MeasuredNumber(finance.ac)??p6MeasuredNumber(project.actual_cost_total);
 assert.equal(actual({ac:0},{actual_cost_total:999}),0);
 assert.equal(actual({ac:98000},{}),98000);
 assert.equal(actual({},{actual_cost_total:98000}),98000);
 assert.equal(actual({actual_cost:98000},{consumed_budget:98000}),null);
});

test('portfolio aggregate is unknown when one project cost is missing',()=>{
 const aggregate=(values:unknown[])=>values.length&&values.every(value=>p6MeasuredNumber(value)!==null)
  ?p6SumMeasuredNumbers(values):null;
 assert.equal(aggregate([0,98000]),98000);
 assert.equal(aggregate([98000,null]),null);
 assert.equal(aggregate([]),null);
});

test('Project portfolio prefers project_financial_metrics.ac without truthy or budget fallbacks',()=>{
 const source=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
 assert.match(source,/const periodActualCost = p6MeasuredNumber\(finance\.ac\)/);
 assert.match(source,/const consumed = periodActualCost \?\? p6MeasuredNumber\(row\.actual_cost_total\)/);
 assert.match(source,/remaining_budget: consumed!==null\?ordered-consumed:null/);
 assert.match(source,/actual_cost_total: consumed/);
 assert.match(source,/value: \(row\) => money\(row\.actual_cost_total\)/);
 assert.doesNotMatch(source,/finance\.ac \|\| finance\.actual_cost/);
 assert.doesNotMatch(source,/row\.actual_cost_total \|\| row\.consumed_budget/);
});
