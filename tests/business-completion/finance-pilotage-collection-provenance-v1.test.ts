import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {executiveDashboard,executiveFinancialDecisions,type ExecutivePeriod,type ExecutiveProject} from '../../src/lib/pilotage/executiveDashboard.ts';

const atlas='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const projects:ExecutiveProject[]=[
 {id:atlas,code:'ATLAS',name:'Atlas',status:'active',currency:'EUR',project_manager_name:null},
 {id:other,code:'OTHER',name:'Other',status:'active',currency:'EUR',project_manager_name:null},
];
const source={
 id:'33333333-3333-4333-8333-333333333333',project_id:atlas,period_start:'2026-11-01',
 production_amount:100,actual_cost:60,invoice_reference:'INV-ATLAS-11',invoiced_amount:100,collected_amount:40,
 outstanding_amount:60,invoice_due_date:'2026-11-10',collection_status:'written_off',comment:'Abandon attesté',dispute_reason:null,
} satisfies ExecutivePeriod&Record<string,unknown>;

test('Pilotage reads the closure provenance from the same authorized project-period projection',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/pilotage/page.tsx','utf8');
 const projection=route.match(/db\.from\('project_financial_periods'\)[\s\S]*?\.select\('([^']+)'/)?.[1]??'';
 for(const field of ['id','project_id','period_start','invoiced_amount','collected_amount','invoice_reference','collection_status','comment','dispute_reason']){
  assert.equal(projection.split(',').includes(field),true,`missing ${field}`);
 }
 assert.match(route,/\.eq\('organization_id', authority\.organizationId\)\.is\('archived_at', null\)/);
 assert.match(route,/if \(scope\.projectId\) query = query\.eq\('project_id', scope\.projectId\)/);
 assert.match(route,/if \(scope\.year\) query = query\.gte\('period_start', scope\.year \+ '-01-01'\)\.lte\('period_start', scope\.year \+ '-12-31'\)/);
 const render=route.slice(route.lastIndexOf('return <PilotageExecutiveDashboard'));
 assert.doesNotMatch(render,/\bperiods=/,'raw financial rows must stay in the server measure');
});

test('an attested write-off stays closed in the exact Pilotage project and period',()=>{
 const result=executiveDashboard(
  {state:'complete',rows:projects},
  {state:'complete',rows:[source,{...source,id:'44444444-4444-4444-8444-444444444444',project_id:other,outstanding_amount:999,collection_status:'due'}]},
  {projectId:atlas,year:'2026',valid:true},
  '2026-11-14',
 );
 const row=result.projectFinance[0];
 assert.deepEqual([row?.id,row?.periodCount,row?.overdue,row?.undated,row?.receivableState],[atlas,1,0,0,'complete']);
 assert.deepEqual(executiveFinancialDecisions(result.projectFinance).overdue,[]);
 assert.doesNotMatch(JSON.stringify(result),/INV-ATLAS-11|Abandon attesté/);
});

test('missing closure provenance fails closed instead of hiding a measured receivable',()=>{
 const incomplete:Record<string,unknown>&{project_id:string;period_start:string}={...source};
 delete incomplete.invoice_reference;
 delete incomplete.comment;
 delete incomplete.dispute_reason;
 const result=executiveDashboard(
  {state:'complete',rows:[projects[0]]},{state:'complete',rows:[incomplete]},{projectId:atlas,year:'2026',valid:true},'2026-11-14',
 );
 const row=result.projectFinance[0];
 assert.deepEqual([row?.id,row?.overdue,row?.overdueCount,row?.earliestDueDate],[atlas,60,1,'2026-11-10']);
 assert.deepEqual(executiveFinancialDecisions(result.projectFinance).overdue.map(item=>item.id),[atlas]);

 const unknown=executiveDashboard(
  {state:'complete',rows:[projects[0]]},
  {state:'complete',rows:[{...incomplete,invoiced_amount:null,collected_amount:null,outstanding_amount:0}]},
  {projectId:atlas,year:'2026',valid:true},'2026-11-14',
 );
 assert.deepEqual([unknown.projectFinance[0]?.receivableState,unknown.projectFinance[0]?.overdue],['partial',null]);
 assert.deepEqual(executiveFinancialDecisions(unknown.projectFinance).partial.map(item=>item.id),[atlas]);
});
