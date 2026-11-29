import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const [image, mode] = process.argv.slice(2);
assert.ok(image && !image.startsWith('-') && (mode === undefined || mode === '--compose-only'),
  'Usage: node deploy/qa/verify-image.mjs <local-image> [--compose-only]');
const name = 'p6one-qa-smoke-' + randomUUID();
const qaLimits = { cpus: 1, memoryBytes: 768 * 1024 * 1024, pids: 192 };
function docker(args, env = process.env) {
  return spawnSync('docker', args, { encoding: 'utf8', env });
}

function verifyCompose() {
  const composeFile = fileURLToPath(new URL('./compose.yaml', import.meta.url));
  const envFile = fileURLToPath(new URL('./qa.env.example', import.meta.url));
  const config = docker(['compose', '--env-file', envFile, '-f', composeFile, 'config', '--format', 'json'], {
    ...process.env,
    P6ONE_QA_IMAGE_REF: image,
    P6ONE_DOCUMENT_PRIVATE_BUCKET: 'p6one-qa-verification-only',
    P6ONE_MFA_RECOVERY_ENABLED: '0',
    P6ONE_MFA_RECOVERY_ENVIRONMENT: '',
    P6ONE_MFA_RECOVERY_AUTH_ORIGIN: '',
    P6ONE_MFA_RECOVERY_DATABASE: '',
    SUPABASE_SERVICE_ROLE_KEY: '',
    P6ONE_INVOICE_APPROVAL_ENABLED: '0',
  });
  if (config.status !== 0) throw new Error('QA Compose could not be rendered with inert values');
  const { services } = JSON.parse(config.stdout);
  assert.deepEqual(Object.keys(services), ['app'], 'Unexpected QA Compose service');
  const app = services.app;
  assert.equal(app.image, image);
  assert.equal(app.pull_policy, 'never');
  assert.equal(app.privileged === true, false);
  assert.notEqual(app.network_mode, 'host');
  assert.notEqual(app.pid, 'host');
  assert.notEqual(app.ipc, 'host');
  for (const field of ['ports', 'volumes', 'volumes_from', 'devices', 'cap_add']) {
    assert.equal((app[field] ?? []).length, 0, 'Unexpected host access through ' + field);
  }
  assert.deepEqual(app.expose, ['3000']);
  assert.equal(app.init, true);
  assert.equal(Number(app.cpus), qaLimits.cpus);
  assert.equal(Number(app.mem_limit), qaLimits.memoryBytes);
  assert.equal(Number(app.pids_limit), qaLimits.pids);
  assert.ok(app.cap_drop.includes('ALL'));
  assert.ok(app.security_opt.includes('no-new-privileges:true'));
  assert.equal(app.logging.driver, 'json-file');
  assert.deepEqual(app.logging.options, { 'max-file': '3', 'max-size': '10m' });
  assert.equal(app.environment.SUPABASE_SERVICE_ROLE_KEY, '');
  assert.equal(app.environment.P6ONE_MFA_RECOVERY_ENABLED, '0');
  assert.equal(app.environment.P6ONE_INVOICE_APPROVAL_ENABLED, '0');

  const inspected = docker(['image', 'inspect', image, '--format', '{{json .}}']);
  if (inspected.status !== 0) throw new Error('QA image is unavailable locally');
  const artifact = JSON.parse(inspected.stdout);
  assert.equal(artifact.Os, 'linux');
  assert.equal(artifact.Architecture, 'amd64');
  assert.ok(artifact.Config.Healthcheck?.Test?.some(command => /login|health/i.test(command)),
    'QA healthcheck must be present');
  return { imageId: artifact.Id, compose: true, publishedPorts: 0, hostMounts: 0, healthcheck: true };
}

if (mode === '--compose-only') {
  console.log(JSON.stringify(verifyCompose()));
  process.exit(0);
}

const start = docker([
  'run', '-d', '--rm', '--pull=never', '--name', name, '--network=none',
  '--init', '--cpus', String(qaLimits.cpus),
  '--memory', String(qaLimits.memoryBytes), '--pids-limit', String(qaLimits.pids),
  '--cap-drop=ALL', '--security-opt=no-new-privileges', image,
]);
if (start.status !== 0) throw new Error(start.error?.message ?? start.stderr.trim());

const probe = String.raw`
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const get = path => fetch('http://127.0.0.1:3000' + path, {
    redirect: 'manual',
    signal: AbortSignal.timeout(4000),
  });
  assert.notEqual(process.getuid(), 0);
  const login = await get('/login');
  assert.equal(login.status, 200);
  assert.equal(login.headers.get('x-robots-tag'), 'noindex, nofollow');
  const paths = [...new Set((await login.text()).match(/\/_next\/static\/[^"\\<>\s]+/g) ?? [])];
  for (const suffix of ['.js', '.css']) assert.ok(paths.some(path => path.endsWith(suffix)), 'Missing ' + suffix);
  for (const path of paths) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.ok((await response.arrayBuffer()).byteLength, path + ' is empty');
  }
  assert.equal((await get('/api/ui-context')).status, 401);
  const buildId = fs.readFileSync('/app/.next/BUILD_ID', 'utf8').trim();
  assert.ok(buildId);
  console.log(JSON.stringify({ buildId, assets: paths.length, context: 401, login: 200, noindex: true, uid: process.getuid() }));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
`;

try {
  const startedAt = Date.now();
  let result;
  do {
    result = docker(['exec', name, 'node', '-e', probe]);
    if (result.status === 0) break;
    if (/No such container|not running/.test(result.stderr)) break;
    await delay(1000);
  } while (Date.now() - startedAt < 45_000);
  if (result.status !== 0) throw new Error(result.error?.message ?? result.stderr.trim());
  const identity = docker(['image', 'inspect', image, '--format', '{{.Id}}']);
  assert.equal(identity.status, 0, identity.stderr);
  console.log(JSON.stringify({ imageId: identity.stdout.trim(), ...JSON.parse(result.stdout), limits: qaLimits }));
} finally {
  const stop = docker(['stop', '--time=3', name]);
  if (stop.status !== 0 && !/No such container/.test(stop.stderr)) {
    throw new Error(stop.error?.message ?? stop.stderr.trim());
  }
}
