import assert from 'node:assert/strict';
import {test} from 'node:test';
import {financeReceivable,financeReceivableStatus,summarizeFinancePeriods,type FinancePeriod} from '../../src/lib/business/financePeriods.ts';
import {executeFinancePeriodCommand,FinancePeriodCommandError,type FinancePeriodCommandPort} from '../../src/lib/finance/periodCommandServer.ts';
import {executiveDashboard,executiveFinancialDecisions,type ExecutivePeriod,type ExecutiveProject} from '../../src/lib/pilotage/executiveDashboard.ts';

const organization='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const project='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const record='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const updatedAt='2026-11-14T08:00:00.000Z';
const today='2026-11-14';
const existing={
 id:record,organization_id:organization,project_id:project,period_start:'2026-11-01',period_end:'2026-11-30',updated_at:updatedAt,
 forecast_to_complete:0,payment_terms_days:30,invoice_reference:'INV-42',invoiced_amount:100,collected_amount:40,
 outstanding_amount:60,invoice_due_date:'2026-11-10',collection_status:'due',comment:null,dispute_reason:null,
};

function command(values:Record<string,unknown>){
 return {operation:'update',recordId:record,projectId:project,period:'2026-11',periodStart:'2026-11-01',expectedUpdatedAt:updatedAt,values};
}

function port(){
 const scopes:string[][]=[];
 let updateCount=0;
 let patch:Record<string,unknown>|null=null;
 const value:FinancePeriodCommandPort={
  resolveTenant:async()=>organization,
  authorizeCanonicalWrite:async()=>true,
  authorizeScopes:async(_tenant,required)=>{scopes.push([...required]);return true;},
  projectExists:async()=>true,
  readPeriod:async()=>existing,
  createPeriod:async()=>{throw new Error('unexpected create');},
  updatePeriod:async(_scope,changed)=>{updateCount++;patch={...changed};return {id:record,updatedAt:'2026-11-14T09:00:00.000Z'};},
 };
 return {value,scopes,get updateCount(){return updateCount;},get patch(){return patch;}};
}

function merged(patch:Record<string,unknown>|null):FinancePeriod{
 return {...existing,...patch};
}

test('a fully collected invoice closes the Finance measure only after the server command accepts its evidence',async()=>{
 const memory=port();
 await executeFinancePeriodCommand('asteria',command({collection_status:'collected',collected_amount:100}),memory.value);
 assert.deepEqual(memory.scopes,[['cash','collections']]);
 assert.equal(memory.updateCount,1);
 const row=merged(memory.patch);
 assert.equal(financeReceivable(row).outstanding,0);
 assert.deepEqual(financeReceivableStatus(financeReceivable(row),row.collection_status,today),{status:'collected',dueState:'no_balance'});
 assert.equal(summarizeFinancePeriods([row],today).totals.outstanding,0);
});

test('an unsupported collected status is refused and its proven balance remains visible to Finance and Pilotage',async()=>{
 const memory=port();
 await assert.rejects(
  executeFinancePeriodCommand('asteria',command({collection_status:'collected'}),memory.value),
  (error:unknown)=>error instanceof FinancePeriodCommandError&&error.code==='FINANCE_PERIOD_CLOSURE_COLLECTED_SHORTFALL'&&error.status===400,
 );
 assert.equal(memory.updateCount,0);
 assert.equal(financeReceivable(existing).outstanding,60);
 const summary=summarizeFinancePeriods([existing],today);
 assert.equal(summary.totals.outstanding,60);
 assert.equal(summary.totals.overdue,60);

 const projects:ExecutiveProject[]=[{id:project,code:'P-42',name:'Project 42',status:'active',currency:'EUR',project_manager_name:null}];
 const dashboard=executiveDashboard({state:'complete',rows:projects},{state:'complete',rows:[existing as ExecutivePeriod]},{projectId:project,year:'2026',valid:true},today);
 assert.equal(dashboard.projectFinance[0]?.overdue,60);
 assert.equal(dashboard.projectFinance[0]?.overdueCount,1);
 assert.deepEqual(executiveFinancialDecisions(dashboard.projectFinance).overdue.map(row=>row.id),[project]);
});

test('a written-off invoice may extinguish its proven balance without full collection only with an attested reason',async()=>{
 const memory=port();
 await executeFinancePeriodCommand('asteria',command({collection_status:'written_off',comment:'Client liquidé'}),memory.value);
 assert.deepEqual(memory.scopes,[['collections']]);
 assert.equal(memory.updateCount,1);
 const row=merged(memory.patch);
 assert.equal(financeReceivable(row).outstanding,0);
 assert.deepEqual(financeReceivableStatus(financeReceivable(row),row.collection_status,today),{status:'written_off',dueState:'no_balance'});
 assert.equal(summarizeFinancePeriods([row],today).totals.outstanding,0);

 const refused=port();
 await assert.rejects(
  executeFinancePeriodCommand('asteria',command({collection_status:'written_off'}),refused.value),
  (error:unknown)=>error instanceof FinancePeriodCommandError&&error.code==='FINANCE_PERIOD_CLOSURE_WRITEOFF_REASON',
 );
 assert.equal(refused.updateCount,0);
});

test('terminal labels never turn unavailable receivable measures into measured zeroes',()=>{
 for(const collection_status of ['collected','written_off']){
  const absent={period_start:'2026-11-01',collection_status,invoice_reference:'INV-NULL',invoiced_amount:null,collected_amount:null,outstanding_amount:null};
  assert.equal(financeReceivable(absent).outstanding,null);
  assert.equal(summarizeFinancePeriods([absent],today).totals.outstanding,null);
  assert.deepEqual(financeReceivableStatus(financeReceivable(absent),collection_status,today),{status:'unknown_balance',dueState:'unknown_balance'});
 }
 const preserved={period_start:'2026-11-01',collection_status:'written_off',invoice_reference:'INV-RAW',invoiced_amount:null,collected_amount:null,outstanding_amount:75};
 assert.equal(financeReceivable(preserved).outstanding,null);
 assert.equal(summarizeFinancePeriods([preserved],today).totals.outstanding,null);
});

test('a stale stored zero cannot attest an unsupported terminal status',()=>{
 const staleZero={
  period_start:'2026-11-01',collection_status:'collected',invoice_reference:'INV-STALE',
  invoiced_amount:100,collected_amount:40,outstanding_amount:0,invoice_due_date:'2026-11-10',
 };
 const positive=financeReceivable(staleZero);
 assert.deepEqual(positive,{outstanding:60,dueDate:'2026-11-10',terminalAttested:false});
 assert.deepEqual(financeReceivableStatus(positive,staleZero.collection_status,today),{status:'overdue',dueState:'overdue'});
 assert.equal(summarizeFinancePeriods([staleZero],today).totals.overdue,60);

 const unavailable=financeReceivable({...staleZero,invoiced_amount:null,collected_amount:null});
 assert.deepEqual(unavailable,{outstanding:null,dueDate:'2026-11-10',terminalAttested:false});
 assert.deepEqual(financeReceivableStatus(unavailable,'collected',today),{status:'unknown_balance',dueState:'unknown_balance'});

 const stalePositive=financeReceivable({...staleZero,outstanding_amount:999});
 assert.equal(stalePositive.outstanding,60);

 const paidButUnattested=financeReceivable({...staleZero,invoice_reference:null,collected_amount:100});
 assert.deepEqual(financeReceivableStatus(paidButUnattested,'collected',today),{status:'no_balance',dueState:'no_balance'});
});
