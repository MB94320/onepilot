import assert from 'node:assert/strict';
import test from 'node:test';
import { connectExistingQaAdmin, existingServiceRoleCredential } from '../../scripts/connect-mfa-qa-auth-admin.mjs';

const nonsecret = 'NONSECRET_UNIT_TEST_ONLY';
const config = `consumers:\n  - username: anon\n    keyauth_credentials:\n      - key: NOT_THE_ADMIN\n  - username: service_role\n    keyauth_credentials:\n      - key: ${nonsecret}\n`;

function runtime(args, database = 'p6one_business_completion_20261012a') {
  if (args.at(-1) === 'GOTRUE_DB_DATABASE_URL') return `postgres://supabase_db_p6one-v18-lot0-restore/${database}`;
  if (args.at(-1) === 'KONG_DECLARATIVE_CONFIG') return '/home/kong/kong.yml';
  if (args.at(-1) === '/home/kong/kong.yml') return config;
  assert.fail('unexpected command');
}

test('selects only existing service_role consumer, not anon or unresolved interpolation', () => {
  assert.equal(existingServiceRoleCredential(config), nonsecret);
  assert.equal(existingServiceRoleCredential('consumers: []'), null);
  assert.equal(existingServiceRoleCredential('consumers: [{username: service_role, keyauth_credentials: [{key: "${UNRESOLVED}"}]}]'), null);
  assert.throws(() => existingServiceRoleCredential('consumers: [{username: service_role, keyauth_credentials: [{key: ONE}, {key: TWO}]}]'));
});

test('reads preexisting request-transformer literals without requiring consumers', () => {
  // Deliberately invalid header/signature: parser-only fixture, never an Auth
  // credential, never signed and never sent to any server.
  const payload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
  const literal = `eyJNOT_REAL.${payload}.NOT_A_SIGNATURE`;
  const source = JSON.stringify({ services: [{ plugins: [{ name: 'request-transformer', config: { add: { headers: [`Authorization:Bearer ${literal}`] }, replace: { headers: [`Authorization:Bearer ${literal}`] } } }] }] });
  assert.equal(existingServiceRoleCredential(source), literal);
});

test('never selects user-session tokens or malformed literals', () => {
  for (const claims of [{ role: 'anon' }, { role: 'service_role', sub: 'USER_SESSION_NOT_ADMIN_CREDENTIAL' }]) {
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const source = JSON.stringify({ services: [{ plugins: [{ name: 'request-transformer', config: { replace: { querystring: [`apikey:eyJNOT_REAL.${payload}.NOT_A_SIGNATURE`] } } }] }] });
    assert.equal(existingServiceRoleCredential(source), null);
  }
  assert.equal(existingServiceRoleCredential('services: [{plugins: [{name: request-transformer, config: {add: {headers: ["Authorization:Bearer eyJINVALID.PAYLOAD.SIGNATURE"]}}}]}]'), null);
});

test('rejects wrong database before reading any credential', async () => {
  let calls = 0;
  const result = await connectExistingQaAdmin({ run: (_command, args) => { calls++; return runtime(args, 'OTHER'); }, verify: () => assert.fail('verification forbidden'), persist: () => assert.fail('write forbidden') });
  assert.equal(calls, 1);
  assert.equal(result.source, 'UNVERIFIED_QA_BINDING');
});

test('validates against QA Auth before connecting and reports no credential', async () => {
  const calls = [];
  const result = await connectExistingQaAdmin({
    run: (_command, args) => runtime(args),
    verify: async ({ env }) => { assert.equal(env.P6ONE_QA_AUTH_ADMIN_TOKEN, nonsecret); calls.push('verify'); return { configured: true, adminAuthorized: true }; },
    persist: async (value) => { assert.equal(value, nonsecret); calls.push('persist'); },
  });
  assert.deepEqual(calls, ['verify', 'persist']);
  assert.equal(result.connected, true);
  assert.ok(!JSON.stringify(result).includes(nonsecret));
});

test('refusal or reflected runtime error never persists or leaks values', async () => {
  const denied = await connectExistingQaAdmin({ run: (_command, args) => runtime(args), verify: async () => ({ configured: true, adminAuthorized: false }), persist: () => assert.fail('write forbidden') });
  assert.equal(denied.adminAuthorized, false);
  const failed = await connectExistingQaAdmin({ run: () => { throw new Error(nonsecret); } });
  assert.equal(failed.source, 'NOT_VERIFIED');
  assert.ok(!JSON.stringify([denied, failed]).includes(nonsecret));
});
