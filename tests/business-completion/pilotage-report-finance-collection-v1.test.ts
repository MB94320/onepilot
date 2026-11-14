import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

import {pilotageReportFinanceCollection} from '../../src/lib/pilotage/reportFinanceCollection.ts';
import type {PilotageReportFinanceCoverage} from '../../src/lib/pilotage/reportFinanceSources.ts';

const projectA='11111111-1111-4111-8111-111111111111';
const projectB='22222222-2222-4222-8222-222222222222';
const periodA='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const periodB='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const report={period_start:'2026-01-01',period_end:'2026-02-28'};

function coverage(overrides:Partial<Record<'firstStart'|'firstEnd'|'secondStart'|'secondEnd',string>>={}):PilotageReportFinanceCoverage{
 return {state:'available',items:[
  {id:periodA,projectId:projectA,periodStart:overrides.firstStart??'2026-01-01',periodEnd:overrides.firstEnd??'2026-01-31',href:'/finance/a'},
  {id:periodB,projectId:projectB,periodStart:overrides.secondStart??'2026-02-01',periodEnd:overrides.secondEnd??'2026-02-28',href:'/finance/b'},
 ]};
}

const periods=[
 {id:periodA,project_id:projectA,period_start:'2026-01-01',period_end:'2026-01-31',invoiced_amount:'100.10',collected_amount:'40.05',archived_at:null},
 {id:periodB,project_id:projectB,period_start:'2026-02-01',period_end:'2026-02-28',invoiced_amount:200.20,collected_amount:159.95,archived_at:null},
];
const projects=[{id:projectA,currency:'eur'},{id:projectB,currency:'EUR'}];

test('report collection comparison aggregates only exact dated rows in one explicit currency',()=>{
 const result=pilotageReportFinanceCollection(report,coverage(),periods,projects);
 assert.deepEqual(result,{
  state:'available',periodCount:2,measuredPeriodCount:2,currency:'EUR',currencies:['EUR'],
  invoiced:300.3,collected:200,collectionRate:66.6,
 });
 const zero=pilotageReportFinanceCollection(report,{state:'available',items:[coverage().items[0]]},[
  {...periods[0],invoiced_amount:0,collected_amount:0},
 ],[projects[0]]);
 assert.equal(zero.state,'available');
 assert.equal(zero.invoiced,0);
 assert.equal(zero.collected,0);
 assert.equal(zero.collectionRate,null,'zero billing has no invented zero collection rate');
});

test('report collection comparison fails closed for partial boundaries, measures, identities and source reads',()=>{
 assert.equal(pilotageReportFinanceCollection(report,coverage({firstStart:'2025-12-15'}),periods,projects).state,'non_aligned');
 const missing=pilotageReportFinanceCollection(report,coverage(),[
  periods[0],{...periods[1],collected_amount:null},
 ],projects);
 assert.equal(missing.state,'partial');
 assert.equal(missing.measuredPeriodCount,1);
 assert.equal(missing.invoiced,null);
 const duplicate=pilotageReportFinanceCollection(report,coverage(),[periods[0],{...periods[0]},periods[1]],projects);
 assert.equal(duplicate.state,'partial');
 const invalidDatedLinkedRow={...periods[0],id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',period_start:'not-a-date'};
 assert.equal(pilotageReportFinanceCollection(report,coverage(),[...periods,invalidDatedLinkedRow],projects).state,'partial');
 assert.equal(pilotageReportFinanceCollection(report,{state:'unavailable',items:[]},periods,projects).state,'unavailable');
 assert.equal(pilotageReportFinanceCollection(report,coverage(),periods,[projects[0]]).state,'partial');
});

test('two calendar ranges for the same project cannot be counted twice even with distinct IDs',()=>{
 const overlapping: PilotageReportFinanceCoverage={state:'available',items:[
  {id:periodA,projectId:projectA,periodStart:'2026-01-01',periodEnd:'2026-01-31',href:'/finance/a'},
  {id:periodB,projectId:projectA,periodStart:'2026-01-15',periodEnd:'2026-02-15',href:'/finance/b'},
 ]};
 const result=pilotageReportFinanceCollection(report,overlapping,[
  periods[0],{...periods[1],project_id:projectA,period_start:'2026-01-15',period_end:'2026-02-15'},
 ],[projects[0]]);
 assert.equal(result.state,'partial');
 assert.equal(result.invoiced,null);
 assert.equal(result.collected,null);
});

test('report collection comparison never consolidates multiple currencies without an FX contract',()=>{
 const result=pilotageReportFinanceCollection(report,coverage(),periods,[projects[0],{id:projectB,currency:'USD'}]);
 assert.equal(result.state,'mixed_currency');
 assert.deepEqual(result.currencies,['EUR','USD']);
 assert.equal(result.invoiced,null);
 assert.equal(result.collected,null);
});

test('report drawer renders the dated bilingual comparison from the already authorized source coverage',()=>{
 const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 const copy=readFileSync('src/components/pilotage/pilotageReportsCopy.ts','utf8');
 assert.match(page,/select\("id,code,name,currency"\)/);
 assert.match(page,/pilotageReportFinanceCollection\(selectedInScope,selectedReportFinanceCoverage,data\?\.financials\?\?\[\],selectedProjects\)/);
 assert.match(page,/selectedReportFinanceCollection\.state==='available'/);
 assert.match(page,/formatP6Currency\(selectedReportFinanceCollection\.invoiced/);
 assert.match(page,/selectedReportFinanceCollection\.collectionRate===null\?reportCopy\.common\.unavailable/);
 assert.match(copy,/Rapprochement facturation et encaissement/);
 assert.match(copy,/Billing and collection reconciliation/);
 assert.match(copy,/aucun prorata n’est inventé/);
 assert.match(copy,/no proration is inferred/);
});
