import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {executeFinancePeriodCommand,FinancePeriodCommandError,type FinancePeriodCommandPort} from '../../src/lib/finance/periodCommandServer.ts';
import {financePeriodCommandBounds,parseFinancePeriodCommand,requestFinancePeriodCommand} from '../../src/lib/finance/periodCommand.ts';

const organization='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const project='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const record='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const updatedAt='2026-11-14T08:00:00.000Z';
const values={forecast_to_complete:50,payment_terms_days:30,collection_status:'due',invoice_reference:'INV-42',invoice_date:'2026-11-01',invoice_due_date:'2026-12-01',invoiced_amount:100,collected_amount:20};
const create={operation:'create',recordId:null,projectId:project,period:'2026-11',periodStart:null,expectedUpdatedAt:null,values} as const;

function port(overrides:Partial<FinancePeriodCommandPort>={}){
 const calls:string[]=[];
 const value:FinancePeriodCommandPort={
  resolveTenant:async reference=>{calls.push(`tenant:${reference}`);return organization;},
  authorizeCanonicalWrite:async tenant=>{calls.push(`write:${tenant}`);return true;},
  authorizeScopes:async(tenant,scopes,operation)=>{calls.push(`scopes:${tenant}:${scopes.join('+')}:${operation}`);return true;},
  projectExists:async(tenant,id)=>{calls.push(`project:${tenant}:${id}`);return true;},
  readPeriod:async scope=>{calls.push(`read:${scope.organizationId}:${scope.projectId}:${scope.recordId}:${scope.periodStart}`);return {...values,id:record,updated_at:updatedAt};},
  createPeriod:async row=>{calls.push(`create:${row.organization_id}:${row.project_id}:${row.period_start}:${row.period_end}:${row.earned_value}`);return {id:record,updatedAt};},
  updatePeriod:async(scope,patch)=>{calls.push(`update:${scope.organizationId}:${scope.projectId}:${scope.recordId}:${scope.periodStart}:${scope.expectedUpdatedAt}:${patch.collected_amount}`);return {id:record,updatedAt:'2026-11-14T09:00:00.000Z'};},
  ...overrides,
 };
 return {calls,value};
}

test('the command parser rejects tenant, derived and lifecycle field injection',()=>{
 assert.deepEqual(financePeriodCommandBounds('2026-02'),{start:'2026-02-01',end:'2026-02-28'});
 assert.equal(parseFinancePeriodCommand(create).projectId,project);
 for(const input of [
  {...create,organizationId:organization},
  {...create,scope:'billing'},
  {...create,values:{...values,organization_id:organization}},
  {...create,values:{...values,earned_value:100}},
  {...create,values:{...values,archived_at:null}},
 ])assert.throws(()=>parseFinancePeriodCommand(input),/FINANCE_PERIOD_INVALID_/);
});

test('tenant resolution and fresh canonical WRITE precede project lookup and persistence',async()=>{
 const denied=port({authorizeCanonicalWrite:async()=>false});
 await assert.rejects(executeFinancePeriodCommand('asteria',create,denied.value),(error:unknown)=>error instanceof FinancePeriodCommandError&&error.code==='FINANCE_WRITE_DENIED'&&error.status===403);
 assert.deepEqual(denied.calls,['tenant:asteria']);

 const allowed=port();
 await executeFinancePeriodCommand('asteria',{...create,values:{...values,production_amount:75}},allowed.value);
 assert.deepEqual(allowed.calls,[
  'tenant:asteria',`write:${organization}`,`project:${organization}:${project}`,
  `scopes:${organization}:billing+cash+collections+margins:create`,
  `create:${organization}:${project}:2026-11-01:2026-11-30:75`,
 ]);
});

test('update preserves exact tenant, project, period and optimistic revision filters',async()=>{
 const allowed=port();
 const result=await executeFinancePeriodCommand('asteria',{
  operation:'update',recordId:record,projectId:project,period:'2026-11',expectedUpdatedAt:updatedAt,
  periodStart:'2026-11-15',
  values:{collected_amount:40,forecast_to_complete:50},
 },allowed.value);
 assert.equal(result.id,record);
 assert.match(allowed.calls.at(-3)??'',new RegExp(`^read:${organization}:${project}:${record}:2026-11-15$`));
 assert.equal(allowed.calls.at(-2),`scopes:${organization}:cash+collections:update`);
 assert.equal(allowed.calls.at(-1),`update:${organization}:${project}:${record}:2026-11-15:${updatedAt}:40`);

 const stale=port({readPeriod:async()=>({...values,id:record,updated_at:'2026-11-14T10:00:00.000Z'})});
 await assert.rejects(executeFinancePeriodCommand('asteria',{operation:'update',recordId:record,projectId:project,period:'2026-11',periodStart:'2026-11-15',expectedUpdatedAt:updatedAt,values:{collected_amount:40}},stale.value),(error:unknown)=>error instanceof FinancePeriodCommandError&&error.code==='FINANCE_PERIOD_CONFLICT');
});

test('effective field scopes are server-derived, cumulative and fail closed',async()=>{
 const denied=port({authorizeScopes:async(_tenant,scopes)=>scopes.includes('billing')&&scopes.length===1});
 await assert.rejects(executeFinancePeriodCommand('asteria',{
  operation:'update',recordId:record,projectId:project,period:'2026-11',periodStart:'2026-11-15',expectedUpdatedAt:updatedAt,
  values:{collected_amount:40,invoice_reference:'INV-42'},
 },denied.value),(error:unknown)=>error instanceof FinancePeriodCommandError&&error.code==='FINANCE_WRITE_DENIED');
 assert.equal(denied.calls.some(call=>call.startsWith('update:')),false);

 const unchanged=port();
 const result=await executeFinancePeriodCommand('asteria',{
  operation:'update',recordId:record,projectId:project,period:'2026-11',periodStart:'2026-11-15',expectedUpdatedAt:updatedAt,
  values:{invoice_reference:'INV-42',forecast_to_complete:50},
 },unchanged.value);
 assert.deepEqual(result,{id:record,updatedAt});
 assert.equal(unchanged.calls.some(call=>call.startsWith('scopes:')||call.startsWith('update:')),false);

 const inherited=port({readPeriod:async()=>({...values,comment:null,dispute_reason:'Legacy dispute',id:record,updated_at:updatedAt})});
 await executeFinancePeriodCommand('asteria',{
  operation:'update',recordId:record,projectId:project,period:'2026-11',periodStart:'2026-11-15',expectedUpdatedAt:updatedAt,
  values:{comment:'Legacy dispute',dispute_reason:'Legacy dispute',forecast_to_complete:50},
 },inherited.value);
 assert.equal(inherited.calls.some(call=>call.startsWith('scopes:')||call.startsWith('update:')),false);

 const emptyLegacy=port({readPeriod:async()=>({...values,forecast_to_complete:null,id:record,updated_at:updatedAt})});
 const noOp=await executeFinancePeriodCommand('asteria',{
  operation:'update',recordId:record,projectId:project,period:'2026-11',periodStart:'2026-11-15',expectedUpdatedAt:updatedAt,values:{},
 },emptyLegacy.value);
 assert.deepEqual(noOp,{id:record,updatedAt});
});

test('an expected collection date uses the exact Collections authority and the existing compare-and-set',async()=>{
 const allowed=port();
 await executeFinancePeriodCommand('asteria',{
  operation:'update',recordId:record,projectId:project,period:'2026-11',periodStart:'2026-11-15',expectedUpdatedAt:updatedAt,
  values:{forecast_collection_date:'2026-12-15'},
 },allowed.value);
 assert.equal(allowed.calls.at(-2),`scopes:${organization}:collections:update`);
 assert.match(allowed.calls.at(-1)??'',new RegExp(`^update:${organization}:${project}:${record}:2026-11-15:${updatedAt}:undefined$`));

 const denied=port({authorizeScopes:async()=>false});
 await assert.rejects(executeFinancePeriodCommand('asteria',{
  operation:'update',recordId:record,projectId:project,period:'2026-11',periodStart:'2026-11-15',expectedUpdatedAt:updatedAt,
  values:{forecast_collection_date:'2026-12-15'},
 },denied.value),(error:unknown)=>error instanceof FinancePeriodCommandError&&error.code==='FINANCE_WRITE_DENIED'&&error.status===403);
 assert.equal(denied.calls.some(call=>call.startsWith('update:')),false);
});

test('legacy nonstandard payment terms are preserved only when unchanged',async()=>{
 const legacy=port({readPeriod:async()=>({...values,payment_terms_days:15,id:record,updated_at:updatedAt})});
 await executeFinancePeriodCommand('asteria',{operation:'update',recordId:record,projectId:project,period:'2026-11',periodStart:'2026-11-15',expectedUpdatedAt:updatedAt,values:{payment_terms_days:15,forecast_to_complete:50}},legacy.value);
 await assert.rejects(executeFinancePeriodCommand('asteria',{operation:'update',recordId:record,projectId:project,period:'2026-11',periodStart:'2026-11-15',expectedUpdatedAt:updatedAt,values:{payment_terms_days:22,forecast_to_complete:50}},legacy.value),(error:unknown)=>error instanceof FinancePeriodCommandError&&error.code==='FINANCE_PERIOD_INVALID_PAYMENT_TERMS');
 await assert.rejects(executeFinancePeriodCommand('asteria',{...create,values:{...values,payment_terms_days:15}},legacy.value),(error:unknown)=>error instanceof FinancePeriodCommandError&&error.code==='FINANCE_PERIOD_INVALID_PAYMENT_TERMS');
});

test('server business validation independently refuses an orphan collection',async()=>{
 const invalid=port();
 await assert.rejects(executeFinancePeriodCommand('asteria',{...create,values:{...values,invoice_reference:null}},invalid.value),(error:unknown)=>error instanceof FinancePeriodCommandError&&error.code==='FINANCE_PERIOD_INTEGRITY_PAYMENT_INVOICE_REFERENCE');
 assert.equal(invalid.calls.some(call=>call.startsWith('create:')),false);
});

test('the client command is same-origin, no-store and reports a denied or unconfirmed result',async()=>{
 let requestUrl='',init:RequestInit|undefined;
 const ok=await requestFinancePeriodCommand('Asteria Industries',parseFinancePeriodCommand(create),async(url,input)=>{
  requestUrl=String(url);init=input;return Response.json({ok:true,recordId:record,updatedAt});
 });
 assert.deepEqual(ok,{ok:true,recordId:record,updatedAt});
 assert.equal(requestUrl,'/api/organizations/Asteria%20Industries/finance/periods');
 assert.equal(init?.method,'POST');assert.equal(init?.credentials,'same-origin');assert.equal(init?.cache,'no-store');
 const denied=await requestFinancePeriodCommand('asteria',parseFinancePeriodCommand(create),async()=>Response.json({error:'FINANCE_WRITE_DENIED'},{status:403}));
 assert.deepEqual(denied,{ok:false,status:403,error:'FINANCE_WRITE_DENIED'});
});

test('the active endpoint uses the caller session, canonical WRITE and RLS-scoped compare-and-set',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/finance/periods/route.ts','utf8');
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(route,/sameOriginBusinessRequest\(request\)/);
 assert.match(route,/cookies\(\)\)\.has\(ROLE_SIMULATION_COOKIE\)/);
 assert.match(route,/financeReadAuthority\(reference,getUiContext\)/);
 assert.match(route,/p_module_key:'finance',p_permission_key:'WRITE'/);
 assert.match(route,/submodule:financeAuthoritySubmodules\[scope\]/);
 assert.match(route,/action:operation==='create'\?'create':'edit',authorizeMembershipRoles:false/);
 assert.match(route,/allowPlatformSuperadmin:false,requireMembership:true/);
 assert.match(route,/\.eq\('organization_id',organizationId\)\.eq\('project_id',projectId\)/);
 assert.match(route,/\.eq\('updated_at',expectedUpdatedAt\)\.is\('archived_at',null\)/);
 assert.doesNotMatch(route,/service_role|SUPABASE_SERVICE/);
 const canonical=readFileSync('supabase-canonical/supabase/migrations/20260701000000_canonical_public_baseline.sql','utf8');
 assert.match(canonical,/CREATE TRIGGER set_project_financial_periods_updated_at BEFORE UPDATE ON project_financial_periods FOR EACH ROW EXECUTE FUNCTION set_updated_at\(\)/);
 const save=page.slice(page.indexOf('async function saveFinance'),page.indexOf('async function saveExpense'));
 assert.match(save,/requestFinancePeriodCommand\(orgId/);
 assert.match(save,/const pending=\{kind:'receipt' as const,command,receipt:result\};[\s\S]*const refreshed=await query\.refetch\(\);[\s\S]*financePeriodCommandReadback\(pending\.command,pending\.receipt,organizationId,refreshed\.data\?\.periods\?\?\[\]\)/);
 assert.ok(save.indexOf('financePeriodCommandReadback(pending.command,pending.receipt')<save.indexOf('setFinanceForm(null)'));
 assert.doesNotMatch(save,/supabase\.from\("project_financial_periods"\)|table\.update|table\.insert/);
});
