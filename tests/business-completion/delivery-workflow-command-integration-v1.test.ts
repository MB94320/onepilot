import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import * as command from '../../src/lib/business/command.ts';

const tenant='10000000-0000-4000-8000-000000000001', delivery='20000000-0000-4000-8000-000000000001';
const producer='30000000-0000-4000-8000-000000000001', reviewer='30000000-0000-4000-8000-000000000002';
const templateSelf='40000000-0000-4000-8000-000000000001', templatePeer='40000000-0000-4000-8000-000000000002';
const one=(id:number)=>`50000000-0000-4000-8000-${String(id).padStart(12,'0')}`;
type Body=ReturnType<typeof command.validateBusinessCommand>;

// In-memory transaction double for the RPC. This suite executes the real HTTP handler and validator.
function fixture(){
 let actor=reviewer, allowModule=true, allowOrigin=true, policy=false, sent=false, decision='';
 let serial=0;
 const reviews=new Map<string,{kind:string;answered:boolean;approved:boolean}>();
 const replay=new Map<string,{intent:string;result:unknown}>();
 const audit:{actor:string;operation:string;targetId:string;evidence:unknown}[]=[];
 const source=readFileSync('src/app/api/organizations/[orgId]/business/route.ts','utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const imports:Record<string,unknown>={
  'next/server':{NextResponse:Response}, '@/lib/business/command':command,
  '@/lib/business/requestSecurity':{sameOriginBusinessRequest:()=>allowOrigin},
  '@/lib/business/ptf':{ptfOperations:[]}, '@/lib/business/avv':{avvOperations:[]},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>({allowedModules:allowModule?['projects']:['quality'],tenants:[{id:tenant,slug:'qa'}]})},
  '@/lib/supabase/server':{createClient:async()=>({rpc:async(name:string,input:{p_tenant:string;p_operation:string;p_request:string;p_target:string;p_payload:Record<string,unknown>;p_reason:string})=>{
   assert.equal(name,'p6_business_command');
   assert.equal(input.p_tenant,tenant);
   const {p_operation:op,p_target:target,p_payload:payload,p_reason:reason}=input;
   const key=actor+input.p_request, intent=JSON.stringify([op,target,payload,reason]);
   const old=replay.get(key);
   const fail=(message:string)=>({error:{message}});
   if(old)return old.intent===intent?{data:old.result}:fail('IDEMPOTENCY_CONFLICT');
   const review=reviews.get(target);
   let record=target;
   if(['DELIVERY_POLICY','START_GATE','SEND_DELIVERABLE','RECORD_DELIVERABLE_DECISION'].includes(op)&&target!==delivery)return fail('GRANT_DENIED');
   if(op==='DELIVERY_POLICY'){
    if(actor!==reviewer||policy)return fail('GRANT_DENIED');
    assert.deepEqual(payload,{producerId:producer,requiredLevels:['SELF_CHECK','CROSS_CHECK'],segregated:true});
    policy=true;
   }else if(op==='START_GATE'){
    if(!policy)return fail('DELIVERY_POLICY_REQUIRED');
    assert.equal(payload.targetType,'deliverable');
    record=one(++serial);
    reviews.set(record,{kind:payload.templateId===templateSelf?'SELF_CHECK':'CROSS_CHECK',answered:false,approved:false});
   }else if(op==='SAVE_GATE'){
    if(!review)return fail('GRANT_DENIED');
    review.answered=true;
   }else if(op==='DECIDE_GATE'){
    if(!review?.answered)return fail('GATE_INCOMPLETE');
    if((review.kind==='SELF_CHECK')!==(actor===producer))return fail('SEGREGATION_DENIED');
    review.approved=true;
   }else if(op==='SEND_DELIVERABLE'){
    if(reviews.size!==2||[...reviews.values()].some(row=>!row.approved))return fail('DELIVERY_NOT_APPROVED');
    if(!payload.evidenceReference)return fail('CLIENT_TRANSMISSION_EVIDENCE_REQUIRED');
    sent=true;
   }else if(op==='RECORD_DELIVERABLE_DECISION'){
    if(!sent)return fail('DELIVERY_NOT_TRANSMITTED');
    if(decision)return fail('IMMUTABLE_CLIENT_DECISION');
    if(!payload.evidenceReference)return fail('CLIENT_EVIDENCE_REQUIRED');
    decision=String(payload.decision);
   }else assert.fail(op);
   const result={id:record};
   audit.push({actor,operation:op,targetId:target,evidence:'evidenceReference' in payload?payload.evidenceReference:undefined});
   replay.set(key,{intent,result});
   return {data:result};
  }})}
 };
 const exports:Record<string,unknown>={};
 new Function('require','exports',compiled)((key:string)=>imports[key]??{},exports);
 const POST=exports.POST as (request:Request,ctx:{params:Promise<{orgId:string}>})=>Promise<Response>;
 const send=(operation:Body['operation'],request:number,payload:Body['payload'],targetId=delivery)=>
  POST(new Request('http://localhost/api/organizations/qa/business',{method:'POST',body:JSON.stringify({operation,targetId,requestId:one(request),payload,reason:'  Local verification  '})}),{params:Promise.resolve({orgId:'qa'})});
 return {send,audit,setActor:(value:string)=>{actor=value;},restrictModule:()=>{allowModule=false;},denyOrigin:()=>{allowOrigin=false;}};
}
async function code(response:Promise<Response>,expected:string){const result=await response;assert.ok(!result.ok);assert.equal((await result.json()).error,expected);}
async function checked(response:Promise<Response>){const result=await response;assert.equal(result.status,200);assert.match(result.headers.get('cache-control')??'',/no-store/);return (await result.json()).result.id as string;}

test('business POST crosses policy, independent checks, transmission and client decision with explicit RPC doubles',async()=>{
 const f=fixture();
 const policy={producerId:producer,requiredLevels:['SELF_CHECK','CROSS_CHECK'],segregated:true};
 const deliveryEvidence={evidenceReference:'local-transmission'};
 const client={decision:'accepted',decidedOn:'2026-11-14',approverName:'Client QA',evidenceReference:'local-client-decision',comment:'',rejectionReason:''};
 await code(f.send('DELIVERY_POLICY',21,policy,reviewer),'GRANT_DENIED');
 await code(f.send('RECORD_DELIVERABLE_DECISION',22,client),'DELIVERY_NOT_TRANSMITTED');
 assert.equal(await checked(f.send('DELIVERY_POLICY',23,policy)),delivery);
 assert.equal(await checked(f.send('DELIVERY_POLICY',23,policy)),delivery);
 await code(f.send('DELIVERY_POLICY',23,{...policy,segregated:false}),'IDEMPOTENCY_CONFLICT');
 await code(f.send('SEND_DELIVERABLE',24,deliveryEvidence),'DELIVERY_NOT_APPROVED');
 f.setActor(producer);
 const self=await checked(f.send('START_GATE',25,{targetType:'deliverable',templateId:templateSelf}));
 await checked(f.send('SAVE_GATE',26,{answers:[{criterionId:'test',value:'yes'}]},self));
 await checked(f.send('DECIDE_GATE',27,{decision:'GO'},self));
 const peer=await checked(f.send('START_GATE',28,{targetType:'deliverable',templateId:templatePeer}));
 await checked(f.send('SAVE_GATE',29,{answers:[{criterionId:'test',value:'yes'}]},peer));
 await code(f.send('DECIDE_GATE',30,{decision:'GO'},peer),'SEGREGATION_DENIED');
 f.setActor(reviewer);
 await checked(f.send('DECIDE_GATE',31,{decision:'GO'},peer));
 await code(f.send('SEND_DELIVERABLE',32,{}),'CLIENT_TRANSMISSION_EVIDENCE_REQUIRED');
 assert.equal(await checked(f.send('SEND_DELIVERABLE',33,deliveryEvidence)),delivery);
 assert.equal(await checked(f.send('SEND_DELIVERABLE',33,deliveryEvidence)),delivery);
 assert.equal(await checked(f.send('RECORD_DELIVERABLE_DECISION',34,client)),delivery);
 assert.equal(await checked(f.send('RECORD_DELIVERABLE_DECISION',34,client)),delivery);
 await code(f.send('RECORD_DELIVERABLE_DECISION',35,{...client,decision:'rejected'}),'IMMUTABLE_CLIENT_DECISION');
 assert.deepEqual(f.audit.map(x=>x.operation),['DELIVERY_POLICY','START_GATE','SAVE_GATE','DECIDE_GATE','START_GATE','SAVE_GATE','DECIDE_GATE','SEND_DELIVERABLE','RECORD_DELIVERABLE_DECISION']);
 assert.deepEqual(f.audit.slice(-2).map(x=>x.evidence),['local-transmission','local-client-decision']);
 assert.deepEqual(f.audit.filter(x=>x.operation==='DECIDE_GATE').map(x=>x.actor),[producer,reviewer]);
 f.restrictModule();
 await code(f.send('SEND_DELIVERABLE',36,deliveryEvidence),'ENTITLEMENT_DENIED');
 f.denyOrigin();
 await code(f.send('SEND_DELIVERABLE',37,deliveryEvidence),'FORBIDDEN');
 assert.equal(f.audit.length,9);
});

test('the production SQL retains the guards, lock and audit that the local RPC double models',()=>{
 const sql=readFileSync('supabase/migrations/20261013062046_p6one_conservative_gate_decisions.sql','utf8');
 for(const [operation,guard] of [['DELIVERY_POLICY','ADMIN'],['SEND_DELIVERABLE','SHARE'],['RECORD_DELIVERABLE_DECISION','APPROVE']]){
  assert.ok(sql.includes(`WHEN '${operation}' THEN\n PERFORM p6one_delivery.target_guard(p_tenant,'deliverable',p_target,'${guard}')`));
 }
 assert.match(sql,/PERFORM p6one_delivery.audit\(p_tenant,p_operation/);
 assert.match(sql,/INSERT INTO p6one_delivery.commands VALUES\(p_tenant,auth.uid\(\),p_request/);
 assert.match(sql,/IMMUTABLE_CLIENT_DECISION/);
});
