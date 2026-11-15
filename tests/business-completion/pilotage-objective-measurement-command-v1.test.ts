import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';
import {pilotageReadAuthority} from '../../src/lib/pilotage/authorization.ts';
import {sameOriginBusinessRequest} from '../../src/lib/business/requestSecurity.ts';
import {objectiveMeasurementCommandAvailable,objectiveMeasurementCommandOutcomeUncertain,objectiveMeasurementCommandReadback,parseObjectiveMeasurementCommand,requestObjectiveMeasurementCommand} from '../../src/lib/pilotage/objectiveMeasurementCommand.ts';

const requestId='11111111-1111-4111-8111-111111111111';
const objectiveId='22222222-2222-4222-8222-222222222222';
const valid={requestId,measuredOn:'2026-11-14',measuredValue:0,confidencePercent:0,sourceReference:'PV-ATLAS-2026-11',comment:''};

test('measurement validation preserves zero and bounds date, precision, confidence and provenance',()=>{
 assert.deepEqual(parseObjectiveMeasurementCommand(valid,'2026-11-14'),{...valid,comment:null});
 for(const input of [
  {...valid,requestId:'bad'},
  {...valid,measuredOn:'2026-11-15'},
  {...valid,measuredOn:'2026-02-30'},
  {...valid,measuredValue:1.00001},
  {...valid,measuredValue:Number.NaN},
  {...valid,confidencePercent:100.001},
  {...valid,confidencePercent:-1},
  {...valid,sourceReference:' '},
  {...valid,sourceReference:'x'.repeat(201)},
  {...valid,comment:'x'.repeat(2001)},
  {...valid,organizationId:'injected'},
 ])assert.throws(()=>parseObjectiveMeasurementCommand(input,'2026-11-14'),/PILOTAGE_MEASUREMENT_INVALID/);
});

test('the same-origin command returns the exact objective and dated receipt or a refusal',async()=>{
 let url='',init:RequestInit|undefined;
 const accepted=await requestObjectiveMeasurementCommand('Asteria Industries',objectiveId,parseObjectiveMeasurementCommand(valid,'2026-11-14'),async(input,request)=>{
  url=String(input);init=request;return Response.json({ok:true,id:requestId,objectiveId,date:'2026-11-14'});
 });
 assert.deepEqual(accepted,{ok:true,id:requestId,objectiveId,date:'2026-11-14'});
 assert.equal(url,`/api/organizations/Asteria%20Industries/pilotage/objectives/${objectiveId}/measurements/record`);
 assert.deepEqual([init?.method,init?.cache,init?.credentials],['POST','no-store','same-origin']);
 const denied=await requestObjectiveMeasurementCommand('asteria',objectiveId,parseObjectiveMeasurementCommand(valid,'2026-11-14'),async()=>Response.json({error:'PILOTAGE_MEASUREMENT_DENIED'},{status:403}));
 assert.deepEqual(denied,{ok:false,status:403,error:'PILOTAGE_MEASUREMENT_DENIED'});
 const wrongReceipt=await requestObjectiveMeasurementCommand('asteria',objectiveId,parseObjectiveMeasurementCommand(valid,'2026-11-14'),async()=>Response.json({ok:true,id:objectiveId,objectiveId,date:'2026-11-14'}));
 assert.deepEqual(wrongReceipt,{ok:false,status:503,error:'PILOTAGE_MEASUREMENT_UNAVAILABLE'});
 const ready=await objectiveMeasurementCommandAvailable('asteria',objectiveId,async(input,request)=>{
  assert.equal(String(input),`/api/organizations/asteria/pilotage/objectives/${objectiveId}/measurements/record`);
  assert.deepEqual([request?.method,request?.cache,request?.credentials],['GET','no-store','same-origin']);
  return Response.json({available:true});
 });
 assert.equal(ready,true);
 assert.equal(await objectiveMeasurementCommandAvailable('asteria',objectiveId,async()=>Response.json({available:false})),false);
});

test('an ACK closes only after the exact governed reading matches every submitted fact',()=>{
 const command=parseObjectiveMeasurementCommand(valid,'2026-11-14');
 const row={id:requestId,date:'2026-11-14',observed:0,confidence:0,sourceReference:'PV-ATLAS-2026-11',comment:null};
 assert.equal(objectiveMeasurementCommandReadback(command,{complete:true,total:1,items:[row]}),row);
 for(const mismatch of [
  {...row,id:objectiveId},{...row,date:'2026-11-13'},{...row,observed:1},{...row,confidence:1},
  {...row,sourceReference:'OTHER'},{...row,comment:'Changed'},
 ])assert.equal(objectiveMeasurementCommandReadback(command,{complete:true,total:1,items:[mismatch]}),null);
 assert.equal(objectiveMeasurementCommandReadback(command,{complete:false,total:1,items:[row]}),null);
 assert.equal(objectiveMeasurementCommandReadback(command,{complete:true,total:2,items:[row]}),null);
 assert.equal(objectiveMeasurementCommandOutcomeUncertain({ok:false,status:503,error:'PILOTAGE_MEASUREMENT_UNAVAILABLE'}),true);
 assert.equal(objectiveMeasurementCommandOutcomeUncertain({ok:false,status:403,error:'PILOTAGE_MEASUREMENT_DENIED'}),false);
});

test('the active handler intersects fresh tenant, canonical WRITE and the Objectives guard before the atomic RPC',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/pilotage/objectives/[objectiveId]/measurements/record/route.ts','utf8');
 const handler=route.slice(route.indexOf('export async function POST'));
 assert.match(route,/sameOriginBusinessRequest\(request\)/);
 assert.match(route,/cookies\(\)\)\.has\(ROLE_SIMULATION_COOKIE\)/);
 assert.match(route,/export async function GET[\s\S]*pilotageReadAuthority\(orgId,getUiContext\)[\s\S]*available:commandEnabled\(\)/);
 assert.match(route,/P6ONE_PILOTAGE_MEASUREMENT_COMMAND_ENABLED==='true'/);
 assert.ok(handler.indexOf('commandEnabled()')<handler.indexOf('parseObjectiveMeasurementCommand'));
 assert.ok(handler.indexOf('parseObjectiveMeasurementCommand')<handler.indexOf("db.rpc('p6one_authorize'"));
 assert.ok(handler.indexOf("db.rpc('p6one_authorize'")<handler.indexOf('requireOrganizationAccess'));
 assert.ok(handler.indexOf('requireOrganizationAccess')<handler.indexOf("db.rpc('p6_record_pilotage_objective_measurement'"));
 assert.match(route,/submodule:'Objectifs',action:'create'/);
 assert.match(route,/authorizeMembershipRoles:false,allowPlatformSuperadmin:false,requireMembership:true/);
 assert.match(route,/code==='42501'[\s\S]*PILOTAGE_MEASUREMENT_DENIED/);
 assert.match(route,/code==='22023'[\s\S]*PILOTAGE_MEASUREMENT_INVALID/);
 assert.match(route,/code==='23505'[\s\S]*PILOTAGE_MEASUREMENT_CONFLICT/);
 assert.match(handler,/if\(receipt\?\.id!==command\.requestId[\s\S]*revalidatePath\(`/);
 assert.doesNotMatch(route,/\.from\('pilotage_objective_measurements'\)\.(?:insert|update|upsert)|service_role/);
});

test('the canonical candidate keeps measurement, audit, idempotence and project refusal in one database function',()=>{
 const sql=readFileSync('docs/p6one-v18/candidates/pilotage-objective-measurements-r16-candidate.sql','utf8');
 const body=sql.slice(sql.indexOf('CREATE FUNCTION public.p6_record_pilotage_objective_measurement'),sql.indexOf('ALTER FUNCTION public.p6_record_pilotage_objective_measurement'));
 assert.match(body,/p_date > \(statement_timestamp\(\) AT TIME ZONE 'UTC'\)::date/);
 assert.match(body,/p6one_authorize\(p_organization,'pilotage','WRITE'\)/);
 assert.match(body,/p6one_authorize\(p_organization,'projects','READ','project',objective\.source_entity_id\)/);
 assert.ok(body.indexOf('INSERT INTO public.pilotage_objective_measurements')<body.indexOf('INSERT INTO public.canonical_audit_events'));
 assert.match(body,/ON CONFLICT DO NOTHING RETURNING \* INTO receipt/);
 assert.match(body,/PILOTAGE_MEASUREMENT_CONFLICT/);
 const proof=readFileSync('tests/business-completion/pilotage-objective-measurements-pg17.sql','utf8');
 for(const evidence of ['DIRECT_WRITE_ACL','PILOTAGE_MEASUREMENT_DENIED','PILOTAGE_MEASUREMENT_OBJECTIVE_NOT_VISIBLE','RETRY_CHANGED_RECEIPT','EXPECTED_AUDIT_FAILURE_MISSING','AUDIT_SOURCE_OR_ATOMICITY'])assert.match(proof,new RegExp(evidence));
});

test('the objective record exposes the governed form, variance and refreshes history plus cockpit',()=>{
 const history=readFileSync('src/components/pilotage/ObjectiveMeasurementHistory.tsx','utf8');
 const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 assert.match(history,/objectiveMeasurementCommandAvailable\(orgId,objectiveId\)/);
 assert.match(history,/const recordAvailable=canWrite&&commandAvailability\.data===true&&!commandAvailability\.isError/);
 assert.match(history,/if\(submitPending\.current\|\|pendingConfirmation\|\|!recordAvailable\)return;[\s\S]*submitPending\.current=true/);
 assert.match(history,/P6DateInput[\s\S]*disabled=\{recordLocked\}/);
 assert.match(history,/goldenInputClassName/);
 assert.match(history,/requestPilotageAuthority\(orgId,'objectives','write'\)/);
 assert.match(history,/const scope=submissionScope\.current;[\s\S]*objectiveMeasurementHistoryScopeIsCurrent\(scope,window\.location,orgId,objectiveId,projectId\)[\s\S]*PILOTAGE_MEASUREMENT_SCOPE_CHANGED/);
 const write=history.indexOf("requestPilotageAuthority(orgId,'objectives','write')");
 const scope=history.indexOf('const scope=submissionScope.current',write);
 assert.ok(write>=0&&scope>write);
 assert.ok(scope<history.indexOf('requestObjectiveMeasurementCommand(orgId,objectiveId,command)',scope));
 assert.match(history,/requestObjectiveMeasurementCommand\(orgId,objectiveId,command\)/);
 assert.match(history,/objectiveMeasurementCommandReadback\(command,exact\)/);
 assert.match(history,/history\.refetch\(\),queryClient\.invalidateQueries\(\{queryKey:\['pilotage-v13',orgId\]\}\)[\s\S]*objectiveMeasurementHistoryScopeIsCurrent\(scope,window\.location,orgId,objectiveId,projectId\)[\s\S]*onRecordedMeasurement\?\.\(measurementId\)/);
 assert.match(history,/key: 'gap'.*row\.observed-row\.target/);
 assert.match(page,/canWrite=\{canWrite\} canExport=\{canExport\}/);
});


test('record handler returns the exact receipt, invalidates only the tenant cockpit and closes on denial',async()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/pilotage/objectives/[objectiveId]/measurements/record/route.ts','utf8');
 const compiled=ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const organizationId='33333333-3333-4333-8333-333333333333';
 const measuredOn='2026-01-01';
 let allowed=true,simulated=false,wrongReceipt=false;
 const recorded:unknown[]=[],revalidated:string[]=[];
 const imports:Record<string,unknown>={
  'next/server':{NextResponse:Response},
  'next/cache':{revalidatePath:(path:string)=>revalidated.push(path)},
  'next/headers':{cookies:async()=>({has:()=>simulated})},
  '@/lib/business/requestSecurity':{sameOriginBusinessRequest},
  '@/lib/pilotage/authorization':{pilotageReadAuthority},
  '@/lib/pilotage/objectiveMeasurementCommand':{parseObjectiveMeasurementCommand},
  '@/lib/pilotage/objectiveMeasurementHistory':{objectiveMeasurementIdPattern:/^[a-f0-9-]{36}$/},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>({tenants:[{id:organizationId,slug:'asteria'}],allowedModules:['pilotage']})},
  '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:class extends Error{},ROLE_SIMULATION_COOKIE:'fake',requireOrganizationAccess:async()=>({})},
  '@/lib/supabase/server':{createClient:async()=>({rpc:async(name:string,input:unknown)=>{
    if(name==='p6one_authorize')return {data:allowed};
    assert.equal(name,'p6_record_pilotage_objective_measurement');
    recorded.push(input);
    return {data:{id:wrongReceipt?organizationId:requestId,objectiveId,date:measuredOn}};
  }})},
 };
 const exports:Record<string,unknown>={};
 new Function('require','exports','process',compiled)((key:string)=>imports[key],exports,{env:{P6ONE_PILOTAGE_MEASUREMENT_COMMAND_ENABLED:'true'}});
 const post=exports.POST as (request:Request,context:{params:Promise<{orgId:string;objectiveId:string}>})=>Promise<Response>;
 const submit=(orgId='asteria',origin='http://localhost')=>post(new Request('http://localhost/measurements/record',{
  method:'POST',headers:{origin},body:JSON.stringify({...valid,measuredOn}),
 }),{params:Promise.resolve({orgId,objectiveId})});
 assert.equal((await submit('foreign')).status,403);
 assert.equal((await submit('asteria','https://example.invalid')).status,403);
 simulated=true;
 assert.equal((await submit()).status,403);
 simulated=false;
 allowed=false;
 assert.equal((await submit()).status,403);
 assert.deepEqual([recorded,revalidated],[[],[]]);
 allowed=true;
 const ok=await submit();
 assert.equal(ok.status,200);
 assert.deepEqual(await ok.json(),{ok:true,id:requestId,objectiveId,date:measuredOn});
 assert.deepEqual(recorded,[{p_organization:organizationId,p_objective:objectiveId,p_request:requestId,
  p_date:measuredOn,p_value:0,p_confidence:0,p_source_reference:valid.sourceReference,p_comment:null}]);
 assert.deepEqual(revalidated,['/asteria/pilotage']);
 wrongReceipt=true;
 assert.equal((await submit()).status,503);
 assert.deepEqual(revalidated,['/asteria/pilotage']);
});
