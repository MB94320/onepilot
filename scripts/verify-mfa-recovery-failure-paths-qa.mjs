/** QA fault injection and real API negative paths. Reuses an explicitly known
 * disposable NON-Founder fixture; no business grants, simulated JWT or secrets printed. */
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { randomBytes,createHash,createHmac } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import sharp from 'sharp';
const jsQR=createRequire(import.meta.url)('../.env.qa.mfa.tools/node_modules/jsqr');
const subject='f62c8e37-17f5-4fca-9de2-567db8b2d186';
const gateway='http://127.0.0.1:56430',app='http://localhost:3002';
const password=randomBytes(32).toString('base64url'),jar=new Map(),verdicts={};
let stage='fixture-identity';
function check(name,pass){verdicts[name]=pass?'PASS':'FAIL';console.log(`${name}=${verdicts[name]}`);if(!pass)throw new Error(name);}
const transport=async(input,init)=>{
 try {const url=new URL(typeof input==='string'?input:input.url);if(url.origin!==gateway)return new Response('{}',{status:403});return await fetch(input,{...init,redirect:'error',signal:AbortSignal.timeout(15000)});}
 catch{return new Response('{}',{status:503,headers:{'content-type':'application/json'}});}
};
const admin=createClient(gateway,process.env.P6ONE_QA_AUTH_ADMIN_TOKEN,{auth:{persistSession:false,autoRefreshToken:false,debug:false},global:{fetch:transport}});
const client=createServerClient(gateway,'qa-public-transport-only',{auth:{autoRefreshToken:false,debug:false},global:{fetch:transport},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:items=>items.forEach(({name,value})=>value?jar.set(name,value):jar.delete(name))}});
async function api(action,body){
 const result=await fetch(`${app}/api/mfa-recovery/${action}`,{method:body?'POST':'GET',redirect:'manual',headers:{Cookie:[...jar].map(([name,value])=>`${name}=${value}`).join('; '),Origin:app,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(25000)});
 for(const cookie of result.headers.getSetCookie()){const pair=cookie.split(';')[0],index=pair.indexOf('=');if(index>0){const name=pair.slice(0,index),value=pair.slice(index+1);if(value)jar.set(name,value);else jar.delete(name);}}
 const text=await result.text();let data;try{data=JSON.parse(text);}catch{data={};}return{status:result.status,data,image:result.headers.get('content-type')?.includes('image/svg+xml')?text:null};
}
function totp(secret,offset=0){let bits='';for(const char of secret.replace(/=+$/,''))bits+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(char).toString(2).padStart(5,'0');const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)+offset));const mac=createHmac('sha1',Buffer.from(bits.match(/.{8}/g).map(byte=>parseInt(byte,2)))).update(counter).digest(),position=mac.at(-1)&15;return((mac.readUInt32BE(position)&0x7fffffff)%1000000).toString().padStart(6,'0');}
function sql(id,statement){
 if(!/^[0-9a-f-]{36}$/.test(id))throw new Error('QA_REQUEST_ID_INVALID');
 const input=`\\set ON_ERROR_STOP on\nBEGIN; DO $$ BEGIN IF current_database()<>'p6one_business_completion_20261012a' OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id='${subject}' AND raw_app_meta_data->>'p6one_mfa_fixture'='true') OR EXISTS(SELECT 1 FROM public.platform_superadmins WHERE user_id='${subject}') OR NOT EXISTS(SELECT 1 FROM p6one_admin.mfa_recovery_requests WHERE id='${id}' AND subject_id='${subject}') THEN RAISE EXCEPTION 'DEDICATED_NON_FOUNDER_ONLY'; END IF; END $$;\n${statement}\nCOMMIT;`;
 const result=spawnSync('docker',['exec','-i','supabase_db_p6one-v18-lot0-restore','psql','-X','-w','-U','postgres','-d','p6one_business_completion_20261012a','-At','-v','ON_ERROR_STOP=1'],{input,encoding:'utf8',windowsHide:true,maxBuffer:1024*1024});
 if(result.status!==0)throw new Error('QA_FIXTURE_SQL_REFUSED');return result.stdout;
}
try{
 const identity=await admin.auth.admin.getUserById(subject);
 const scope=spawnSync('docker',['exec','-i','supabase_db_p6one-v18-lot0-restore','psql','-X','-w','-U','postgres','-d','p6one_business_completion_20261012a','-At','-c',`SELECT current_database()='p6one_business_completion_20261012a' AND EXISTS(SELECT 1 FROM auth.users WHERE id='${subject}' AND raw_app_meta_data->>'p6one_mfa_fixture'='true') AND NOT EXISTS(SELECT 1 FROM public.platform_superadmins WHERE user_id='${subject}');`],{encoding:'utf8',windowsHide:true});
 check('MFA_NEGATIVE_FIXTURE_NON_FOUNDER',identity.data.user?.app_metadata.p6one_mfa_fixture===true&&scope.status===0&&scope.stdout.trim()==='t');
 const reset=await admin.auth.admin.updateUserById(subject,{password});if(reset.error)throw new Error('QA_FIXTURE_PASSWORD_RESET_FAILED');
 const signed=await client.auth.signInWithPassword({email:identity.data.user.email,password});if(signed.error)throw new Error('QA_FIXTURE_SIGNIN_FAILED');
 const factor=await client.auth.mfa.enroll({factorType:'totp',friendlyName:'QA negative-path factor',issuer:'P6ONE QA'});if(factor.error)throw new Error('QA_FIXTURE_ENROLL_FAILED');
 const verified=await client.auth.mfa.challengeAndVerify({factorId:factor.data.id,code:totp(factor.data.totp.secret)});if(verified.error)throw new Error('QA_FIXTURE_VERIFY_FAILED');
 const codes=await api('codes-generate',{});check('MFA_RECOVERY_CODES_API_GENERATED_ONCE',codes.status===200&&codes.data.codes.length===8&&codes.data.shownOnce===true);
 check('MFA_RECOVERY_CODES_ONLY_COUNT_READABLE',(await api('codes-status')).data.remaining===8);
 stage='concurrency-cancel-resume';
 const starts=await Promise.all([api('start',{reason:'PHONE_CHANGED'}),api('start',{reason:'PHONE_CHANGED'})]);
 check('MFA_CONCURRENT_START_SINGLE_REQUEST',starts.every(item=>item.status===200)&&starts[0].data.id===starts[1].data.id);
 const id=starts[0].data.id;
 check('MFA_RECOVERY_CODE_INVALID_REJECTED',(await api('authorize-code',{id,code:randomBytes(32).toString('base64url')})).status===409);
 check('MFA_SELF_APPROVAL_REFUSED',(await api('approve',{id})).status===403);
 const cancelled=await api('cancel',{id});check('MFA_CANCELLED_NO_ACCESS_RELEASE',cancelled.data.state==='CANCELLED');
 check('MFA_CANCEL_IDEMPOTENT',(await api('cancel',{id})).data.state==='CANCELLED');
 check('MFA_CANCELLED_CHALLENGE_REFUSED',(await api('challenge',{id})).status===409);
 check('MFA_CANCELLED_CONSUME_REFUSED',(await api('verify-challenge',{id,challenge:randomBytes(32).toString('base64url')})).status===409);
 check('MFA_RESUME_REQUIRES_NEW_APPROVAL',(await api('resume',{id})).data.state==='REQUESTED');
 check('MFA_RECOVERY_CODE_VALID',(await api('authorize-code',{id,code:codes.data.codes[0]})).data.state==='WAITING_SECURITY_DELAY');
 await api('cancel',{id});await api('resume',{id});
 check('MFA_RECOVERY_CODE_CONSUMED_REJECTED',(await api('authorize-code',{id,code:codes.data.codes[0]})).status===409);
 const approved=await admin.rpc('p6one_mfa_recovery_control',{p_action:'operator_approve_fixture',p_actor:null,p_session:null,p_input:{id,approval_reference:'QA-FIXTURE-NEGATIVE-PATHS-20261021'}});check('MFA_QA_FIXTURE_OPERATOR_APPROVAL',!approved.error&&approved.data.state==='WAITING_SECURITY_DELAY');
 stage='expired-challenge-fault-injection';
 const challenge=randomBytes(32).toString('base64url');
 // Explicit QA fault injection only: expired test timestamps, not a shortened
 // production policy or a fabricated real recovery/history proof.
 sql(id,`UPDATE p6one_admin.mfa_recovery_requests SET state='CHALLENGE_ISSUED',security_ready_at=clock_timestamp()-interval '1 second',challenge_hash='${createHash('sha256').update(challenge).digest('hex')}',challenge_issued_at=clock_timestamp()-interval '11 minutes',challenge_expires_at=clock_timestamp()-interval '1 minute' WHERE id='${id}';`);
 check('MFA_EXPIRED_CHALLENGE_REFUSED',(await api('verify-challenge',{id,challenge})).status===409);
 const unchanged=await admin.auth.admin.mfa.listFactors({userId:subject});check('MFA_EXPIRED_CHALLENGE_NO_FACTOR_REVOKED',!unchanged.error&&unchanged.data.factors.some(item=>item.id===factor.data.id));
 stage='concurrent-consume';
 const issued=await api('challenge',{id});check('MFA_CHALLENGE_AFTER_EXPIRED_REISSUED',issued.status===200);
 const results=await Promise.all([api('verify-challenge',{id,challenge:issued.data.challenge}),api('verify-challenge',{id,challenge:issued.data.challenge})]);
 check('MFA_CONCURRENT_CONSUME_EXACTLY_ONE',results.filter(item=>item.status===200).length===1&&results.some(item=>item.status!==200));
 const relogin=await client.auth.signInWithPassword({email:identity.data.user.email,password});if(relogin.error)throw new Error('QA_FIXTURE_RELOGIN_FAILED');
 stage='reenrollment-recovery';
 const enrolls=await Promise.all([api('enroll',{id}),api('enroll',{id})]);check('MFA_CONCURRENT_ENROLL_EXACTLY_ONE',enrolls.filter(item=>item.status===200).length===1);
 check('MFA_LOST_QR_RESET_UNVERIFIED_ONLY',(await api('reset-enrollment',{id})).data.state==='REENROLLMENT_REQUIRED');
 const replacement=await api('enroll',{id});if(replacement.status!==200)throw new Error('QA_NEW_ENROLL_FAILED');
 const image=await sharp(Buffer.from(replacement.image)).resize(640,640).flatten({background:'#fff'}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const decoded=jsQR(new Uint8ClampedArray(image.data),image.info.width,image.info.height);if(!decoded)throw new Error('QA_QR_DECODE_FAILED');const secret=new URL(decoded.data).searchParams.get('secret');
 check('MFA_PREMATURE_QUARANTINE_RELEASE_REFUSED',(await api('complete',{id})).status===409);
 check('MFA_INVALID_NEW_TOTP_REFUSED',(await api('verify-factor',{id,code:totp(secret,-10)})).status===409);
 const complete=await api('verify-factor',{id,code:totp(secret)});check('MFA_NEGATIVE_FIXTURE_COMPLETED',complete.data.state==='COMPLETED');
 const repeats=await Promise.all([api('complete',{id}),api('complete',{id})]);check('MFA_COMPLETE_IDEMPOTENT',repeats.every(item=>item.status===200&&item.data.state==='COMPLETED'));
 check('MFA_RECOVERY_STATE_AFTER_F5',(await api('state')).data.state==='COMPLETED');
 const totals=sql(id,`SELECT jsonb_build_object('revocations',(SELECT count(*) FROM p6one_admin.mfa_recovery_audit_events WHERE request_id='${id}' AND event='FACTOR_REVOCATION_CONFIRMED'),'completions',(SELECT count(*) FROM p6one_admin.mfa_recovery_audit_events WHERE request_id='${id}' AND event='RECOVERY_COMPLETED'),'audit',(SELECT count(*) FROM p6one_admin.mfa_recovery_audit_events WHERE request_id='${id}'),'outbox',(SELECT count(*) FROM p6one_admin.mfa_recovery_notification_outbox o JOIN p6one_admin.mfa_recovery_audit_events a ON a.id=o.audit_id WHERE a.request_id='${id}' AND o.delivery_state='PENDING'));`);
 const counts=JSON.parse(totals.split('\n').find(line=>line.startsWith('{')));check('MFA_AUDIT_NO_DUPLICATE_SENSITIVE_TRANSITION',counts.revocations===1&&counts.completions===1);check('MFA_NOTIFICATION_OUTBOX_COMPLETE',counts.audit>0&&counts.audit===counts.outbox);
 check('MFA_NO_SECRET_IN_AUDIT_RESPONSE',!JSON.stringify((await api(`timeline?id=${id}`)).data).includes(secret));
 console.log(JSON.stringify({stage:'COMPLETE',fixtureSubject:subject,recoveryId:id,verdicts,founderTouched:false}));
}catch(error){console.log(JSON.stringify({stage,result:'FAIL',failure:error.message,verdicts}));process.exitCode=2;}
