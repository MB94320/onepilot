import { strict as assert } from 'node:assert';
import { randomBytes } from 'node:crypto';
import { handleLocalInvitationAdmission, verifyAdmissionTransport } from './admin-adm04-local-pre-auth-transport.mjs';
import { invitationAdmissionSql } from './admin-adm04-hosted-admission-control.mjs';
import { readFileSync } from 'node:fs';
import { docker } from './mfa-production-like-runtime.mjs';
import { hostedInvitationProofExpiryIsValid } from './admin-adm04-dated-recipe.mjs';

const tenant = '00000000-0000-4000-8000-000000000001';
const invitation = '00000000-0000-4000-8000-000000000002';
const outside = '00000000-0000-4000-8000-000000000003';
const issuerEmail = 'adm04-issuer@p6one.invalid';
const recipientEmail = 'adm04-recipient@p6one.invalid';
const modules = ['profile', 'projects'];
const command = 'p6_admin_invitation_command';
const publicClaim = 'p6_admin_invitation_claim_';
const reason = 'Recette synthÃƒÆ’Ã‚Â©tique locale ADM-04';

export function installAttachmentFixture(sql, dbPassword, adminTransport=false) {
  assert.match(dbPassword, /^[a-f0-9]{64}$/);
  sql(readFileSync(new URL('./sql/admin-adm04-local-attachment-fixture.sql', import.meta.url), 'utf8'), 'fixture');
  for (const name of ['admin-tenant-membership-lifecycle', 'admin-tenant-invitation-commands', 'admin-tenant-invitation-claim']) {
    sql(readFileSync(new URL(`../docs/p6one-v18/candidates/${name}.sql`, import.meta.url), 'utf8'), name);
  }
  sql(`CREATE ROLE authenticator LOGIN NOINHERIT PASSWORD '${dbPassword}'; GRANT anon,authenticated${adminTransport?',service_role':''} TO authenticator;`, 'PostgREST roles');
}

// Runs inside the internal network; nothing about the identity or captured mail
// is emitted by the host script. Only its eventual assertion results are printed.
async function createActor(email, origin, {adminCredential, existingPassword} = {}) {
  const { strict: check } = await import('node:assert');
  const { createHmac, randomBytes } = await import('node:crypto');
  const { AuthClient } = await import('@supabase/auth-js');
  const authOrigin = 'http://auth:8080';
  const auth = new AuthClient({ url: authOrigin, flowType: 'pkce', autoRefreshToken: false,
    detectSessionInUrl: false, persistSession: true });
  const password = existingPassword ?? randomBytes(24).toString('base64url');
  let confirmed;
  if (adminCredential) await createSyntheticAccount({email, password}, adminCredential);
  if (adminCredential || existingPassword) {
    confirmed = await auth.signInWithPassword({email, password});
    check.equal(confirmed.data.user?.email, email);
  } else {
    const callback = origin + '/auth/callback';
    const created = await auth.signUp({ email, password, options: { emailRedirectTo: callback } });
    check.equal(created.error, null);
    check.equal(created.data.session, null);
    const mail = 'http://mail:8025/api/v1';
    const inbox = await (await fetch(mail + '/messages')).json();
    const matching = inbox.messages.filter(entry => entry.To.some(to => to.Address === email));
    check.equal(matching.length, 1);
    const message = await (await fetch(mail + '/message/' + encodeURIComponent(matching[0].ID))).json();
    const link = new URL(message.HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&'));
    check.equal(link.origin, authOrigin);
    check.equal(link.pathname, '/verify');
    check.equal(link.searchParams.get('type'), 'signup');
    const response = await fetch(link, { redirect: 'manual' });
    check.ok([302, 303, 307].includes(response.status));
    const returned = new URL(response.headers.get('location'));
    check.equal(returned.origin + returned.pathname, callback);
    confirmed = await auth.exchangeCodeForSession(returned.searchParams.get('code'));
    check.equal(confirmed.data.user?.id, created.data.user.id);
  }
  check.equal(confirmed.error, null);
  check.ok(confirmed.data.user.email_confirmed_at);
  const aal1 = confirmed.data.session.access_token;
  const factor = await auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Recette locale ADM-04' });
  check.equal(factor.error, null);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...factor.data.totp.secret.replace(/=+$/, '')].map(character => alphabet.indexOf(character).toString(2).padStart(5, '0')).join('');
  const secret = Buffer.from(bits.match(/.{8}/g).map(byte => parseInt(byte, 2)));
  const left = 30000 - Date.now() % 30000;
  if (left < 12000) await new Promise(resolve => setTimeout(resolve, left + 300));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac('sha1', secret).update(counter).digest();
  const code = String((hash.readUInt32BE(hash.at(-1) & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
  const verified = await auth.mfa.challengeAndVerify({ factorId: factor.data.id, code });
  check.equal(verified.error, null);
  check.equal((await auth.mfa.getAuthenticatorAssuranceLevel()).data.currentLevel, 'aal2');
  return { id: confirmed.data.user.id, aal1, aal2: verified.data.access_token };
}

async function runRpcProof(recipe) {
  const { strict: check } = await import('node:assert');
  const { owner, member, email, tenant, invitation, outside, modules, command, publicClaim, reason } = recipe;
  const api = 'http://rest:3000';
  async function request(path, token, body) {
    const response = await fetch(api + path, { method: body ? 'POST' : 'GET',
      headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(10000),
    });
    return { status: response.status, data: await response.json() };
  }
  async function rpc(actor, name, args) {
    const result = await request('/rpc/' + name, actor, args);
    if (result.status !== 200) {
      const code = /^[A-Z0-9_]{3,88}$/.test(result.data.message ?? "") ? result.data.message : result.data.code;
      throw Error(`RPC_${name.toUpperCase()}_HTTP_${result.status}_${code}`);
    }
    return result.data;
  }
  async function denied(actor, name, args, expected) {
    const result = await request('/rpc/' + name, actor, args);
    if (result.status !== 403 || result.data.message !== expected) {
      const code = /^[A-Z0-9_]{3,88}$/.test(result.data.message ?? "") ? result.data.message : result.data.code;
      throw Error(`RPC_${name.toUpperCase()}_EXPECTED_${expected}_HTTP_${result.status}_${code}`);
    }
  }
  async function memberships() {
    const result = await request('/organization_members?select=organization_id,user_id,role,status', member.aal2);
    check.equal(result.status, 200);
    return result.data;
  }
  const base = { p_tenant: tenant, p_invitation: invitation };
  const init = { p_tenant: tenant, p_action: 'create_invitation', p_target: invitation, p_reason: reason,
    p_payload: { email, role: 'member', module_keys: modules } };
  check.deepEqual(await memberships(), []);
  await denied(owner.aal1, command, init, 'MFA_REQUIRED');
  const created = await rpc(owner.aal2, command, init);
  check.equal(created.status, 'pending');
  check.equal(created.email_sent, false);
  check.equal(created.sent_at, null);
  const prepared = await rpc(owner.aal2, publicClaim + 'prepare', { ...base, p_user: member.id, p_reason: reason });
  check.equal(prepared.state, 'awaiting_verification');
  check.match(prepared.token, /^[a-f0-9]{64}$/);
  await denied(owner.aal2, publicClaim + 'activate', { ...base, p_reason: reason }, 'INVITATION_PROOF_DENIED');
  const verification = { ...base, p_token: prepared.token };
  await denied(member.aal1, publicClaim + 'verify', verification, 'MFA_REQUIRED');
  await denied(owner.aal2, publicClaim + 'verify', verification, 'INVITATION_PROOF_DENIED');
  await denied(member.aal2, publicClaim + 'verify', { ...verification, p_tenant: outside }, 'INVITATION_PROOF_DENIED');
  check.equal((await rpc(member.aal2, publicClaim + 'verify', verification)).state, 'verified');
  await denied(member.aal2, publicClaim + 'verify', verification, 'INVITATION_PROOF_DENIED');
  check.deepEqual(await memberships(), []);
  await denied(member.aal2, publicClaim + 'activate', { ...base, p_reason: reason }, 'ENTITLEMENT_DENIED');
  const activated = await rpc(owner.aal2, publicClaim + 'activate', { ...base, p_reason: reason });
  check.equal(activated.state, 'activated');
  check.equal(activated.user_id, member.id);
  check.equal((await rpc(owner.aal2, publicClaim + 'status', base)).state, 'activated');
  check.deepEqual(await memberships(), [{ organization_id: tenant, user_id: member.id, role: 'member', status: 'active' }]);
  const inbox = await (await fetch('http://mail:8025/api/v1/messages')).json();
  check.equal(inbox.total, 2);
  console.log('ADM04_LOCAL_AUTH_ATTACHMENT_RPC_PASS');
}

function runInside(runner, fn, ...args) {
  const source = `const createSyntheticAccount = ${createSyntheticAccount};
    try { const result = await (${fn})(${args.map(arg => JSON.stringify(arg)).join(',')});
    if (result !== undefined) console.log(JSON.stringify(result)); } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (/^RPC_[A-Z0-9_]{1,170}$/.test(message)) console.log("ADM04_ATTACHMENT_ASSERT_" + message);
      else process.exitCode = 1;
    }`;
  return docker(['exec', '-i', runner, 'node', '--input-type=module', '-'], source);
}

const userId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

function prepareOwner(runner, sql, origin, adminCredential) {
  const owner = JSON.parse(runInside(runner, createActor, issuerEmail, origin, {adminCredential}));
  assert.match(owner.id, userId);
  // Seed the already confirmed owner's organization and licence. The recipient
  // never receives a seeded membership, grant, invitation, or proof row.
  sql(`INSERT INTO public.organizations VALUES('${tenant}','${owner.id}');
    INSERT INTO public.organization_members(organization_id,user_id,role,status) VALUES('${tenant}','${owner.id}','owner','active');
    INSERT INTO public.platform_subscriptions(organization_id,plan_version_id,is_current,status)
      VALUES('${tenant}','50000000-0000-4000-8000-000000000001',true,'active');`);
  return owner;
}

export function verifyAttachment(runner, sql, origin) {
  const owner = prepareOwner(runner, sql, origin);
  const member = JSON.parse(runInside(runner, createActor, recipientEmail, origin));
  assert.match(member.id, userId);
  assert.notEqual(member.id, owner.id);
  const result = runInside(runner, runRpcProof, { owner, member, email: recipientEmail, tenant, invitation, outside, modules, command,
    publicClaim, reason });
  if (/^ADM04_ATTACHMENT_ASSERT_RPC_[A-Z0-9_]{1,170}$/.test(result)) throw new Error(result);
  assert.equal(result, 'ADM04_LOCAL_AUTH_ATTACHMENT_RPC_PASS');

  const proof = readAttachmentProof(sql, member.id);
  console.log('ADM04_LOCAL_AUTH_ATTACHMENT_PASS', JSON.stringify({ mailCaptured: 2, invitationEmailSent: false,
    aal2: true, activated: true, wrongActorDenied: true, crossTenantDenied: true, replayDenied: true, audits: proof.audit, seats: proof.seats,
    scope: 'canonical invitation RPCs and RLS membership read on synthetic schema' }));
}

function readAttachmentProof(sql, id) {
  assert.match(id, userId);
  const proof = JSON.parse(sql(`SELECT jsonb_build_object(
    'audit',(SELECT jsonb_agg(action_key ORDER BY CASE action_key WHEN 'admin.create_invitation' THEN 1 WHEN 'admin.invitation_claim.prepare' THEN 2
      WHEN 'admin.invitation_claim.verify' THEN 3 ELSE 4 END) FROM public.canonical_audit_events WHERE organization_id='${tenant}' AND target_id='${invitation}' AND result='success'
      AND action_key IN ('admin.create_invitation','admin.invitation_claim.prepare','admin.invitation_claim.verify','admin.invitation_claim.activate')),
    'mailNotSent',(SELECT sent_at IS NULL FROM public.admin_user_invitations WHERE id='${invitation}' AND status='accepted' AND invited_user_id='${id}'),
    'seats',(SELECT jsonb_build_array(seats_used,seats_reserved,seats_available) FROM public.canonical_tenant_seats WHERE organization_id='${tenant}'),
    'membershipActive',EXISTS(SELECT FROM public.organization_members WHERE organization_id='${tenant}' AND user_id='${id}' AND role='member' AND status='active'),
    'noUnexpectedGrants',NOT EXISTS(SELECT FROM public.canonical_access_grants WHERE user_id='${id}'))`));
  assert.deepEqual(proof.audit, ['admin.create_invitation', 'admin.invitation_claim.prepare', 'admin.invitation_claim.verify', 'admin.invitation_claim.activate']);
  assert.equal(proof.mailNotSent, true);
  assert.deepEqual(proof.seats, [2, 0, 0]);
  assert.equal(proof.membershipActive, true);
  assert.equal(proof.noUnexpectedGrants, true);
  return proof;
}

async function ownerCommand({accessToken, rpc, args, withDate = false}) {
  const response = await fetch('http://rest:3000/rpc/' + rpc, {
    method: 'POST', headers: {authorization: 'Bearer ' + accessToken, 'content-type': 'application/json'},
    body: JSON.stringify(args), signal: AbortSignal.timeout(10000),
  });
  const result = await response.json();
  if (!response.ok) {
    const code = /^[A-Z0-9_]{3,88}$/.test(result.message ?? "") ? result.message : result.code;
    throw Error('RPC_' + rpc.toUpperCase() + '_HTTP_' + response.status + '_' + code);
  }
  return withDate ? {receipt:result,serverDate:response.headers.get('date')} : result;
}

export function prepareBrowserAttachment(runner, sql, origin, {preAuthTransport = false, adminCredential} = {}) {
  const owner = prepareOwner(runner, sql, origin, adminCredential);
  const base = {p_tenant: tenant, p_invitation: invitation};
  function invoke(rpc, args, withDate = false) {
    const result = runInside(runner, ownerCommand, {accessToken: owner.aal2, rpc, args, withDate});
    if (/^ADM04_ATTACHMENT_ASSERT_RPC_[A-Z0-9_]{1,170}$/.test(result)) throw new Error(result);
    return JSON.parse(result);
  }
  const pending = invoke(command, {
    p_tenant: tenant, p_action: 'create_invitation', p_target: invitation, p_reason: reason,
    p_payload: {email: recipientEmail, role: 'member', module_keys: modules},
  });
  assert.equal(pending.status, 'pending');
  assert.equal(pending.email_sent, false);
  return {
    email: recipientEmail,
    ownerId: owner.id,
    ...(preAuthTransport ? {issuePreAuthProof() {
      const {receipt:proof,serverDate} = invoke("p6_admin_invitation_pre_auth_issue", {...base, p_reason: reason}, true);
      assert.equal(hostedInvitationProofExpiryIsValid(proof.expires_at,serverDate),true);
      assert.equal(proof.organization_id, tenant);
      assert.equal(proof.invitation_id, invitation);
      assert.match(proof.code, /^[a-f0-9]{64}$/);
      return proof.code;
    }} : {}),
    issueCode(id) {
      assert.match(id, userId);
      assert.notEqual(id, owner.id);
      const prepared = invoke(publicClaim + 'prepare', {...base, p_user: id, p_reason: reason});
      assert.equal(prepared.state, 'awaiting_verification');
      assert.match(prepared.token, /^[a-f0-9]{64}$/);
      return prepared.token;
    },
    activate(id) {
      assert.match(id, userId);
      assert.equal(invoke(publicClaim + 'status', base).state, 'verified');
      assert.equal(sql(`SELECT count(*) FROM public.organization_members WHERE organization_id='${tenant}' AND user_id='${id}'`), '0');
      const activated = invoke(publicClaim + 'activate', {...base, p_reason: reason});
      assert.equal(activated.state, 'activated');
      assert.equal(activated.user_id, id);
      assert.equal(invoke(publicClaim + 'status', base).state, 'activated');
      return readAttachmentProof(sql, id);
    },
    cleanup(id) {
      assert.match(id,userId);
      const receipt=invoke("p6_admin_command",{p_scope:"tenant",p_tenant:tenant,p_action:"suspend_membership",
       p_target:id,p_reason:reason,p_payload:{}});
      assert.equal(receipt.result?.status,"suspended");
      assert.equal(sql(`SELECT count(*) FROM public.organization_members
       WHERE organization_id='${tenant}' AND user_id='${id}' AND status='active';`),'0');
      assert.equal(sql(`SELECT count(*) FROM public.canonical_audit_events
       WHERE organization_id='${tenant}' AND target_id='${id}' AND action_key='admin.suspend_membership' AND result='success';`),'1');
    },
  };
}

async function signupWithPrivateProvider({email, password}, callback) {
  const {AuthClient} = await import('@supabase/auth-js');
  const auth = new AuthClient({url: 'http://auth:8080', flowType: 'pkce',
    autoRefreshToken: false, persistSession: true, detectSessionInUrl: false});
  const result = await auth.signUp({email, password, options: {emailRedirectTo: callback}});
  if (result.error || result.data.session || result.data.user?.email !== email ||
      result.data.user.email_confirmed_at || !result.data.user.identities?.length) throw new Error('Unconfirmed signup receipt expected');
  return {userId: result.data.user.id};
}

// The credential is issued only to the disposable GoTrue. Neither the invitation
// proof nor passwords are returned to the browser or written to the recipe log.
async function createSyntheticAccount({email, password}, credential) {
  const {AuthClient} = await import('@supabase/auth-js');
  if (!/^adm04-(issuer|recipient)@p6one\.invalid$/.test(email)) throw new Error('Synthetic local recipient required');
  const client = new AuthClient({url: 'http://auth:8080', headers: {authorization: 'Bearer '+credential},
    persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
    fetch: async (input, init) => {
      if (String(input) !== 'http://auth:8080/admin/users' || init?.method !== 'POST')
        return new Response(null, {status:403});
      try { return await fetch(input, {...init, redirect:'error', signal:AbortSignal.timeout(10000)}); }
      catch { return new Response(null, {status:503}); }
    }});
  const result = await client.admin.createUser({email, password, email_confirm: true});
  if (result.error || result.data.user?.email !== email || !result.data.user.email_confirmed_at)
    throw new Error('Confirmed synthetic account receipt expected');
  return {userId: result.data.user.id, confirmed: true};
}

async function checkPrivateAdmissionSettings({email, password}) {
  const {strict: check} = await import('node:assert');
  const settings = await (await fetch('http://auth:8080/settings')).json();
  check.equal(settings.disable_signup, true);
  const attempt = await fetch('http://auth:8080/signup', {method:'POST', headers:{'content-type':'application/json'},
    body:JSON.stringify({email,password}), redirect:'error', signal:AbortSignal.timeout(10000)});
  check.equal(attempt.status, 422);
  check.equal((await attempt.json()).error_code, 'signup_disabled');
  const inbox = await (await fetch('http://mail:8025/api/v1/messages')).json();
  check.equal(inbox.total, 0);
  return true;
}

export function verifyClosedAdmissionRearm(sql, scope) {
  const prior = '00000000-0000-4000-8000-000000000005';
  const actions = ['admin.create_invitation','admin.invitation_pre_auth.issue','admin.cancel_invitation'];
  sql(`
    INSERT INTO public.admin_user_invitations
      (id,organization_id,email,intended_role,access_type,module_keys,invited_by,reason,status,ends_at,revoked_at)
      SELECT '${prior}',organization_id,email,intended_role,access_type,module_keys,invited_by,reason,'revoked',ends_at,statement_timestamp()
      FROM public.admin_user_invitations WHERE id='${invitation}';
    INSERT INTO p6one_admin_invite_claim.pre_auth_proofs
      (invitation_id,organization_id,issuer_id,recipient_email,plan_version_id,token_sha256,issued_at,expires_at)
      SELECT '${prior}','${tenant}','${scope.issuerId}','${scope.email}',plan_version_id,decode(repeat('5a',32),'hex'),
       statement_timestamp(),statement_timestamp()+interval '5 minutes'
      FROM public.platform_subscriptions WHERE organization_id='${tenant}' AND is_current;
    INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
      SELECT '${scope.issuerId}','${tenant}',action,'invitation','${prior}','success','{}'::jsonb
      FROM unnest(ARRAY[${actions.map(action => "'" + action + "'").join(',')}]) action;
    INSERT INTO p6one_admin_invite_claim.pre_auth_demo_transport(organization_id,invitation_id)
      VALUES('${tenant}','${prior}');
  `);
  const control = (phase, target, previous) => JSON.parse(sql(invitationAdmissionSql(phase,target,scope,previous)));
  const cancelled = control('status',prior);
  assert.equal(cancelled.control_enabled,false);
  assert.equal(cancelled.invitation.status,'revoked');
  assert.equal(cancelled.exact_selection,true);
  assert.throws(() => control('open',invitation),/ADM04_ADMISSION_SCOPE_MISMATCH/);
  assert.throws(() => control('rearm',invitation,outside),/ADM04_ADMISSION_PREVIOUS_SCOPE_MISMATCH/);

  sql(`UPDATE p6one_admin_invite_claim.pre_auth_control SET enabled=true WHERE singleton;`);
  assert.throws(() => control('rearm',invitation,prior),/ADM04_ADMISSION_MUST_START_CLOSED/);
  assert.equal(control('close',prior).control_enabled,false);

  sql(`UPDATE p6one_admin_invite_claim.pre_auth_proofs SET reserved_at=issued_at,auth_request_id='${outside}' WHERE invitation_id='${prior}';`);
  assert.throws(() => control('rearm',invitation,prior),/ADM04_ADMISSION_PREVIOUS_INVITATION_NOT_CLEAN/);
  sql(`UPDATE p6one_admin_invite_claim.pre_auth_proofs SET reserved_at=NULL,auth_request_id=NULL WHERE invitation_id='${prior}';`);

  sql(`UPDATE public.canonical_audit_events SET result='failure' WHERE target_id='${prior}' AND action_key='admin.cancel_invitation';`);
  assert.throws(() => control('rearm',invitation,prior),/ADM04_ADMISSION_PREVIOUS_INVITATION_NOT_CLEAN/);
  sql(`UPDATE public.canonical_audit_events SET result='success' WHERE target_id='${prior}' AND action_key='admin.cancel_invitation';`);

  const next = control('rearm',invitation,prior);
  assert.equal(next.control_enabled,false);
  assert.equal(next.exact_selection,true);
  assert.equal(next.account_count,0);
  assert.equal(next.invitation.status,'pending');
  assert.equal(control('status',prior).exact_selection,false);
  assert.equal(control('status',prior).invitation.status,'revoked');
  assert.equal(sql(`SELECT count(*) FROM public.canonical_audit_events WHERE target_id='${prior}' AND result='success';`),'3');
  assert.equal(sql(`SELECT count(*) FROM p6one_admin_invite_claim.pre_auth_proofs WHERE invitation_id='${prior}' AND reserved_at IS NULL;`),'1');
  console.log('ADM04_LOCAL_ADMISSION_REARM_CLOSED PASS');
}

export async function verifyPreAuthTransport(runner, sql, origin, {adminCredential, browser = null} = {}) {
  const fixture = prepareBrowserAttachment(runner, sql, origin, {preAuthTransport: true, adminCredential});
  const payload = {organizationId:tenant,invitationId:invitation,email:fixture.email,password:randomBytes(24).toString('base64url')};
  const scope={organizationId:tenant,issuerId:fixture.ownerId,email:fixture.email};
  const control=phase=>JSON.parse(sql(invitationAdmissionSql(phase,invitation,scope)));
  let closed=true;
  try {
    if(adminCredential) {
      assert.equal(runInside(runner,checkPrivateAdmissionSettings,{email:payload.email,password:payload.password}),'true');
      assert.equal(sql(`SELECT coalesce(has_function_privilege('anon','public.p6_admin_invitation_pre_auth_demo_reserve(uuid,uuid,text,text,uuid)','EXECUTE') OR has_function_privilege('authenticated','public.p6_admin_invitation_pre_auth_demo_reconcile(uuid,uuid,uuid,uuid)','EXECUTE'),true);`),'f');
      const before = runInside(runner, ownerCommand, {accessToken:adminCredential,rpc:'p6_admin_invitation_pre_auth_demo_reserve',
        args:{p_tenant:tenant,p_invitation:invitation,p_email:payload.email,p_code:'0'.repeat(64),p_auth_request:'00000000-0000-4000-8000-000000000004'}});
      assert.equal(before,'false');
      const initial=control('status');
      assert.equal(initial.control_enabled,false);
      assert.equal(initial.exact_selection,false);
      assert.equal(initial.exact_guard_active,true);
      assert.equal(initial.account_count,0);
      // The durable expiry is written by the dated invitation command on DEMO.
      // The disposable foundation fixture still uses its original invitation command.
      assert.throws(()=>control('open'),/22023/);
      sql( `UPDATE public.admin_user_invitations SET ends_at=statement_timestamp()+interval '19 minutes' WHERE id='${invitation}';`);
      verifyClosedAdmissionRearm(sql,scope);
      const opened=control('open');
      closed=false;
      assert.equal(opened.control_enabled,true);
      assert.equal(opened.exact_selection,true);
      assert.equal(opened.invitation.no_email,true);
      assert.equal(control('status').proof_reserved,false);
    }
    payload.code=browser?'0'.repeat(64):fixture.issuePreAuthProof();
    const next = new URL('/invitation-rattachement', origin);
    next.searchParams.set('organization', tenant);
    next.searchParams.set('invitation', invitation);
    const callback = new URL('/auth/callback', origin);
    callback.searchParams.set('intent', 'invitation-signup');
    callback.searchParams.set('next', next.pathname + next.search);
    let providerCalls = 0;
    const adapters = {
      reserve({organizationId, invitationId, email, code, authRequestId}) {
        assert.equal(email, recipientEmail);
        assert.match(organizationId, userId);
        assert.match(invitationId, userId);
        assert.match(authRequestId, userId);
        assert.match(code, /^[a-f0-9]{64}$/);
        if(adminCredential) return runInside(runner,ownerCommand,{accessToken:adminCredential,rpc:'p6_admin_invitation_pre_auth_demo_reserve',
          args:{p_tenant:organizationId,p_invitation:invitationId,p_email:email,p_code:code,p_auth_request:authRequestId}})==='true';
        // The unconfirmed fixture exercises the original private database caller.
        return sql(`BEGIN; SET LOCAL ROLE supabase_auth_admin;
          SELECT p6one_admin_invite_claim.reserve_pre_auth('${organizationId}','${invitationId}','${email}','${code}','${authRequestId}');
          COMMIT;`) === 't';
      },
      create(credentials) {
        assert.deepEqual(Object.keys(credentials).sort(), ['email', 'password']);
        providerCalls++;
        return JSON.parse(adminCredential ? runInside(runner, createSyntheticAccount, credentials, adminCredential)
          : runInside(runner, signupWithPrivateProvider, credentials, callback.href));
      },
      reconcile({organizationId,invitationId,authRequestId,userId:id}) {
        assert.match(authRequestId, userId);
        assert.match(id, userId);
        if(adminCredential){
          const args={p_tenant:organizationId,p_invitation:invitationId,p_auth_request:authRequestId,p_auth_user:id};
          const rpc='p6_admin_invitation_pre_auth_demo_reconcile';
          assert.equal(runInside(runner,ownerCommand,{accessToken:adminCredential,rpc,args:{...args,p_auth_user:outside}}),'false');
          return runInside(runner,ownerCommand,{accessToken:adminCredential,rpc,args})==='true';
        }
        // Supabase's response alone is not proof of persistence.
        return sql(`SELECT EXISTS(SELECT FROM p6one_admin_invite_claim.pre_auth_proofs p
          JOIN auth.users u ON u.id='${id}' AND lower(u.email)=p.recipient_email
          WHERE p.organization_id='${tenant}' AND p.invitation_id='${invitation}' AND p.auth_request_id='${authRequestId}'
            AND u.created_at>=p.reserved_at AND u.email_confirmed_at IS ${adminCredential ? 'NOT ' : ''}NULL
            AND NOT EXISTS(SELECT FROM public.organization_members m WHERE m.user_id=u.id AND m.organization_id=p.organization_id));`) === 't';
      },
    };
    function observe() {
      return {providerCalls,...JSON.parse(sql(`SELECT jsonb_build_object(
        'accounts',(SELECT count(*) FROM auth.users WHERE email='${recipientEmail}'),
        'memberships',(SELECT count(*) FROM public.organization_members m JOIN auth.users u ON u.id=m.user_id WHERE u.email='${recipientEmail}' AND m.status='active'),
        'reservations',(SELECT count(*) FROM p6one_admin_invite_claim.pre_auth_proofs WHERE invitation_id='${invitation}' AND reserved_at IS NOT NULL));`))};
    }
    const closeAfterReceipt=()=>{
      const current=control("close");
      assert.equal(current.control_enabled,false);
      assert.equal(current.exact_selection,true);
      assert.equal(current.proof_reserved,true);
      assert.equal(current.account_count,1);
      closed=true;
    };
    const submit=browser?()=>browser(runner,next.pathname+next.search,fixture,{payload,closeAfterReceipt,
     handle:request=>handleLocalInvitationAdmission(request,adapters),issueProof:fixture.issuePreAuthProof}):null;
    try{
      await verifyAdmissionTransport({payload, adapters, observe, confirmed: Boolean(adminCredential), submit});
    }catch(error){
      if(browser)console.error('ADM04_LOCAL_ADMISSION_COUNTS',JSON.stringify(observe()));
      throw error;
    }
    if (adminCredential) {
      const final=control('close');
      assert.equal(final.control_enabled,false);
      assert.equal(final.exact_selection,true);
      assert.equal(final.proof_reserved,true);
      assert.equal(final.account_count,1);
      closed=true;
      if(!browser){
        const member = JSON.parse(runInside(runner, createActor, recipientEmail, origin, {existingPassword:payload.password}));
        const token = fixture.issueCode(member.id);
        const verify = JSON.parse(runInside(runner, ownerCommand, {accessToken:member.aal2, rpc:publicClaim+'verify',
          args:{p_tenant:tenant,p_invitation:invitation,p_token:token}}));
        assert.equal(verify.user_id, member.id);
        assert.equal(verify.state, 'verified');
        fixture.activate(member.id);
      }
      assert.equal(sql(`SELECT count(DISTINCT action_key) FROM public.canonical_audit_events
        WHERE organization_id='${tenant}' AND target_id='${invitation}' AND result='success'
          AND action_key IN ('admin.invitation_pre_auth.issue','admin.invitation_pre_auth.reserve')`),'2');
      assert.equal(runInside(runner, checkPrivateAdmissionSettings, {email:payload.email,password:payload.password}),'true');
      const scopeRollback=new URL('../docs/p6one-v18/candidates/admin-tenant-invitation-pre-auth-demo-scope-rollback.sql',import.meta.url);
      sql(readFileSync(scopeRollback,'utf8'));
      assert.equal(control('status').exact_guard_active,false);
      assert.throws(()=>control('open'),/42501/);
      const rollback=new URL('../docs/p6one-v18/candidates/admin-tenant-invitation-pre-auth-demo-transport-rollback.sql',import.meta.url);
      sql(readFileSync(rollback,'utf8'));
      assert.equal(sql("SELECT to_regprocedure('public.p6_admin_invitation_pre_auth_demo_reserve(uuid,uuid,text,text,uuid)') IS NULL AND (SELECT NOT enabled FROM p6one_admin_invite_claim.pre_auth_control) AND (SELECT count(*) FROM p6one_admin_invite_claim.pre_auth_proofs WHERE reserved_at IS NOT NULL)=1;"),'t');
      console.log('ADM04_LOCAL_GOTRUE_ADMIN_TRANSPORT_PASS', JSON.stringify({signupDisabled:true,mailCaptured:0,restrictedRestRpc:true,rollbackVerified:true,
        boundedAdmissionClosed:true,confirmedAccountPersisted:true,assurance:'aal2',canonicalActivation:true,replayDenied:true,browser:Boolean(browser)}));
      return;
    }
    console.log('ADM04_LOCAL_PRE_AUTH_TRANSPORT_PASS', JSON.stringify({
      networkInternal: true, proofSentToProvider: false, externalMail: false, providerAccountPersisted: true,
      replayDenied: true, indeterminateReceiptNotRetried: true, membershipCreated: false,
    }));
  } finally { if(!closed) control('close'); }
}
