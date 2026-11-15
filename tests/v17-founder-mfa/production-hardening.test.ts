import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  assertRecoveryDatabasePolicy, productionRecoveryRequired, recoveryAdminTargetAllowed,
  recoveryDeploymentPolicy, withRecoveryDatabasePolicy, type RecoveryEnvironment,
} from '../../src/lib/auth/mfaRecoveryDeployment.ts';

// Entirely synthetic configuration. NO network, environment file or credential.
const production: RecoveryEnvironment = {
  NODE_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
  P6ONE_MFA_RECOVERY_ENVIRONMENT: 'production', P6ONE_MFA_RECOVERY_ENABLED: '1',
  P6ONE_MFA_RECOVERY_AUTH_ORIGIN: 'https://example.supabase.co', P6ONE_MFA_RECOVERY_DATABASE: 'postgres',
};
const qa = { NODE_ENV: 'development', NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:56430' };
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const policy = recoveryDeploymentPolicy(production)!;
const database = {
  database: 'postgres', auth_origin: 'https://example.supabase.co', delay_seconds: 86400, environment: 'production',
  guard_hook: 'public.p6one_mfa_recovery_guard', rate_limit_enforced: true, policy_version: 'mfa-production-v1',
};

test('production requires explicit binding and fixes delay at 24h, QA remains local dev/test only', () => {
  assert.equal(policy.securityDelaySeconds, 86400);
  assert.equal(policy.kind, 'production');
  assert.equal(recoveryDeploymentPolicy(qa)?.securityDelaySeconds, 300);
  assert.equal(recoveryDeploymentPolicy({ ...qa, NODE_ENV: 'test' })?.kind, 'qa');
  assert.equal(recoveryDeploymentPolicy({ NODE_ENV: 'development' }), null);
});

test('production cannot select QA even with every local flag enabled', () => {
  for (const overrides of [
    { NODE_ENV: 'production' }, { VERCEL_ENV: 'production' }, { VERCEL_ENV: 'preview' },
    { VERCEL: '1' }, { P6ONE_MFA_RECOVERY_ENVIRONMENT: 'production' },
  ]) assert.throws(() => recoveryDeploymentPolicy({ ...qa, P6ONE_LOCAL_QA: '1', ...overrides }));
});

test('production flag removal cannot disable the business recovery gate', () => {
  assert.equal(productionRecoveryRequired({ NODE_ENV: 'production', P6ONE_MFA_RECOVERY_ENABLED: '0' }), true);
  assert.equal(productionRecoveryRequired({ VERCEL_ENV: 'production' }), true);
  for (const value of [undefined, '0', 'false', '']) {
    assert.throws(() => recoveryDeploymentPolicy({ ...production, P6ONE_MFA_RECOVERY_ENABLED: value }));
    assert.throws(() => recoveryDeploymentPolicy({ ...production, P6ONE_MFA_RECOVERY_ENVIRONMENT: value }));
  }
});

test('QA configuration and short delay values are rejected on production before credential loading', () => {
  for (const overrides of [
    { P6ONE_LOCAL_QA: '1' }, { P6ONE_QA_AUTH_ADMIN_TOKEN: 'synthetic-not-a-credential' },
    { P6ONE_MFA_RECOVERY_SECURITY_DELAY_SECONDS: '300' }, { P6ONE_MFA_RECOVERY_SECURITY_DELAY_SECONDS: '86400.0' },
    { P6ONE_MFA_RECOVERY_DATABASE: 'p6one_business_completion_20261012a' },
    { P6ONE_MFA_RECOVERY_DATABASE: 'staging' }, { VERCEL_ENV: 'preview' },
  ]) assert.throws(() => recoveryDeploymentPolicy({ ...production, ...overrides }));
  assert.equal(recoveryDeploymentPolicy({ ...production, P6ONE_MFA_RECOVERY_SECURITY_DELAY_SECONDS: '86400' })?.securityDelaySeconds, 86400);
});

test('Preview must bind to an isolated DEV project and keeps the strict attestation and delay', async () => {
  const ref = 'syntheticrecipealpha';
  const authOrigin = 'https://' + ref + '.supabase.co';
  const key = 'sb_publishable_isolated_test_fixture';
  const preview: RecoveryEnvironment = {
    ...production, VERCEL_ENV: 'preview', P6ONE_MFA_RECOVERY_ENVIRONMENT: 'preview',
    P6ONE_PREVIEW_SUPABASE_PROJECT_REF: ref, NEXT_PUBLIC_SUPABASE_URL: authOrigin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key, NEXT_PUBLIC_SUPABASE_ANON_KEY: key,
    P6ONE_MFA_RECOVERY_AUTH_ORIGIN: authOrigin,
  };
  const enabled = recoveryDeploymentPolicy(preview)!;
  assert.equal(enabled.authOrigin, authOrigin);
  assert.equal(enabled.securityDelaySeconds, 86400);
  assert.equal(productionRecoveryRequired({ VERCEL_ENV: 'preview', P6ONE_MFA_RECOVERY_ENABLED: '0' }), true);
  for (const overrides of [
    { P6ONE_MFA_RECOVERY_ENABLED: '0' },
    { P6ONE_MFA_RECOVERY_ENVIRONMENT: 'production' },
    { P6ONE_PREVIEW_SUPABASE_PROJECT_REF: undefined },
    { NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_secret_fixture' },
    { P6ONE_PREVIEW_SUPABASE_PROJECT_REF: 'eqoddpmvxxfykumnvill', NEXT_PUBLIC_SUPABASE_URL: 'https://eqoddpmvxxfykumnvill.supabase.co', P6ONE_MFA_RECOVERY_AUTH_ORIGIN: 'https://eqoddpmvxxfykumnvill.supabase.co' },
    { P6ONE_QA_AUTH_ADMIN_TOKEN: 'synthetic-not-a-credential' },
    { P6ONE_MFA_RECOVERY_SECURITY_DELAY_SECONDS: '300' },
    { VERCEL_ENV: 'production' },
  ]) assert.throws(() => recoveryDeploymentPolicy({ ...preview, ...overrides }), /RECOVERY_DEPLOYMENT_UNAVAILABLE/);

  let calls = 0;
  const operation = async () => { calls++; };
  await assert.rejects(withRecoveryDatabasePolicy(enabled, async () => database, operation));
  await assert.rejects(withRecoveryDatabasePolicy(enabled, async () => ({ ...database, auth_origin: authOrigin, delay_seconds: 300 }), operation));
  assert.equal(calls, 0);
  await withRecoveryDatabasePolicy(enabled, async () => ({ ...database, auth_origin: authOrigin }), operation);
  assert.equal(calls, 1);
});

test('a feature flag and HTTPS URL alone do not authorize a production recovery', () => {
  assert.throws(() => recoveryDeploymentPolicy({ NODE_ENV: 'development', NEXT_PUBLIC_SUPABASE_URL: production.NEXT_PUBLIC_SUPABASE_URL, P6ONE_MFA_RECOVERY_ENABLED: '1' }));
  assert.throws(() => recoveryDeploymentPolicy({ ...production, P6ONE_MFA_RECOVERY_DATABASE: undefined }));
  assert.throws(() => recoveryDeploymentPolicy({ ...production, P6ONE_MFA_RECOVERY_AUTH_ORIGIN: undefined }));
  assert.throws(() => recoveryDeploymentPolicy({ ...production, P6ONE_MFA_RECOVERY_AUTH_ORIGIN: 'https://other.supabase.co' }));
});

test('malformed URLs, userinfo, local targets and non-root origins are rejected', () => {
  for (const url of [
    'invalid', 'http://example.supabase.co', 'https://localhost', 'https://127.0.0.1', 'https://169.254.169.254',
    'https://[::1]', 'https://example.internal', 'https://u:p@example.supabase.co', 'https://example.supabase.co:8443',
    'https://example.supabase.co/auth', 'https://example.supabase.co/?secret=x', 'https://example.supabase.co/#fragment',
  ]) assert.throws(() => recoveryDeploymentPolicy({ ...production, NEXT_PUBLIC_SUPABASE_URL: url, P6ONE_MFA_RECOVERY_AUTH_ORIGIN: url }));
  for (const suffix of ['/auth', '?x=1', '#x']) assert.throws(() => recoveryDeploymentPolicy({ ...qa, NEXT_PUBLIC_SUPABASE_URL: qa.NEXT_PUBLIC_SUPABASE_URL + suffix, P6ONE_MFA_RECOVERY_ENABLED: '1' }));
});

test('QA SQL, shorter DB delay and a different DB fail the production attestation', () => {
  assert.doesNotThrow(() => assertRecoveryDatabasePolicy(policy, database));
  for (const value of [null, [], {}, Object.create(database), { database: 'p6one_business_completion_20261012a', delay_seconds: 300 },
    { ...database, database: 'other' }, { ...database, delay_seconds: 300 },
    { ...database, delay_seconds: '86400' }, { ...database, delay_seconds: 86401 },
    { ...database, environment: 'qa' }, { ...database, auth_origin: 'https://other.supabase.co' }, { ...database, policy_version: undefined },
    { ...database, guard_hook: '' }, { ...database, rate_limit_enforced: false },
  ]) assert.throws(() => assertRecoveryDatabasePolicy(policy, value));
});

test('privileged transport allows only canonical admin, logout and control RPC operations', () => {
  for (const path of ['/auth/v1/admin/users/unit-user/factors', '/auth/v1/logout?scope=global', '/rest/v1/rpc/p6one_mfa_recovery_control']) {
    assert.equal(recoveryAdminTargetAllowed(policy.authOrigin, new URL(path, policy.authOrigin)), true);
  }
  for (const url of ['https://other.supabase.co/auth/v1/admin/users',
    'https://u:p@example.supabase.co/auth/v1/admin/users',
    'https://example.supabase.co/rest/v1/private_data', 'https://example.supabase.co/storage/v1/object',
    'https://example.supabase.co/rest/v1/rpc/arbitrary', 'https://example.supabase.co/auth/v1/admin/../../token',
    'https://example.supabase.co/auth/v1/logout#sensitive',
  ]) assert.equal(recoveryAdminTargetAllowed(policy.authOrigin, new URL(url)), false);
});

test('runtime enforces DB attestation before any production control action', () => {
  const source = read('src/lib/server/auth/mfaRecoveryRuntime.ts');
  assert.match(source, /withRecoveryDatabasePolicy\(policy, async/);
  assert.ok(source.indexOf("p_action: 'deployment'") < source.indexOf('p_action: action'));
  assert.match(source, /if \(qa && !credential\)/);
  assert.match(source, /qa \? process.env.P6ONE_QA_AUTH_ADMIN_TOKEN : process.env.SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(source, /redirect: 'error'/);
  assert.doesNotMatch(source, /console\.|jwt\.sign|process\.env\.NEXT_PUBLIC_.*(?:TOKEN|SERVICE_ROLE)/);
});

test('production-like execution never performs an action when DB policy is unavailable or QA', async () => {
  let actions = 0;
  for (const evidence of [null, {}, { database: 'postgres', delay_seconds: 300 }]) {
    await assert.rejects(withRecoveryDatabasePolicy(policy, async () => evidence, async () => ++actions));
  }
  await assert.rejects(withRecoveryDatabasePolicy(policy, async () => { throw new Error('synthetic unavailable'); }, async () => ++actions));
  assert.equal(actions, 0);
});

test('production-like operations recheck policy every time, preserve results and propagate operation failure', async () => {
  const calls: string[] = [];
  const run = () => withRecoveryDatabasePolicy(policy, async () => { calls.push('probe'); return database; }, async () => { calls.push('operation'); return 'result'; });
  assert.equal(await run(), 'result');
  assert.equal(await run(), 'result');
  assert.deepEqual(calls, ['probe', 'operation', 'probe', 'operation']);
  await assert.rejects(withRecoveryDatabasePolicy(policy, async () => database, async () => { throw new Error('synthetic operation failed'); }));
});

test('unchanged local QA operations do not require the production-only DB handshake', async () => {
  let probes = 0;
  const result = await withRecoveryDatabasePolicy(recoveryDeploymentPolicy(qa)!, async () => { probes++; return null; }, async () => 'local-result');
  assert.equal(probes, 0);
  assert.equal(result, 'local-result');
});

test('proxy calls the recovery gate and does not use the feature flag as a production bypass', () => {
  const source = read('src/proxy.ts');
  assert.match(source, /if \(recoveryGateRequired\(\) && !isRecoveryPath/);
  assert.doesNotMatch(source, /qaRecovery|P6ONE_MFA_RECOVERY_ENABLED/);
});

test('unknown and other-account recovery return indistinguishable public status and no internal diagnostic', () => {
  const source = read('src/app/api/mfa-recovery/[action]/route.ts');
  assert.match(source, /safeStatus === 403 \? 404 : safeStatus/);
  assert.match(source, /'Retry-After': '900'/);
  assert.doesNotMatch(source, /error.message|safeCode\s*[,}]/);
});
