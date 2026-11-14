import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getPilotageExecutiveCopy} from '../../src/components/pilotage/pilotageExecutiveCopy.ts';
import {executiveDashboard,type ExecutivePeriod,type ExecutiveProject} from '../../src/lib/pilotage/executiveDashboard.ts';

const atlas='11111111-1111-4111-8111-111111111111';
const project:ExecutiveProject={id:atlas,code:'ATLAS',name:'Atlas',status:'active',currency:'EUR',project_manager_name:null};
const scope={projectId:atlas,year:'2026',valid:true} as const;
const complete=<Row>(rows:Row[])=>({state:'complete' as const,rows});

test('the executive cockpit carries the exact invoice, collection and receivable chain without changing Atlas economics',()=>{
 const rows:ExecutivePeriod[]=[
  {id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',project_id:atlas,period_start:'2026-01-01',
   production_amount:70_000,actual_cost:50_000,invoiced_amount:60_000,collected_amount:40_000,outstanding_amount:20_000,invoice_due_date:'2026-02-28'},
  {id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',project_id:atlas,period_start:'2026-02-01',
   production_amount:54_000,actual_cost:48_000,invoiced_amount:40_000,collected_amount:30_000,outstanding_amount:10_000,invoice_due_date:'2026-03-31'},
 ];
 const result=executiveDashboard(complete([project]),complete(rows),scope,'2026-11-15');
 assert.deepEqual([result.production,result.cost,result.margin],[124_000,98_000,26_000]);
 assert.deepEqual([result.invoiced,result.collected,result.outstanding,result.billingState],[100_000,70_000,30_000,'complete']);
 assert.deepEqual(result.billingMonths,[
  {key:'2026-01',invoiced:60_000,collected:40_000},
  {key:'2026-02',invoiced:40_000,collected:30_000},
 ]);
 assert.deepEqual(result.projectFinance.map(row=>[
  row.id,row.invoiced,row.collected,row.outstanding,row.billingState,row.receivableState,
 ]),[[atlas,100_000,70_000,30_000,'complete','complete']]);
 assert.equal(result.missingBillingAmounts,false);
});

test('a recorded zero stays measured while missing billing data and currency gaps fail closed',()=>{
 const zero=executiveDashboard(complete([project]),complete([{
  project_id:atlas,period_start:'2026-03-01',production_amount:0,actual_cost:0,
  invoiced_amount:0,collected_amount:0,outstanding_amount:0,
 }]),scope,'2026-11-15');
 assert.deepEqual([zero.invoiced,zero.collected,zero.outstanding,zero.billingState],[0,0,0,'complete']);
 assert.equal(zero.missingBillingAmounts,false);

 const missing=executiveDashboard(complete([project]),complete([{
  project_id:atlas,period_start:'2026-03-01',production_amount:124_000,actual_cost:98_000,
  invoiced_amount:100_000,collected_amount:null,outstanding_amount:null,
 }]),scope,'2026-11-15');
 assert.deepEqual([missing.invoiced,missing.collected,missing.outstanding,missing.billingState],[100_000,null,null,'partial']);
 assert.equal(missing.missingBillingAmounts,true);
 assert.equal(missing.projectFinance[0].billingState,'partial');

 const currencyGap=executiveDashboard(complete([{...project,currency:null}]),complete([{
  project_id:atlas,period_start:'2026-03-01',invoiced_amount:100_000,collected_amount:70_000,outstanding_amount:30_000,
 }]),scope,'2026-11-15');
 assert.deepEqual([currencyGap.invoiced,currencyGap.collected,currencyGap.outstanding,currencyGap.billingState],[null,null,null,'partial']);
 const partialPortfolio=executiveDashboard(complete([project]),complete([
  {project_id:atlas,period_start:'2026-03-01',invoiced_amount:100_000,collected_amount:70_000,outstanding_amount:30_000},
  {project_id:'22222222-2222-4222-8222-222222222222',period_start:'2026-03-01',invoiced_amount:50_000,collected_amount:10_000,outstanding_amount:40_000},
 ]),{projectId:null,year:'2026',valid:true},'2026-11-15');
 assert.deepEqual([partialPortfolio.invoiced,partialPortfolio.collected,partialPortfolio.outstanding],[100_000,70_000,30_000]);
 assert.equal(partialPortfolio.billingState,'partial');
 assert.equal(partialPortfolio.unmatchedPeriodCount,1);
 const denied=executiveDashboard(complete([project]),{state:'denied'},scope,'2026-11-15');
 assert.deepEqual([denied.invoiced,denied.collected,denied.outstanding,denied.billingState],[null,null,null,'denied']);
});

test('the active cockpit renders and exports the bilingual billing chain under the existing Finance authority policy',()=>{
 const dashboard=readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx','utf8');
 const decisions=readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
 assert.match(dashboard,/summary\.missingBillingAmounts && copy\.billingGap/);
 assert.match(dashboard,/billingByMonth = new Map\(summary\.billingMonths/);
 assert.match(dashboard,/\{key: 'invoiced', label: copy\.invoiced/);
 assert.match(dashboard,/\{key: 'collected', label: copy\.collected/);
 assert.match(dashboard,/policy\(\['projects', 'finance'\]\)/);
 assert.match(dashboard,/series: financeExportSeries/);
 assert.match(decisions,/\{key:'invoiced', label:shared\.invoiced/);
 assert.match(decisions,/\{key:'collected', label:shared\.collected/);
 assert.match(decisions,/\{key:'outstanding', label:shared\.outstanding/);
 for(const language of ['FR','EN'] as const){
  const copy=getPilotageExecutiveCopy(language);
  assert.ok(copy.invoiced&&copy.collected&&copy.outstanding&&copy.billingGap);
 }
});
