import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { RECOVERY_ACTIONS, recoveryAction, recoveryMessage, recoverySameOrigin, isRecoveryPath } from '../../src/lib/auth/mfaRecoveryContract.ts';

const read = (path: string) => readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
test('all public recovery handlers are explicitly enumerated, no internal admin action', () => {
  for (const action of RECOVERY_ACTIONS) assert.equal(recoveryAction(action),action);
  for (const action of ['operator_approve_fixture','deployment','claim_revocation','revocation_confirmed','__proto__','constructor','']) assert.equal(recoveryAction(action),null);
});
test('strict same-origin protection rejects missing, malformed or remote origins', () => {
  assert.equal(recoverySameOrigin('http://localhost:3002/api/mfa-recovery/start','http://localhost:3002'),true);
  for (const origin of [null,'null','https://evil.invalid','http://localhost:3000','http://127.0.0.1:3002']) assert.equal(recoverySameOrigin('http://localhost:3002/api/mfa-recovery/start',origin),false);
});
test('unknown state cannot become success or access inherited properties', () => {
  for (const state of ['__proto__','constructor','UNKNOWN','']) assert.equal(recoveryMessage(state),recoveryMessage('FAILED'));
  assert.notEqual(recoveryMessage('COMPLETED'),recoveryMessage('FAILED'));
});
test('only explicit recovery paths avoid ordinary business routing', () => {
  for (const path of ['/auth/recovery','/auth/recovery/codes','/auth/recovery/approvals','/api/mfa-recovery/state','/login','/logout']) assert.equal(isRecoveryPath(path),true);
  for (const path of ['/auth/recovery-bypass','/api/mfa-recovery-bypass','/asteria-industries/projects','/api/ui-context']) assert.equal(isRecoveryPath(path),false);
});
test('server API authenticates, verifies origin, limits payload and never exposes raw errors', () => {
  const source=read('src/app/api/mfa-recovery/[action]/route.ts');
  for (const expected of ['recoveryEnabled()','client.auth.getUser()','recoverySameOrigin','Buffer.byteLength','4096','no-store','Content-Security-Policy']) assert.ok(source.includes(expected));
  assert.ok(!source.includes('error.message'));
});
test('recovery admin is server-only, feature gated and limited to configured origin', () => {
  const source=read('src/lib/server/auth/mfaRecoveryRuntime.ts');
  for (const expected of ["import 'server-only'",'recoveryEnabled()','recoveryDeploymentPolicy(process.env)','recoveryAdminTargetAllowed(policy.authOrigin, target)',"redirect: 'error'",'debug: false']) assert.ok(source.includes(expected));
  assert.ok(!source.includes('jwt.sign')); assert.ok(!source.includes('console.'));
});
test('provider operations are official and completion never follows a failed operation', () => {
  const source=read('src/lib/server/auth/mfaRecoveryService.ts');
  for (const expected of ['admin.auth.admin.mfa.deleteFactor','admin.auth.admin.mfa.listFactors',"admin.auth.admin.signOut(accessToken, 'global')",'client.auth.mfa.challengeAndVerify',"call('provider_failure'",'randomBytes(32)','digests: codes.map(digest)']) assert.ok(source.includes(expected));
  assert.ok(!source.includes("from('mfa_factors')"));
});
test('SQL serializes quarantine against business access and binds a single-use challenge', () => {
  const source=read('supabase/migrations/20261021140738_p6one_mfa_recovery_workflow_v1_qa.sql');
  for (const expected of ['pg_advisory_xact_lock_shared','pg_advisory_xact_lock(','FOR UPDATE','mfa_recovery_one_active_subject','v_request.challenge_hash IS DISTINCT FROM',"interval '10 minutes'",'v_request.consumed_at IS NOT NULL',"interval '24 hours'","interval '5 minutes'",'GLOBAL_SIGNOUT_VERIFIED']) assert.ok(source.includes(expected));
  assert.ok(!/^\s*(?:GRANT|REVOKE|ALTER ROLE|CREATE POLICY|ALTER POLICY)\b/im.test(source));
});
test('Founder bootstrap is separately approved, private and never exposed through UI handler', () => {
  const sql=read('supabase/migrations/20261021140738_p6one_mfa_recovery_workflow_v1_qa.sql');
  assert.ok(sql.includes('MFA_FOUNDER_AUTHORIZATION_REQUIRED'));
  assert.ok(sql.includes('RECOVERY_PLATFORM_BOOTSTRAP_REQUIRED'));
  assert.ok(sql.includes("authority_method='RECOVERY_CODE'"));
  assert.ok(!read('src/lib/server/auth/mfaRecoveryService.ts').includes('INSERT INTO'));
});
test('no recovery UI persists codes or QR seed to browser storage', () => {
  for (const file of ['src/app/auth/recovery/page.tsx','src/app/auth/recovery/codes/page.tsx','src/app/auth/recovery/approvals/page.tsx']) {
    const source=read(file); assert.ok(!/localStorage|sessionStorage|console\.|otpauth|\.totp\.secret/.test(source));
  }
});
