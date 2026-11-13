import assert from 'node:assert/strict';
import test from 'node:test';
import { checkQaAuthAdmin, QA_ADMIN_ENV } from '../../scripts/mfa-qa-auth-admin.mjs';

const dummyCredential = 'nonsecret-unit-test-credential';
const env = { [QA_ADMIN_ENV]: dummyCredential };
const json = (status, value) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json', 'x-supabase-api-version': '2024-01-01' } });

test('missing dedicated credential never uses generic production variables or network', async () => {
  const result = await checkQaAuthAdmin({ env: { SUPABASE_SERVICE_ROLE_KEY: dummyCredential }, fetchImpl: () => assert.fail('network forbidden') });
  assert.equal(result.configured, false);
});

test('reject placeholders, whitespace and Bearer prefix before any request', async () => {
  for (const value of ['', ' ', '<VALEUR_QA_EXISTANTE_A_RENSEIGNER_MANUELLEMENT>', `Bearer ${dummyCredential}`, `${dummyCredential}\n`]) {
    assert.equal((await checkQaAuthAdmin({ env: { [QA_ADMIN_ENV]: value }, fetchImpl: () => assert.fail('network forbidden') })).configured, false);
  }
});

test('presence emits no credential and performs no network operation', async () => {
  const result = await checkQaAuthAdmin({ env, presenceOnly: true, fetchImpl: () => assert.fail('network forbidden') });
  assert.deepEqual(result, { configured: true, adminAuthorized: null, reason: 'PRESENCE_ONLY' });
  assert.ok(!JSON.stringify(result).includes(dummyCredential));
});

test('official admin probe is GET only, fixed QA target, no redirects and bounded timeout', async () => {
  let calls = 0;
  const result = await checkQaAuthAdmin({ env, fetchImpl: async (url, init) => {
    calls++;
    assert.equal(url, 'http://127.0.0.1:56430/auth/v1/admin/users/00000000-0000-4000-8000-000000000000');
    assert.equal(init.method, 'GET');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
    return json(404, { code: 'user_not_found', message: 'User not found' });
  } });
  assert.equal(calls, 1);
  assert.equal(result.adminAuthorized, true);
});

test('401, 403, generic 404 and 5xx never certify admin authority', async () => {
  for (const status of [401, 403, 404, 500, 503]) {
    const result = await checkQaAuthAdmin({ env, fetchImpl: async () => json(status, { code: 'denied', message: dummyCredential }) });
    assert.equal(result.adminAuthorized, false);
    assert.ok(!JSON.stringify(result).includes(dummyCredential));
  }
});

test('successful read discards all user data from the reported result', async () => {
  const result = await checkQaAuthAdmin({ env, fetchImpl: async () => json(200, { id: '00000000-0000-4000-8000-000000000000', email: 'not-reported@example.invalid', metadata: dummyCredential }) });
  assert.equal(result.adminAuthorized, true);
  assert.ok(!JSON.stringify(result).includes(dummyCredential));
  assert.ok(!JSON.stringify(result).includes('example.invalid'));
});

test('unrelated successful JSON is not administrative proof', async () => {
  const result = await checkQaAuthAdmin({ env, fetchImpl: async () => json(200, { ok: true }) });
  assert.equal(result.adminAuthorized, false);
});

test('transport errors are contained before SDK logging, without exposing headers or credentials', async () => {
  const messages = [];
  const original = console.error;
  console.error = (...args) => messages.push(args);
  try {
    const result = await checkQaAuthAdmin({ env, fetchImpl: async () => { throw new Error(dummyCredential); } });
    assert.equal(result.adminAuthorized, false);
    assert.deepEqual(messages, []);
    assert.ok(!JSON.stringify(result).includes(dummyCredential));
  } finally {
    console.error = original;
  }
});
