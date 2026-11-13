import assert from 'node:assert/strict';
import { createHmac,randomBytes,randomUUID } from 'node:crypto';
import { readFileSync,writeFileSync } from 'node:fs';
import { createRequire,Module } from 'node:module';
import { AsyncLocalStorage } from 'node:async_hooks';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { createServer } from 'node:http';
import { notificationWebhook } from './mfa-production-notifications.mjs';
import { sql,target,runtimeState,refreshTestCredentials,project } from './mfa-production-like-runtime.mjs';

// Only this approved disposable target. No real identity, QA credential or secret
// lookup, no synthesized user JWT. Tokens come from official GoTrue logins.
refreshTestCredentials();
const state=runtimeState();
const logical='https://mfa.production-like.example.com';
const app='https://app.production-like.example.com';
const nativeFetch=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
  const value=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
  if(value.origin!==logical) throw new Error('MFA_TEST_EXTERNAL_TRANSPORT_REFUSED');
  const physical=value.pathname.startsWith('/auth/v1/')?state.auth:value.pathname.startsWith('/rest/v1/')?state.rest:null;
  if(!physical) throw new Error('MFA_TEST_PATH_REFUSED');
  value.protocol='http:';value.host=new URL(physical).host;
  value.pathname=value.pathname.replace(/^\/(auth|rest)\/v1/,'');
  return nativeFetch(value,init);
};
Object.assign(process.env,{NODE_ENV:'production',P6ONE_MFA_RECOVERY_ENVIRONMENT:'production',P6ONE_MFA_RECOVERY_ENABLED:'1',
 NEXT_PUBLIC_SUPABASE_URL:logical,P6ONE_MFA_RECOVERY_AUTH_ORIGIN:logical,P6ONE_MFA_RECOVERY_DATABASE:target,SUPABASE_SERVICE_ROLE_KEY:state.admin});
delete process.env.P6ONE_QA_AUTH_ADMIN_TOKEN;delete process.env.P6ONE_LOCAL_QA;

// Test adapters load the ACTUAL handler/service. Only Next cookie context and
// physical transport are supplied by the harness; all policy/SQL/Auth is real.
const require=createRequire(import.meta.url);const ts=require('typescript');
const context=new AsyncLocalStorage();
const originalLoad=Module._load;const originalResolve=Module._resolveFilename;
Module._resolveFilename=function(request,parent,...args){return originalResolve.call(this,request.startsWith('@/')?resolve('src',request.slice(2)):request,parent,...args);};
Module._load=function(request,parent,...args){
 if(request==='server-only') return {};
 if(request==='@/lib/supabase/server') return {createClient:async()=>context.getStore()};
 return originalLoad.call(this,request,parent,...args);
};
Module._extensions['.ts']=(mod,filename)=>mod._compile(ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);
const {NextRequest}=require('next/server');
const route=require(resolve('src/app/api/mfa-recovery/[action]/route.ts'));
const {deliverMfaNotifications}=require(resolve('src/lib/server/auth/mfaRecoveryNotifications.ts'));
const remaining=process.argv.includes('--remaining');
const checks=remaining?JSON.parse(readFileSync(resolve(project,'proofs-partial.json'),'utf8')).checks:[];let stage='init';
function check(name,value){assert.equal(!!value,true,name);if(!checks.some(p=>p.name===name)){checks.push({name,status:'PASS'});console.log(`${name}=PASS`);}}
const quote=value=>`'${String(value).replaceAll("'","''")}'`;
const json=value=>`${quote(JSON.stringify(value))}::jsonb`;
function query(text){return sql(text).split('\n').at(-1);}
function advance(seconds){sql(`UPDATE p6one_admin.mfa_test_clock SET offset_seconds=offset_seconds+${Number(seconds)}`);}
function resetRate(subject){sql(`DELETE FROM p6one_admin.mfa_recovery_rate_limits WHERE subject_id=${quote(subject)}::uuid`);}
function totp(secret){const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits='';for(const c of secret.replaceAll('=','').toUpperCase())bits+=alphabet.indexOf(c).toString(2).padStart(5,'0');
 const key=Buffer.from(bits.match(/.{8}/g).map(v=>parseInt(v,2)));const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const h=createHmac('sha1',key).update(b).digest();return ((h.readUInt32BE(h.at(-1)&15)&0x7fffffff)%1000000).toString().padStart(6,'0');}
const client=()=>createClient(logical,state.anon,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,debug:false}});
const admin=createClient(logical,state.admin,{auth:{persistSession:false,autoRefreshToken:false,debug:false}});
async function root(action,input={},actor=null,session=null){const r=await admin.rpc('p6one_mfa_recovery_control',{p_action:action,p_actor:actor,p_session:session,p_input:input});if(r.error)throw new Error(`ROOT_${action}_FAILED_${r.status}`);return r.data;}
async function call(who,action,body,method=body===undefined?'GET':'POST'){
 const request=new NextRequest(`${app}/api/mfa-recovery/${action}`,{method,headers:{Origin:app,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})});
 const response=await context.run(who.client,()=>route[method](request,{params:Promise.resolve({action:action.split('?')[0]})}));
 const content=await response.text();let data={};try{data=JSON.parse(content);}catch{}
 return {status:response.status,data,content,headers:response.headers};
}
async function identity(label,platform=false){
 const password=randomBytes(32).toString('base64url');const email=`fixture-${label}-${Date.now()}@hardening.invalid`;
 const made=await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{mfa_production_like_fixture:true}});
 assert.equal(made.error,null,'fixture auth create');const id=made.data.user.id;const sdk=client();
 assert.equal((await sdk.auth.signInWithPassword({email,password})).error,null,'fixture normal login');
 const old=await sdk.auth.mfa.enroll({factorType:'totp',friendlyName:'Disposable hardening factor'});assert.equal(old.error,null,'fixture enroll');
 assert.equal((await sdk.auth.mfa.challengeAndVerify({factorId:old.data.id,code:totp(old.data.totp.secret)})).error,null,'fixture MFA verification');
 if(platform)sql(`INSERT INTO public.platform_superadmins(user_id,status)VALUES(${quote(id)}::uuid,'active')`);
 const who={id,email,password,client:sdk,oldFactor:old.data.id,oldSeed:old.data.totp.secret,newSeed:null};
 const enroll=sdk.auth.mfa.enroll.bind(sdk.auth.mfa);sdk.auth.mfa.enroll=async args=>{const result=await enroll(args);if(result.data?.totp)who.newSeed=result.data.totp.secret;return result;};
 return who;
}
async function session(who){return (await who.client.auth.getSession()).data.session;}
async function probe(token,path='mfa_probe?select=id',method='GET',body={}){
 const r=await globalThis.fetch(`${logical}/rest/v1/${path}`,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})});
 return r.status;
}
async function drain(transport=localTransport){
 let total=0;for(let i=0;i<20;i++){const r=await deliverMfaNotifications((action,input)=>root(action,input),transport);total+=r.sent;if(!r.sent&&!r.failed)break;}return total;
}
let mailSink;
const localTransport=notificationWebhook({endpoint:'https://notify.production-like.example.com/security',origin:'https://notify.production-like.example.com',credential:'synthetic-test-transport-only',
 fetcher:async(_url,init)=>nativeFetch('http://127.0.0.1:56534/security',init)});
let subject,authority,other,first=[],codes=[];
try{
 stage='deployment';const deployment=await root('deployment');
 check('MFA_PROD_ACTUAL_DB_POLICY_24H',deployment.database===target&&deployment.delay_seconds===86400&&deployment.guard_hook==='public.p6one_mfa_recovery_guard');
 sql(`CREATE TABLE IF NOT EXISTS p6one_admin.mfa_test_clock(offset_seconds bigint NOT NULL);
 DELETE FROM p6one_admin.mfa_test_clock;INSERT INTO p6one_admin.mfa_test_clock VALUES(0);
 CREATE OR REPLACE FUNCTION p6one_admin.mfa_recovery_now() RETURNS timestamptz LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT clock_timestamp()+make_interval(secs=>offset_seconds) FROM p6one_admin.mfa_test_clock $$;
 REVOKE ALL ON TABLE p6one_admin.mfa_test_clock FROM PUBLIC,anon,authenticated,service_role;`);
 sql(`CREATE TABLE IF NOT EXISTS p6one_admin.mfa_test_mail_sink(id uuid PRIMARY KEY,payload jsonb NOT NULL);
 REVOKE ALL ON TABLE p6one_admin.mfa_test_mail_sink FROM PUBLIC,anon,authenticated,service_role;`);
 mailSink=createServer(async(req,res)=>{
  try{let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)throw new Error('too large');}
   const message=JSON.parse(body);assert.equal(req.headers.authorization,'Bearer synthetic-test-transport-only');
   assert.equal(req.headers['idempotency-key'],message.idempotencyKey);
   assert.match(message.recipient,/@hardening\.invalid$/);assert.match(message.idempotencyKey,/^[0-9a-f-]{36}$/);
   sql(`INSERT INTO p6one_admin.mfa_test_mail_sink VALUES(${quote(message.idempotencyKey)}::uuid,${json(message)}) ON CONFLICT(id)DO NOTHING`);
   res.writeHead(202).end('{}');
  }catch{res.writeHead(400).end('{}');}
 });await new Promise(resolve=>mailSink.listen(56534,'127.0.0.1',resolve));
 if(!remaining){
 stage='identities';subject=await identity('subject',true);authority=await identity('authority',true);other=await identity('other');
 const old=await session(subject);const oldToken=old.access_token;
 check('MFA_PROD_NORMAL_REST',await probe(oldToken)===200);check('MFA_PROD_NORMAL_RPC',await probe(oldToken,'rpc/mfa_probe_rpc','POST')===200);
 const authorizationsBefore=query(`SELECT p6one_admin.mfa_recovery_permissions_snapshot(${quote(subject.id)}::uuid)`);
 stage='codes';const generated=await call(subject,'codes-generate',{});assert.equal(generated.status,200);
 first=generated.data.codes;check('MFA_PROD_CODES_STRONG_AND_ONCE',first.length===8&&first.every(c=>/^[A-Za-z0-9_-]{43}$/.test(c))&&!(await call(subject,'codes-status')).data.codes);
 const regenerated=await call(subject,'codes-generate',{});assert.equal(regenerated.status,200);codes=regenerated.data.codes;
 check('MFA_PROD_CODES_REGEN_REVOKES_OLD',Number(query(`SELECT count(*) FROM p6one_admin.mfa_recovery_codes WHERE subject_id=${quote(subject.id)}::uuid AND revoked_at IS NOT NULL`))===8);
 check('MFA_PROD_CODES_HASH_ONLY',query(`SELECT bool_and(length(digest)=64) FROM p6one_admin.mfa_recovery_codes WHERE subject_id=${quote(subject.id)}::uuid`)==='t');
 stage='start';const started=await call(subject,'start',{reason:'LOST_AUTHENTICATOR',code:codes[0]});assert.equal(started.status,200);const id=started.data.id;
 check('MFA_PROD_QUARANTINE_REST',await probe(oldToken)===403);check('MFA_PROD_QUARANTINE_RPC',await probe(oldToken,'rpc/mfa_probe_rpc','POST')===403);
 check('MFA_PROD_EXISTING_SESSION_BLOCKED',await probe(oldToken)===403);
 check('MFA_PROD_DELAY_NOT_5_MIN',Date.parse(started.data.readyAt)-Date.parse(started.data.requestedAt)>=86400000);
 check('MFA_PROD_TOO_EARLY_REFUSED',(await call(subject,'challenge',{id})).status===409);
 check('MFA_PROD_PREMATURE_FINALIZE_REFUSED',(await call(subject,'complete',{id})).status===409);
 const wrong=await call(other,`state?id=${id}`);const absent=await call(other,`state?id=${randomUUID()}`);
 check('MFA_PROD_ENUMERATION_RESISTANCE',wrong.status===absent.status&&wrong.data.message===absent.data.message);
 check('MFA_PROD_OTHER_ACCOUNT_REFUSED',wrong.status===404);
 check('MFA_PROD_ADMIN_NOT_PLATFORM',(await call(other,'approve',{id})).status!==200);
 const s=await session(subject);const claims=JSON.parse(Buffer.from(s.access_token.split('.')[1],'base64url').toString('utf8'));
 const wrongTenant=await root('state',{id,tenant_id:randomUUID()},subject.id,claims.session_id);
 check('MFA_PROD_CROSS_TENANT_REFUSED',!!wrongTenant.error);
 const otherClaims=JSON.parse(Buffer.from((await session(other)).access_token.split('.')[1],'base64url').toString('utf8'));
 check('MFA_PROD_DIRECT_CONTROL_RPC_REFUSED',await probe((await session(other)).access_token,'rpc/p6one_mfa_recovery_control','POST',
  {p_action:'state',p_actor:other.id,p_session:otherClaims.session_id,p_input:{}})===403);
 stage='rate-limits';resetRate(other.id);const bursts=await Promise.all(Array.from({length:8},()=>call(other,'start',{reason:'INVALID'})));
 check('MFA_PROD_RATE_BURST_DURABLE',bursts.filter(x=>x.status===429).length===3);
 check('MFA_PROD_RATE_OTHER_ACCOUNT_ISOLATED',(await call(subject,'state')).status===200);
 check('MFA_PROD_RATE_COUNTER_PERSISTED',Number(query(`SELECT attempts FROM p6one_admin.mfa_recovery_rate_limits WHERE subject_id=${quote(other.id)}::uuid AND action_class='recovery'`))===8);
 advance(901);check('MFA_PROD_RATE_WINDOW_RESET',(await call(other,'start',{reason:'INVALID'})).status===400);
 // Invalid reason returns a generic error; it must NOT stay rate-limited.
 stage='challenge';await drain();advance(86400);resetRate(subject.id);
 const issued=await call(subject,'challenge',{id});assert.equal(issued.status,200);const challenge=issued.data.challenge;
 advance(601);check('MFA_PROD_CHALLENGE_EXPIRED',(await call(subject,'verify-challenge',{id,challenge})).status===409);
 const reissued=await call(subject,'challenge',{id});assert.equal(reissued.status,200);
 // Two simultaneous consumes: only one may revoke. No duplicate provider action.
 const raced=await Promise.all([call(subject,'verify-challenge',{id,challenge:reissued.data.challenge}),call(subject,'verify-challenge',{id,challenge:reissued.data.challenge})]);
 check('MFA_PROD_CHALLENGE_CONCURRENCY',raced.filter(x=>x.status===200).length===1);
 check('MFA_PROD_OLD_FACTOR_REVOKED',!(await admin.auth.admin.mfa.listFactors({userId:subject.id})).data.factors.some(f=>f.id===subject.oldFactor));
 check('MFA_PROD_OLD_TOTP_REJECTED',!!(await subject.client.auth.mfa.challengeAndVerify({factorId:subject.oldFactor,code:totp(subject.oldSeed)})).error);
 check('MFA_PROD_OLD_SESSION_ABSENT',query(`SELECT count(*) FROM auth.sessions WHERE id=${quote(claims.session_id)}::uuid`)==='0');
 check('MFA_PROD_STALE_TOKEN_BLOCKED',await probe(oldToken)===403);
 stage='reenrollment';assert.equal((await subject.client.auth.signInWithPassword({email:subject.email,password:subject.password})).error,null);
 check('MFA_PROD_REPLAY_CONSUMED_REFUSED',(await call(subject,'verify-challenge',{id,challenge:reissued.data.challenge})).status!==200);
 check('MFA_PROD_F5_SERVER_STATE',(await call(subject,`state?id=${id}`)).data.state==='REENROLLMENT_REQUIRED');
 const image=await call(subject,'enroll',{id});check('MFA_PROD_REAL_HANDLER_ENROLLMENT_IMAGE',image.status===200&&image.content.includes('<svg')&&!image.content.includes(subject.newSeed));
 const verified=await call(subject,'verify-factor',{id,code:totp(subject.newSeed)});assert.equal(verified.status,200);
 check('MFA_PROD_RECOVERY_COMPLETED',verified.data.state==='COMPLETED');const replacement=await session(subject);
 check('MFA_PROD_NEW_SESSION_AAL2',JSON.parse(Buffer.from(replacement.access_token.split('.')[1],'base64url').toString('utf8')).aal==='aal2');
 check('MFA_PROD_ACCESS_RESTORED',await probe(replacement.access_token)===200&&await probe(replacement.access_token,'rpc/mfa_probe_rpc','POST')===200);
 check('MFA_PROD_NO_STALE_SESSION_BYPASS_AFTER_COMPLETION',await probe(oldToken)===403);
 check('MFA_PROD_PERMISSIONS_UNCHANGED',authorizationsBefore===query(`SELECT p6one_admin.mfa_recovery_permissions_snapshot(${quote(subject.id)}::uuid)`));
 stage='notifications';await drain();
 const delivered=JSON.parse(query('SELECT coalesce(jsonb_agg(payload),\'[]\') FROM p6one_admin.mfa_test_mail_sink'));
 check('MFA_PROD_LOCAL_TRANSPORT_DELIVERED',delivered.length>0);
 check('MFA_PROD_OUTBOX_ACK',Number(query("SELECT count(*) FROM p6one_admin.mfa_recovery_notification_outbox WHERE delivery_state='SENT'"))===delivered.length);
 check('MFA_PROD_NO_SECRET_IN_NOTIFICATIONS',delivered.every(m=>![...codes,...first,subject.oldSeed,subject.newSeed,state.admin].some(secret=>JSON.stringify(m).includes(secret))));
 // Reset only the private clock, not production policy, between independent scenarios.
 sql('UPDATE p6one_admin.mfa_test_clock SET offset_seconds=0');resetRate(subject.id);resetRate(other.id);
 stage='code-replay';check('MFA_PROD_CONSUMED_RECOVERY_CODE_REJECTED',(await call(subject,'start',{reason:'LOST_AUTHENTICATOR',code:codes[0]})).status===404);
 check('MFA_PROD_REVOKED_RECOVERY_CODE_REJECTED',(await call(subject,'start',{reason:'LOST_AUTHENTICATOR',code:first[0]})).status===404);
 check('MFA_PROD_CODES_REVOKE',(await call(subject,'codes-revoke',{})).status===200&&(await call(subject,'codes-status')).data.remaining===0);
 }else{subject=await identity('remaining-subject');authority=await identity('remaining-authority',true);other=await identity('remaining-other');}
 stage='assisted';const assisted=await identity('assisted',true);const assistedStart=await call(assisted,'start',{reason:'PHONE_CHANGED'});assert.equal(assistedStart.status,200);const assistedId=assistedStart.data.id;
 check('MFA_PROD_NO_SELF_APPROVAL',(await call(assisted,'approve',{id:assistedId})).status===404);
 check('MFA_PROD_APPROVAL_REQUIRES_IDENTITY',(await call(authority,'approve',{id:assistedId})).status===404);
 const identitySent=await call(assisted,'identity-start',{id:assistedId});assert.equal(identitySent.status,200);
 let otp;
 for(let i=0;i<20&&!otp;i++){
  const listing=await (await nativeFetch(`${state.mail}/api/v1/messages`)).json();
  const match=listing.messages?.find(m=>m.To?.some(to=>to.Address===assisted.email));
  if(match){const message=await (await nativeFetch(`${state.mail}/api/v1/message/${match.ID}`)).json();otp=(message.Text||'').match(/\b\d{6}\b/)?.[0];}
  if(!otp)await new Promise(resolve=>setTimeout(resolve,300));
 }
 assert.ok(otp,'local identity OTP delivered');
 check('MFA_PROD_IDENTITY_LOCAL_VERIFIED',(await call(assisted,'identity-verify',{id:assistedId,code:otp})).status===200);
 const approval=await call(authority,'approve',{id:assistedId});assert.equal(approval.status,200);
 check('MFA_PROD_INDEPENDENT_ASSISTED_APPROVAL',query(`SELECT authority_method='PLATFORM_ASSISTED' AND approver_id<>subject_id AND security_ready_at>=approved_at+interval '24 hours' FROM p6one_admin.mfa_recovery_requests WHERE id=${quote(assistedId)}::uuid`)==='t');
 check('MFA_PROD_APPROVAL_DOUBLE_SUBMIT_REFUSED',(await call(authority,'approve',{id:assistedId})).status===409);
 check('MFA_PROD_ASSISTED_STILL_WAITING',(await call(assisted,'challenge',{id:assistedId})).status===409);
 stage='cancel';const cancelled=await call(assisted,'cancel',{id:assistedId});check('MFA_PROD_CANCELLED_RECOVERY_PROTECTED',cancelled.status===200&&await probe((await session(assisted)).access_token)===403);
 check('MFA_PROD_CANCELLED_CHALLENGE_REFUSED',(await call(assisted,'challenge',{id:assistedId})).status!==200);
 // Durable limits run before provider validation/failed workflow. Tenant input
 // cannot create a separate bucket or reset the account's server counter.
 stage='rate-matrix';
 for(const action of ['verify-challenge','authorize-code','approve','enroll','complete']){
  resetRate(other.id);let final;
  const count=action==='approve'?21:6;
  for(let i=0;i<count;i++)final=await call(other,action,{id:randomUUID(),challenge:'invalid',code:'invalid',tenant_id:randomUUID()});
  check(`MFA_PROD_RATE_${action.toUpperCase().replaceAll('-','_')}`,final.status===429);
 }
 stage='notification-failures';await drain();
 // One new outbox event, then transport outage and bounded retry.
 const current=JSON.parse(Buffer.from((await session(other)).access_token.split('.')[1],'base64url').toString('utf8'));
 await root('denied_event',{},other.id,current.session_id);
 const failed=await deliverMfaNotifications((a,b)=>root(a,b),async()=>{throw new Error('synthetic provider outage');});
 check('MFA_PROD_NOTIFICATION_FAILURE_DURABLE',failed.failed===1);
 check('MFA_PROD_NOTIFICATION_BACKOFF',(await root('notification_claim')).jobs.length===0);
 advance(121);await drain();
 await root('denied_event',{},other.id,current.session_id);
 const beforeReceipts=Number(query('SELECT count(*) FROM p6one_admin.mfa_test_mail_sink'));
 let crash=true;
 await assert.rejects(deliverMfaNotifications(async(a,b)=>{if(a==='notification_sent'&&crash){crash=false;throw new Error('synthetic crash after delivery');}return root(a,b);},localTransport));
 check('MFA_PROD_LEASE_PREVENTS_CONCURRENT_DELIVERY',(await root('notification_claim')).jobs.length===0);
 advance(121);await drain();
 check('MFA_PROD_NOTIFICATION_CRASH_IDEMPOTENT',Number(query('SELECT count(*) FROM p6one_admin.mfa_test_mail_sink'))===beforeReceipts+1);
 stage='invalid-config';sql("UPDATE p6one_admin.mfa_recovery_deployment SET database_name='incompatible_database'");
 check('MFA_PROD_DB_CONFIG_MISMATCH_FAIL_CLOSED',await probe((await session(subject)).access_token)===403&&(await call(subject,'state')).status===503);
 sql(`UPDATE p6one_admin.mfa_recovery_deployment SET database_name=${quote(target)}`);
 stage='audit';await drain();
 check('MFA_PROD_AUDIT_IMMUTABLE',(()=>{try{sql("UPDATE p6one_admin.mfa_recovery_audit_events SET evidence_reference='tamper'");return false;}catch{return true;}})());
 check('MFA_PROD_STANDARD_USER_CANNOT_DELETE_AUDIT',(()=>{try{sql('BEGIN;SET LOCAL ROLE authenticated;DELETE FROM p6one_admin.mfa_recovery_audit_events;ROLLBACK;');return false;}catch{return true;}})());
 const events=JSON.parse(query(`SELECT jsonb_agg(DISTINCT event) FROM p6one_admin.mfa_recovery_audit_events`));
 check('MFA_PROD_REQUIRED_NOTIFICATION_EVENTS',['RECOVERY_REQUESTED','RECOVERY_APPROVED','FACTOR_REVOCATION_CONFIRMED','REENROLLMENT_VERIFIED','RECOVERY_COMPLETED','ATTEMPT_DENIED','RECOVERY_CANCELLED'].every(e=>events.includes(e)));
 const auditText=query('SELECT jsonb_agg(to_jsonb(e))::text FROM p6one_admin.mfa_recovery_audit_events e');
 check('MFA_PROD_NO_SECRET_IN_AUDIT',[...codes,...first,subject.oldSeed,subject.newSeed,state.admin].filter(s=>typeof s==='string'&&s.length>0).every(secret=>!auditText.includes(secret)));
 stage='retention';advance(8*86400);const retention=await root('retention_inventory');check('MFA_PROD_RETENTION_CONFIGURABLE',retention.retentionDays===7&&retention.eligibleForArchive>0&&retention.deletionEnabled===false);
 sql('UPDATE p6one_admin.mfa_recovery_deployment SET legal_hold=true');check('MFA_PROD_RETENTION_LEGAL_HOLD',(await root('retention_inventory')).eligibleForArchive===0);
 const denied=await probe((await session(subject)).access_token,'mfa_recovery_audit_events?select=*');check('MFA_PROD_AUDIT_NOT_PUBLIC',denied!==200);
 stage='complete';console.log(JSON.stringify({checks:checks.length,status:'PASS',target}));
 writeFileSync(resolve(project,'proofs-partial.json'),JSON.stringify({target,checks,stage},null,2));
}catch(error){console.error(JSON.stringify({stage,status:'FAIL',reason:error.code==='ERR_ASSERTION'?String(error.message).split('\n')[0].slice(0,180):/^[A-Z0-9_]+$/.test(error.message)?error.message:'SANITIZED_FAILURE'}));writeFileSync(resolve(project,'proofs-partial.json'),JSON.stringify({target,checks,stage,status:'FAIL'},null,2));process.exitCode=1;}
finally{if(mailSink)await new Promise(resolve=>mailSink.close(resolve));}
