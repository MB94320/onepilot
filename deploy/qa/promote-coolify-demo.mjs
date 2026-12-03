import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const repo = 'MB94320/onepilot';
const branch = 'codex/v18-reconciliation';
const [commit, mode, ...extra] = process.argv.slice(2);
assert.ok((mode === undefined || mode === '--check-only') && extra.length === 0,
  'Usage: node deploy/qa/promote-coolify-demo.mjs <commit> [--check-only]');
const checkOnly = mode === '--check-only';
assert.match(commit ?? '', /^[a-f0-9]{40}$/);
assert.equal(process.env.GITHUB_REPOSITORY, repo);
assert.equal(process.env.GITHUB_REF, `refs/heads/${branch}`);
assert.equal(process.env.GITHUB_SHA, commit);
if (!checkOnly) assert.equal(process.env.P6ONE_DEMO_CD_ENABLED, '1');

const uuid = process.env.P6ONE_COOLIFY_DEMO_UUID ?? '';
assert.match(uuid, /^[a-z0-9-]{16,50}$/);
const {P6ONE_COOLIFY_DEMO_READ_TOKEN: readToken, P6ONE_COOLIFY_DEMO_PROMOTION_TOKEN: promotionToken} = process.env;
assert.ok(!process.env.P6ONE_COOLIFY_DEMO_TOKEN, 'The legacy shared Coolify credential is unsupported');
if (checkOnly) {
  assert.ok(readToken && !promotionToken, 'The check requires only the Coolify read credential');
} else {
  assert.ok(promotionToken && !readToken, 'Promotion requires only the Coolify deployment credential');
}
const token = checkOnly ? readToken : promotionToken;
const target = new URL(process.env.P6ONE_COOLIFY_DEMO_API ?? '');
assert.ok(target.href === 'http://127.0.0.1:8000/', 'The Coolify API must stay on the private runner');

async function api(method, path, body) {
  if (checkOnly) assert.equal(method, 'GET', 'The Coolify check may only read');
  const response = await fetch(new URL(`/api/v1${path}`, target), {
    method, redirect: 'error', signal: AbortSignal.timeout(10_000),
    headers: { authorization: `Bearer ${token}`, accept: 'application/json', 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  assert.ok(response.ok, `Private Coolify API failed with HTTP ${response.status}`);
  return response.json();
}

async function verifyPublicRelease(expectedCommit) {
  const redirect = await fetch('http://demo.p6one.com/login', { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
  assert.ok([301, 308].includes(redirect.status), 'The public ingress must redirect HTTP to HTTPS');
  assert.equal(redirect.headers.get('location'), 'https://demo.p6one.com/login');
  const request = path => fetch('https://demo.p6one.com' + path, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
  const login = await request('/login');
  assert.equal(login.status, 200);
  assert.equal(login.headers.get('x-p6one-release'), expectedCommit, 'The public origin is serving a different commit');
  assert.equal(login.headers.get('x-robots-tag'), 'noindex, nofollow');
  const asset = (await login.text()).match(/\/_next\/static\/[^"\\<>\s]+\.js/);
  assert.ok(asset, 'The deployed login must have a JavaScript asset');
  assert.equal((await request(asset[0])).status, 200);
  assert.equal((await request('/api/ui-context')).status, 401);
}

const appPath = `/applications/${uuid}`;
const app = await api('GET', appPath);
assert.equal(app.uuid, uuid);
assert.equal(app.git_branch, branch);
assert.ok([repo, `https://github.com/${repo}`, `https://github.com/${repo}.git`, `git@github.com:${repo}.git`]
  .some(reference => reference.toLowerCase() === String(app.git_repository).toLowerCase()), 'Unexpected Git source');
assert.equal(app.build_pack, 'dockercompose');
assert.equal(app.settings?.is_force_https_enabled, true);
assert.equal(app.settings?.include_source_commit_in_build, true);
assert.equal(app.settings?.is_preview_deployments_enabled, false);
assert.equal(app.docker_compose_location, '/compose.coolify.yaml');
const domains = typeof app.docker_compose_domains === 'string'
  ? JSON.parse(app.docker_compose_domains) : app.docker_compose_domains;
assert.deepEqual(Object.keys(domains ?? {}), ['app'], 'Unexpected exposed Coolify services');
assert.ok(domains.app.domain === 'https://demo.p6one.com:3000' || domains.app.domain === 'https://demo.p6one.com:3000/',
  'The configured Coolify domain must route only to DEMO');
assert.equal(app.settings?.is_auto_deploy_enabled, false, 'Disable the early push trigger before enabling delivery after CI');
assert.match(app.git_commit_sha ?? '', /^[a-f0-9]{40}$/, 'A pinned initial rollback commit is required');
await verifyPublicRelease(app.git_commit_sha);
if (checkOnly) {
  console.log(`DEMO_RUNNER_PREFLIGHT_PASS=${app.git_commit_sha}`);
  process.exit(0);
}
console.log(`DEMO_PREVIOUS_COMMIT=${app.git_commit_sha}`);
if (app.git_commit_sha !== commit) {
  const updated = await api('PATCH', appPath, { git_commit_sha: commit });
  assert.equal(updated.uuid, uuid);
}
assert.equal((await api('GET', appPath)).git_commit_sha, commit);
const queued = await api('POST', '/deploy', { uuid });
assert.equal(queued.deployments?.length, 1);
assert.equal(queued.deployments[0].resource_uuid, uuid);
const deployment = queued.deployments[0].deployment_uuid;
assert.match(deployment, /^[a-z0-9-]{16,50}$/);
console.log(`DEMO_COOLIFY_DEPLOYMENT=${deployment}`);

const deadline = Date.now() + 15 * 60_000;
for (;;) {
  const status = await api('GET', `/deployments/${deployment}`);
  if (status.status === 'finished') {
    assert.equal(status.commit, commit, 'Coolify reported a different source commit');
    break;
  }
  assert.ok(['queued', 'in_progress'].includes(status.status), 'Coolify deployment did not finish successfully');
  assert.ok(Date.now() < deadline, 'Coolify deployment is still pending. Inspect its ID before any retry or rollback.');
  await delay(10_000);
}

await verifyPublicRelease(commit);
console.log(`DEMO_DEPLOYED_COMMIT=${commit}`);
