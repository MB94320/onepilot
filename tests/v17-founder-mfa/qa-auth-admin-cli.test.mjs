import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const probe = fileURLToPath(new URL('../../scripts/mfa-qa-auth-admin.mjs', import.meta.url));

test('exact env-file CLI rejects a nonsensitive placeholder without stdout/stderr disclosure', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'p6one-mfa-probe-test-'));
  const placeholder = '<VALEUR_PLACEHOLDER_NON_SENSIBLE>';
  try {
    const file = join(dir, '.env.qa.mfa.local');
    await writeFile(file, `P6ONE_QA_AUTH_ADMIN_TOKEN=${placeholder}\n`);
    const env = { ...process.env };
    delete env.P6ONE_QA_AUTH_ADMIN_TOKEN;
    const result = spawnSync(process.execPath, [`--env-file=${file}`, probe, '--check'], { encoding: 'utf8', env, timeout: 15000 });
    assert.equal(result.status, 2);
    assert.deepEqual(JSON.parse(result.stdout), { configured: false, adminAuthorized: false, reason: 'MISSING_OR_INVALID_CREDENTIAL' });
    assert.equal(result.stderr, '');
    assert.ok(!result.stdout.includes(placeholder));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('CLI refuses unexpected arguments without reflecting their contents', () => {
  const placeholder = 'NONSECRET_ARGUMENT_MUST_NOT_BE_REFLECTED';
  const result = spawnSync(process.execPath, [probe, '--check', placeholder], { encoding: 'utf8', timeout: 15000 });
  assert.equal(result.status, 2);
  assert.equal(result.stderr, '');
  assert.equal(JSON.parse(result.stdout).reason, 'EXPECTED_CHECK_OR_PRESENCE_ONLY');
  assert.ok(!result.stdout.includes(placeholder));
});
