import assert from "node:assert/strict";
import {createHash,createHmac} from "node:crypto";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
const target={
 projectRef:"rstazhtzkfftspusooqc",organizationId:"d3600000-0000-4000-8002-000000000000",
 projectId:"7fdf2ecd-818e-498c-89c1-123f42bbd7da",taskId:"d3600000-0000-4000-8002-000000000007",
 projectCode:"PRJ-2026-001",taskCode:"T-2026-001",
};
const origin="https://"+target.projectRef+".supabase.co";
const canonicalSha=bytes=>createHash("sha256").update(bytes.toString("utf8").replace(/\r\n/g,"\n")).digest("hex");
const digests={
 plan:"f93d1b4cc396256ad3b0b0afe652d10a0ac91e54dc3fecd782887962cdc808ae",
 open:"5b893fad4b7961336fc2e386e86bb9e4f7af2041d9215543d0c07265a454b4a0",
 close:"eb76f35f2476698aef85afb5e9859952202b195417a31ba87bc2b165f6e476b9",
};
const contractIds=[
 "ab2c7a35-b623-4bd2-ab32-33c50973ff83","4681358d-7426-4e5d-94d6-7c4752e47c42",
 "9aa63905-cbe1-4723-bffd-a91ad1a86e3f","247e99d1-ae03-45c1-8c6f-5150d525f1af",
 "09788d48-7d21-468f-8b91-961f391a7b0e","eef3c347-4c55-4f39-809d-3f1505924aae",
];
const absenceDecision=(row,action)=>({
 name:"p6one_hr_decide_absence",
 args:{p_id:row.id,p_expected_updated_at:row.updated_at,p_action:action,p_comment:"Recette synthétique P6ONE Absences novembre 2026"},
});

const files=new URL("./",import.meta.url);
const writer="9db4a390-9530-414d-aade-5a5758688fc1";
const approver="4b83c11c-1209-4bfe-b752-2737c7fe63b9";
const auditActions=["submitted","manager_approve","hr_approve"];
const readFields="id,organization_id,employee_id,absence_type_id,balance_id,start_date,end_date,start_period,end_period,status,updated_at,submitted_at,manager_reviewed_at,manager_reviewed_by,hr_reviewed_at,hr_reviewed_by,approved_at,requested_amount,is_archived";

export async function plan(manifestPath){
 const raw=await readFile(resolve(manifestPath));
 assert.equal(canonicalSha(raw),digests.plan,"Unexpected synthetic cohort manifest.");
 const input=JSON.parse(raw);
 assert.equal(input.projectRef,target.projectRef);
 assert.equal(input.organizationId,target.organizationId);
 assert.equal(input.projectId,target.projectId);
 assert.equal(input.taskId,target.taskId);
 assert.equal(input.submitActorId,writer);
 assert.equal(input.deciderActorId,approver);
 for(const phase of ["open","close"]){
  const stored=await readFile(new URL("nexa-absence-cohort-"+phase+".sql",files));
  assert.equal(canonicalSha(stored),digests[phase]);
 }
 const requests=input.fixture.map(item=>item.request);
 assert.equal(requests.length,3);
 assert.equal(new Set(requests.map(command=>command.args.p_id)).size,3);
 return {requests,receiptCount:contractIds.length,minutes:20,contracts:contractIds,openSha:digests.open,closeSha:digests.close};
}

export async function runNexaAbsenceHarness(clients,{expiresAt,manifestPath}){
 const verifiedPlan=await plan(manifestPath);
 const deadline=Date.parse(expiresAt);
 assert.ok(Number.isFinite(deadline)&&deadline>Date.now()&&deadline<=Date.now()+verifiedPlan.minutes*60_000);
 const ensureTime=()=>assert.ok(Date.now()<deadline,"The cohort policy window closed.");
 const expectResult=(result)=>{if(result.error)throw Error("The scoped application command failed: "+(result.error.code??"UNKNOWN"));return result.data;};
 const verifySession=async(client,id,label,scopes)=>{
  ensureTime();
  assert.equal(typeof client?.from,"function");
  const user=expectResult(await client.auth.getUser()).user;
  assert.equal(user?.id,id);
  assert.equal(user?.email,"nexa-conseil."+label+"@demo360.example.test");
  assert.equal(user?.app_metadata?.p6one_demo360_bootstrap,target.projectRef+"/"+target.organizationId+"/"+label);
  const assurance=expectResult(await client.auth.mfa.getAuthenticatorAssuranceLevel());
  assert.equal(assurance.currentLevel,"aal2");
  for(const action of scopes)
   assert.equal(expectResult(await client.rpc("p6one_authorize",{p_organization_id:target.organizationId,p_module_key:"resources",p_permission_key:action})),true);
  const contracts=expectResult(await client.from("hr_employee_contracts").select("id").eq("organization_id",target.organizationId));
  assert.deepEqual(contracts.map(row=>row.id).sort(),[...verifiedPlan.contracts].sort());
  assert.deepEqual(expectResult(await client.from("hr_absence_balances").select("id").eq("organization_id",target.organizationId).limit(1)),[]);
 };
 await Promise.all([
  verifySession(clients.submitter,writer,"writer",["READ","WRITE"]),
  verifySession(clients.approver,approver,"approver",["READ","WRITE","VALIDATE","APPROVE"]),
 ]);
 const observed=[];
 const read=async(client,id)=>{
  ensureTime();
  return expectResult(await client.from("hr_absence_requests").select(readFields).eq("organization_id",target.organizationId).eq("id",id).maybeSingle());
 };
 for(const descriptor of verifiedPlan.requests){
  ensureTime();
  const id=descriptor.args.p_id;
  // Refuse to alter a record different from the one created by this recipe.
  assert.equal(await read(clients.submitter,id),null,"A request already exists. Read its audit before resuming.");
  assert.equal(expectResult(await clients.submitter.rpc(descriptor.name,descriptor.args)),id);
  let row=await read(clients.approver,id);
  for(const [key,value]of Object.entries(descriptor.args.p_values)){
   if(Object.hasOwn(row,key))assert.equal(row[key],value);
  }
  assert.equal(row.balance_id,null);
  assert.equal(row.is_archived,false);
  assert.equal(Number(row.requested_amount),1);
  assert.ok(row.submitted_at);
  for(const [step,status,actorField,dateField]of [
   ["manager_approve","manager_approved","manager_reviewed_by","manager_reviewed_at"],
   ["hr_approve","approved","hr_reviewed_by","hr_reviewed_at"],
  ]){
   ensureTime();
   const action=absenceDecision(row,step);
   assert.equal(expectResult(await clients.approver.rpc(action.name,action.args)),id);
   row=await read(clients.approver,id);
   assert.equal(row.status,status);
   assert.equal(row[actorField],approver);
   assert.ok(row[dateField]);
   assert.equal(row.balance_id,null);
  }
  assert.ok(row.approved_at);
  const audit=expectResult(await clients.approver.from("hr_absence_approvals").select("request_id,action,next_status,actor_user_id,created_at")
    .eq("organization_id",target.organizationId).eq("request_id",id).order("created_at",{ascending:true}));
  assert.deepEqual(audit.map(event=>event.action),auditActions);
  assert.deepEqual(audit.map(event=>event.actor_user_id),[writer,approver,approver]);
  assert.ok(audit.every(event=>event.request_id===id&&typeof event.created_at==="string"));
  observed.push({id,status:row.status,audit:3,balance:null});
 }
 return {projectId:target.projectId,requestCount:observed.length,observed};
}


function totp(secret){
 const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
 const bits=[...secret.replace(/=+$/,"")].map(character=>alphabet.indexOf(character).toString(2).padStart(5,"0")).join("");
 const key=Buffer.from(bits.match(/.{8}/g).map(byte=>parseInt(byte,2)));
 const counter=Buffer.alloc(8);
 counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const hash=createHmac("sha1",key).update(counter).digest();
 return ((hash.readUInt32BE(hash.at(-1)&15)&0x7fffffff)%1000000).toString().padStart(6,"0");
}

async function activate(client,credentials,id,label){
 const email="nexa-conseil."+label+"@demo360.example.test";
 const password=credentials?.password;
 const secret=credentials?.totp;
 assert.ok(credentials?.userId===id&&typeof password==="string"&&password.length>=16&&
  typeof secret==="string"&&/^[A-Z2-7]{16,128}=*$/.test(secret));
 const signed=await client.auth.signInWithPassword({email,password});
 if(signed.error||signed.data.user?.id!==id)throw Error("Synthetic sign-in rejected.");
 const factors=await client.auth.mfa.listFactors();
 const verified=factors.data?.totp?.filter(item=>item.status==="verified")??[];
 if(factors.error||verified.length!==1)throw Error("Expected one verified synthetic MFA factor.");
 const factorId=verified[0].id;
 const check=await client.auth.mfa.challenge({factorId});
 if(check.error||!check.data?.id)throw Error("Synthetic MFA challenge failed.");
 const confirm=await client.auth.mfa.verify({factorId,challengeId:check.data.id,code:totp(secret)});
 if(confirm.error)throw Error("Synthetic MFA verification failed.");
 const result=await client.auth.getUser();
 const assurance=await client.auth.mfa.getAuthenticatorAssuranceLevel();
 if(result.error||result.data.user?.id!==id||result.data.user?.email!==email||
    result.data.user?.app_metadata?.p6one_demo360_bootstrap!==target.projectRef+"/"+target.organizationId+"/"+label||
    assurance.error||assurance.data.currentLevel!=="aal2")throw Error("Synthetic AAL2 provenance rejected.");
 return client;
}

function makeClient(key,{mayWrite,actor}){
 const {createClient}=createRequire(import.meta.url)("@supabase/supabase-js");
 return createClient(origin,key,{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:"nexa-absence-"+actor},
  global:{fetch(input,init){
   const url=new URL(input instanceof Request?input.url:input);
   const method=init?.method??(input instanceof Request?input.method:"GET");
   const endpoint=url.pathname;
   const safeAuth=method==="GET"&&endpoint==="/auth/v1/user"||
    method==="POST"&&(endpoint==="/auth/v1/token"&&url.searchParams.get("grant_type")==="password"||
     endpoint==="/auth/v1/logout"&&url.searchParams.get("scope")==="local"||
     /^\/auth\/v1\/factors\/[a-f0-9-]{36}\/(challenge|verify)$/.test(endpoint));
   const safeRead=method==="GET"&&["/rest/v1/hr_absence_requests","/rest/v1/hr_absence_balances",
    "/rest/v1/hr_employee_contracts","/rest/v1/hr_absence_approvals"].includes(endpoint)&&
     url.searchParams.get("organization_id")==="eq."+target.organizationId;
   const safeRpc=method==="POST"&&(endpoint==="/rest/v1/rpc/p6one_authorize"||
     mayWrite&&endpoint==="/rest/v1/rpc/"+(actor==="writer"?"p6one_hr_save_absence":"p6one_hr_decide_absence"));
   if(url.origin!==origin||!(safeAuth||safeRead||safeRpc))throw Error("Unexpected address or method in the synthetic cohort harness.");
   return fetch(input,{...init,redirect:"error",signal:AbortSignal.timeout(10000)});
  }},
 });
}

async function readCredentialInput(){
 const parts=[];
 let count=0;
 for await(const part of process.stdin){
  count+=part.length;
  if(count>8192)throw Error("Cohort credential input rejected.");
  parts.push(part);
 }
 let text=Buffer.concat(parts).toString("utf8").replace(/^\uFEFF/,"");
 const values=JSON.parse(text);
 text="";
 parts.forEach(part=>part.fill(0));
 assert.ok(values?.projectRef===target.projectRef&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(values?.publishableKey));
 return values;
}

async function verifyPermissions(clients){
 for(const [client,actor,expected]of [
  [clients.submitter,"writer",{"READ":true,"WRITE":true,"VALIDATE":false,"APPROVE":false}],
  [clients.approver,"approver",{"READ":true,"WRITE":true,"VALIDATE":true,"APPROVE":true}],
 ]){
  for(const [action,allowed]of Object.entries(expected)){
   const result=await client.rpc("p6one_authorize",{p_organization_id:target.organizationId,p_module_key:"resources",p_permission_key:action});
   if(result.error||result.data!==allowed)throw Error("Canonical Resources capability differs for "+actor+" / "+action);
  }
  console.log("NEXA_ABSENCE_AAL2_PREFLIGHT_PASS",actor,JSON.stringify(expected));
 }
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [mode,manifestPath,expiresAt,...unexpected]=process.argv.slice(2);
 assert.ok(manifestPath&&!unexpected.length&&["--dry-run","--preflight","--run"].includes(mode));
 const result=await plan(manifestPath);
 if(mode==="--dry-run"){
  assert.equal(expiresAt,undefined);
  console.log("NEXA_ABSENCE_HARNESS_DRY_RUN_PASS",JSON.stringify({
   project:target.projectCode,task:target.taskCode,records:result.receiptCount,submissions:result.requests.length,
   decisions:result.requests.length*2,ttlMinutes:result.minutes,openSha:result.openSha,closeSha:result.closeSha,
  }));
 }else{
  const mayWrite=mode==="--run";
  if(mayWrite)assert.ok(Number.isFinite(Date.parse(expiresAt))&&Date.parse(expiresAt)>Date.now());
  else assert.equal(expiresAt,undefined);
  const credentials=await readCredentialInput();
  const clients={
   submitter:makeClient(credentials.publishableKey,{mayWrite,actor:"writer"}),
   approver:makeClient(credentials.publishableKey,{mayWrite,actor:"approver"}),
  };
  try{
   await activate(clients.submitter,credentials.writer,writer,"writer");
   await activate(clients.approver,credentials.approver,approver,"approver");
   await verifyPermissions(clients);
   if(mayWrite)console.log("NEXA_ABSENCE_CANONICAL_RPC_PASS",JSON.stringify(await runNexaAbsenceHarness(clients,{expiresAt,manifestPath})));
  }finally{
   for(const name of ["writer","approver"])if(credentials[name]){credentials[name].password="";credentials[name].totp="";}
   await Promise.allSettled(Object.values(clients).map(client=>client.auth.signOut({scope:"local"})));
   if(mayWrite)console.log("NEXA_ABSENCE_SESSIONS_CLOSED_POLICY_CLOSE_REQUIRED");
  }
 }
}
