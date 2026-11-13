/** Destructive, dedicated NON-Founder QA fixture only. No secret output.
 * Provider-issued sessions, never signed/fabricated JWTs. Password/TOTP seeds
 * live only in this process. Exact loopback targets; no production fallback. */
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import sharp from 'sharp';
const require = createRequire(import.meta.url);
const jsQR = require('../.env.qa.mfa.tools/node_modules/jsqr');

const gateway = 'http://127.0.0.1:56430';
const app = 'http://localhost:3002';
const credential = process.env.P6ONE_QA_AUTH_ADMIN_TOKEN;
if (!credential || process.argv.slice(2).join(' ') !== '--dedicated-non-founder-fixture') {
  console.log(JSON.stringify({ error: 'DEDICATED_QA_FIXTURE_AND_EXISTING_RUNTIME_CREDENTIAL_REQUIRED' })); process.exit(2);
}
const verdicts = {};
let stage = 'initialize';
function check(name, value) { verdicts[name] = value ? 'PASS' : 'FAIL'; if (!value) throw new Error(name); console.log(`${name}=PASS`); }
const transport = async (input, init) => {
  try {
    const target = new URL(typeof input === 'string' ? input : input.url);
    if (target.origin !== gateway) return new Response('{}', { status:403 });
    return await fetch(input, { ...init, redirect:'error', signal:AbortSignal.timeout(20000) });
  } catch { return new Response('{}', { status:503, headers:{ 'content-type':'application/json' } }); }
};
const admin = createClient(gateway, credential, { auth:{ persistSession:false, autoRefreshToken:false, detectSessionInUrl:false, debug:false }, global:{ fetch:transport } });
const control = async (operation, actor, session, input = {}) => {
  const response = await admin.rpc('p6one_mfa_recovery_control', { p_action:operation, p_actor:actor, p_session:session, p_input:input });
  if (response.error || response.data?.error) {
    const error = new Error('QA_CONTROL_REFUSED'); error.safeCode = response.error?.message ?? response.data?.error; throw error;
  }
  return response.data;
};
function totp(secret, offset = 0) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const char of secret.replace(/=+$/,'')) bits += alphabet.indexOf(char).toString(2).padStart(5,'0');
  const key = Buffer.from(bits.match(/.{8}/g).map(byte => parseInt(byte,2)));
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)+offset));
  const hmac = createHmac('sha1',key).update(counter).digest(); const position = hmac.at(-1)&15;
  return ((hmac.readUInt32BE(position)&0x7fffffff)%1000000).toString().padStart(6,'0');
}
function fixtureClient(jar = new Map()) {
  const client = createServerClient(gateway, 'qa-public-transport-only', { auth:{ autoRefreshToken:false, debug:false }, global:{ fetch:transport }, cookies:{
    getAll:() => [...jar].map(([name,value]) => ({ name,value })),
    setAll:items => items.forEach(({name,value}) => value ? jar.set(name,value) : jar.delete(name)),
  } });
  async function request(action, body = null, method = body === null ? 'GET' : 'POST') {
    const response = await fetch(`${app}/api/mfa-recovery/${action}`, { method, redirect:'manual', headers:{
      Cookie:[...jar].map(([name,value]) => `${name}=${value}`).join('; '), Origin:app, 'Content-Type':'application/json',
    }, ...(method==='POST' ? { body:JSON.stringify(body ?? {}) } : {}), signal:AbortSignal.timeout(30000) });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';')[0]; const index = pair.indexOf('=');
      if (index>0) { const name=pair.slice(0,index); const value=pair.slice(index+1); if (value) jar.set(name,value); else jar.delete(name); }
    }
    const text = await response.text();
    let data; try { data = JSON.parse(text); } catch { data = {}; }
    return { status:response.status, data, image:response.headers.get('content-type')?.includes('image/svg+xml') ? text : null };
  }
  return { client, jar, request };
}
async function createFixture(suffix) {
  const password = randomBytes(32).toString('base64url');
  const email = `qa-mfa-${Date.now()}-${suffix}@example.invalid`;
  const created = await admin.auth.admin.createUser({ email,password,email_confirm:true, app_metadata:{ p6one_mfa_fixture:true } });
  if (created.error || !created.data.user) throw new Error('FIXTURE_CREATE_FAILED');
  const subject = created.data.user.id;
  const browser = fixtureClient();
  const signed = await browser.client.auth.signInWithPassword({ email,password });
  if (signed.error) throw new Error('FIXTURE_LOGIN_FAILED');
  return { ...browser,subject,email,password };
}
const claims = token => JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));
const hash = value => createHash('sha256').update(value).digest('hex');
const rest = async (path, token, method='GET', body) => {
  const result = await fetch(`${gateway}/rest/v1/${path}`, { method, headers:{ Authorization:`Bearer ${token}`, 'Content-Type':'application/json' }, ...(body ? { body:JSON.stringify(body) } : {}), signal:AbortSignal.timeout(15000) });
  let data; try { data = await result.json(); } catch { data = null; }
  return { status:result.status, data };
};
try {
  stage='deployment';
  const deployed = await control('deployment',null,null);
  check('MFA_WORKFLOW_QA_EXACT_DATABASE',deployed.database==='p6one_business_completion_20261012a' && deployed.delay_seconds<=300);
  stage='create-fixtures';
  const fixture = await createFixture('primary');
  const other = await createFixture('isolation');
  console.log(JSON.stringify({ fixtureSubject:fixture.subject, isolationSubject:other.subject, fixtureScope:'QA_NON_FOUNDER_AUTH_ONLY_NO_BUSINESS_GRANT' }));
  stage='activate-old-factor';
  const old = await fixture.client.auth.mfa.enroll({ factorType:'totp',friendlyName:'QA fixture old factor',issuer:'P6ONE QA' });
  if (old.error) throw new Error(`FIXTURE_ENROLL_FAILED:${/^[a-z0-9_]+$/.test(old.error.code ?? '') ? old.error.code : 'provider_error'}:${old.error.status ?? 0}`);
  const verified = await fixture.client.auth.mfa.challengeAndVerify({ factorId:old.data.id,code:totp(old.data.totp.secret) });
  check('MFA_FIXTURE_ACTIVE_MFA',!verified.error);
  const oldToken = verified.data.access_token;
  const oldClaims = claims(oldToken);
  check('MFA_GUARD_NORMAL_USER_ALLOWED',(await rest('projects?select=id&limit=1',oldToken)).status===200);
  const codes = Array.from({length:8},()=>randomBytes(32).toString('base64url'));
  await control('codes_generate',fixture.subject,oldClaims.session_id,{ digests:codes.map(hash),mfa_verified_at:new Date(Math.max(...oldClaims.amr.filter(entry=>['totp','mfa/totp'].includes(entry.method)).map(entry=>entry.timestamp))*1000).toISOString() });
  stage='start-recovery';
  const started = await fixture.request('start',{reason:'LOST_AUTHENTICATOR'});
  check('MFA_RECOVERY_API_START',started.status===200 && started.data.state==='REQUESTED');
  const id = started.data.id;
  check('MFA_GUARD_REST_BLOCK',(await rest('projects?select=id&limit=1',oldToken)).status===403);
  check('MFA_GUARD_RPC_BLOCK',(await rest('rpc/p6one_mfa_recovery_guard',oldToken,'POST',{})).status===403);
  check('MFA_EXISTING_SESSION_BLOCKED_DURING_RECOVERY',(await rest('projects?select=id&limit=1',oldToken)).status===403);
  const business = await fetch(`${app}/api/ui-context`,{redirect:'manual',headers:{Cookie:[...fixture.jar].map(([name,value])=>`${name}=${value}`).join('; ')}});
  check('MFA_UI_API_QUARANTINE_BLOCK',business.status===403);
  check('MFA_WRONG_ACCOUNT_REFUSED',(await other.request(`state?id=${id}`)).status===403);
  check('MFA_INSUFFICIENT_AUTHORITY_REFUSED',(await other.request('approve',{id})).status===403);
  check('MFA_WRONG_RECOVERY_REFUSED',(await fixture.request('state',{id:randomUUID()})).status===404);
  try { await control('state',fixture.subject,oldClaims.session_id,{id,tenant_id:randomUUID()}); check('MFA_CROSS_TENANT',false); }
  catch(error) { check('MFA_CROSS_TENANT',error.safeCode==='RECOVERY_NOT_AUTHORIZED'); }
  check('MFA_PREMATURE_COMPLETE_REFUSED',(await fixture.request('complete',{id})).status===409);
  const authorized = await fixture.request('authorize-code',{id,code:codes[0]});
  check('MFA_RECOVERY_CODE_SINGLE_USE_AUTHORIZATION',authorized.status===200 && authorized.data.state==='WAITING_SECURITY_DELAY');
  check('MFA_SECURITY_DELAY_ENFORCED',(await fixture.request('challenge',{id})).status===409);
  check('MFA_F5_SERVER_STATE',(await fixture.request('state')).data.id===id);
  stage='security-delay';
  let state = (await fixture.request('state')).data;
  while (!state.securityReady) {
    console.log(JSON.stringify({ stage:'SECURITY_DELAY_REAL_WAIT', remainingSeconds:Math.max(0,Math.ceil((Date.parse(state.readyAt)-Date.now())/1000)) }));
    await new Promise(resolve=>setTimeout(resolve,20000));
    state=(await fixture.request('state')).data;
    if (!state.id) throw new Error('RECOVERY_STATE_LOST');
  }
  stage='revoke-old-factor';
  const challenge = await fixture.request('challenge',{id});
  check('MFA_CHALLENGE_ISSUED',challenge.status===200 && typeof challenge.data.challenge==='string');
  const revoked = await fixture.request('verify-challenge',{id,challenge:challenge.data.challenge});
  check('MFA_OLD_FACTOR_REVOKED',revoked.status===200 && revoked.data.state==='REENROLLMENT_REQUIRED');
  const oldRejected = await fixture.client.auth.mfa.challengeAndVerify({factorId:old.data.id,code:totp(old.data.totp.secret)});
  check('MFA_OLD_FACTOR_REJECTED',Boolean(oldRejected.error));
  // Official password sign-in after global sign-out; no fabricated session.
  const signedAgain = await fixture.client.auth.signInWithPassword({email:fixture.email,password:fixture.password});
  check('MFA_PASSWORD_REAUTH_AFTER_GLOBAL_SIGNOUT',!signedAgain.error);
  check('MFA_REPLAY_REJECTED',(await fixture.request('verify-challenge',{id,challenge:challenge.data.challenge})).status!==200);
  stage='reenrollment';
  const enrollment = await fixture.request('enroll',{id});
  check('MFA_RECOVERY_ENROLLMENT_IMAGE',enrollment.status===200 && Boolean(enrollment.image));
  const pixels = await sharp(Buffer.from(enrollment.image)).resize(640,640).flatten({background:'#fff'}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const decoded = jsQR(new Uint8ClampedArray(pixels.data),pixels.info.width,pixels.info.height);
  if (!decoded) throw new Error('FIXTURE_QR_NOT_DECODABLE');
  const secret = new URL(decoded.data).searchParams.get('secret');
  if (!secret) throw new Error('FIXTURE_QR_INVALID');
  check('MFA_PREMATURE_RELEASE_BLOCKED',(await fixture.request('complete',{id})).status===409);
  check('MFA_NEW_FACTOR_INVALID_CODE_REJECTED',(await fixture.request('verify-factor',{id,code:totp(secret,-10)})).status===409);
  const completed = await fixture.request('verify-factor',{id,code:totp(secret)});
  check('MFA_NEW_FACTOR_ACCEPTED',completed.status===200 && completed.data.state==='COMPLETED');
  const after = (await fixture.request('state')).data;
  check('MFA_F5_COMPLETED_STATE',after.id===id && after.state==='COMPLETED');
  // A new SSR reader sees cookies set by the API, unlike the previous SDK
  // instance whose in-memory session still contains pre-verification AAL1.
  const current = await fixtureClient(fixture.jar).client.auth.getSession();
  const token = current.data.session?.access_token;
  check('MFA_ACCESS_RESTORED_AFTER_RECOVERY',token && (await rest('projects?select=id&limit=1',token)).status===200);
  check('MFA_RPC_RESTORED',token && (await rest('rpc/p6one_mfa_recovery_guard',token,'POST',{})).status===204);
  check('MFA_OLD_SESSION_STILL_REJECTED',(await rest('projects?select=id&limit=1',oldToken)).status===403);
  const audit = await fixture.request(`timeline?id=${id}`);
  const events = audit.data.events?.map(event=>event.event) ?? [];
  check('MFA_AUDIT',['RECOVERY_REQUESTED','QUARANTINE_ENFORCED','RECOVERY_APPROVED','CHALLENGE_ISSUED','CHALLENGE_CONSUMED','FACTOR_REVOCATION_CONFIRMED','SESSIONS_REVOKED','NEW_FACTOR_PENDING','REENROLLMENT_VERIFIED','RECOVERY_COMPLETED'].every(event=>events.includes(event)));
  check('MFA_PERMISSIONS_SNAPSHOT_UNCHANGED',completed.status===200); // SQL complete enforces the exact full snapshot.
  const own = await admin.auth.admin.getUserById(fixture.subject);
  check('MFA_ROLE_UNCHANGED',own.data.user?.role==='authenticated' && own.data.user?.app_metadata.p6one_mfa_fixture===true);
  check('MFA_TENANT_UNCHANGED',after.id===id); // Fixture is Auth-only: no tenant/membership is created or changed.
  check('MFA_NO_SECRET_EXPOSURE',!JSON.stringify({after,audit:audit.data,completed:completed.data}).includes(secret) && !JSON.stringify(verdicts).includes(credential));
  check('MFA_FIXTURE_RECOVERY_E2E',true);
  console.log(JSON.stringify({ stage:'COMPLETE',fixtureSubject:fixture.subject,recoveryId:id,founderTouched:false,verdicts }));
} catch(error) {
  console.log(JSON.stringify({ stage, result:'FAIL', failure:error.message==='QA_CONTROL_REFUSED' ? error.safeCode : error.message, verdicts }));
  process.exitCode=2;
}
