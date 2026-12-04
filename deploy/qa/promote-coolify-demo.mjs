import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const repo = 'MB94320/onepilot';
const branch = 'codex/v18-reconciliation';
const releaseBranch = 'codex/p6one-demo-release';
const shaPattern = /^[a-f0-9]{40}$/;
const [commit, mode, ...extra] = process.argv.slice(2);
assert.ok((mode === undefined || mode === '--check-only') && extra.length === 0,
  'Usage: node deploy/qa/promote-coolify-demo.mjs <commit> [--check-only]');
const checkOnly = mode === '--check-only';
assert.match(commit ?? '', shaPattern);
assert.equal(process.env.GITHUB_REPOSITORY, repo);
assert.equal(process.env.GITHUB_REF, `refs/heads/${branch}`);
assert.equal(process.env.GITHUB_SHA, commit);
if (!checkOnly) assert.equal(process.env.P6ONE_DEMO_CD_ENABLED, '1');

const uuid = process.env.P6ONE_COOLIFY_DEMO_UUID ?? '';
assert.match(uuid, /^[a-z0-9-]{16,50}$/);
const {
  P6ONE_COOLIFY_DEMO_READ_TOKEN: readToken,
  P6ONE_COOLIFY_DEMO_DEPLOY_TOKEN: deployToken,
  P6ONE_GITHUB_READ_TOKEN: githubToken,
} = process.env;
assert.ok(!process.env.P6ONE_COOLIFY_DEMO_TOKEN && !process.env.P6ONE_COOLIFY_DEMO_PROMOTION_TOKEN,
  'The legacy Coolify credentials are unsupported');
if (checkOnly) {
  assert.ok(readToken && !deployToken && !githubToken, 'The check requires only the Coolify read credential');
} else {
  assert.ok(deployToken && githubToken && !readToken && deployToken !== githubToken,
    'Promotion requires distinct Coolify deployment and GitHub read credentials');
}
const token = checkOnly ? readToken : deployToken;
const target = new URL(process.env.P6ONE_COOLIFY_DEMO_API ?? '');
assert.ok(target.href === 'http://127.0.0.1:8000/', 'The Coolify API must stay on the private runner');

async function api(method, path, body) {
  assert.ok(method === 'GET' || (!checkOnly && method === 'POST' && path === '/deploy'),
    'Only Coolify reads and queuing the DEMO deployment are supported');
  const response = await fetch(new URL(`/api/v1${path}`, target), {
    method, redirect: 'error', signal: AbortSignal.timeout(10_000),
    headers: { authorization: `Bearer ${token}`, accept: 'application/json', 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  assert.ok(response.ok, `Private Coolify API failed with HTTP ${response.status}`);
  return response.json();
}

async function githubRead(path) {
  assert.ok(!checkOnly, 'The Coolify check must not use a GitHub credential');
  const response = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    redirect: 'error', signal: AbortSignal.timeout(10_000), cache: 'no-store',
    headers: { authorization: `Bearer ${githubToken}`, accept: 'application/vnd.github+json' },
  });
  assert.ok(response.ok, `GitHub release verification failed with HTTP ${response.status}`);
  return response.json();
}

async function verifyPreparedRef() {
  const ref = await githubRead(`/git/ref/heads/${releaseBranch}`);
  assert.equal(ref.ref, `refs/heads/${releaseBranch}`);
  assert.equal(ref.object?.type, 'commit');
  assert.equal(ref.object.sha, commit, 'The prepared release branch does not match the CI-qualified commit');
}

async function verifyQueueIsIdle() {
  const pageSize = 100;
  const seen = new Set();
  let total;
  for (let skip = 0; total === undefined || skip < total; skip += pageSize) {
    const page = await api('GET', `/deployments/applications/${uuid}?skip=${skip}&take=${pageSize}`);
    assert.ok(Number.isSafeInteger(page?.count) && page.count >= 0, 'Coolify did not return a valid deployment count');
    total ??= page.count;
    assert.equal(page.count, total, 'The Coolify deployment queue changed during verification');
    assert.ok(Array.isArray(page.deployments) && page.deployments.length === Math.min(pageSize, total - skip),
      'Coolify did not return a complete deployment page');
    for (const row of page.deployments) {
      assert.match(row?.deployment_uuid ?? '', /^[a-z0-9-]{16,50}$/, 'Coolify did not identify a deployment');
      assert.ok(!seen.has(row.deployment_uuid), 'The Coolify deployment queue changed during verification');
      seen.add(row.deployment_uuid);
      assert.ok(['finished', 'failed', 'cancelled-by-user', 'skipped'].includes(row.status),
        'DEMO has an active deployment or an unrecognized deployment status');
    }
  }
}

async function verifyPublicRelease(expectedCommit) {
  const redirect = await fetch('http://demo.p6one.com/login', { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
  assert.ok([301, 308].includes(redirect.status), 'The public ingress must redirect HTTP to HTTPS');
  assert.equal(redirect.headers.get('location'), 'https://demo.p6one.com/login');
  const request = path => fetch('https://demo.p6one.com' + path, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
  const login = await request('/login');
  assert.equal(login.status, 200);
  if (requiresUpstreamPortProof) {
    assert.equal(login.headers.get('x-p6one-demo-upstream-port'), '3000',
      'The HTTPS ingress must attest that its DEMO upstream uses port 3000');
  }
  const servedCommit = login.headers.get('x-p6one-release');
  assert.match(servedCommit ?? '', shaPattern, 'The public release header does not identify a commit');
  if (expectedCommit) assert.equal(servedCommit, expectedCommit, 'The public origin is serving a different commit');
  assert.equal(login.headers.get('x-robots-tag'), 'noindex, nofollow');
  const asset = (await login.text()).match(/\/_next\/static\/[^"\\<>\s]+\.js/);
  assert.ok(asset, 'The deployed login must have a JavaScript asset');
  assert.equal((await request(asset[0])).status, 200);
  assert.equal((await request('/api/ui-context')).status, 401);
  return servedCommit;
}

const appPath = `/applications/${uuid}`;
const app = await api('GET', appPath);
assert.equal(app.uuid, uuid);
assert.equal(app.git_branch, checkOnly ? branch : releaseBranch);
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
const configuredDomain = domains.app?.domain;
const hasExplicitUpstreamPort = ['https://demo.p6one.com:3000', 'https://demo.p6one.com:3000/'].includes(configuredDomain);
const requiresUpstreamPortProof = ['https://demo.p6one.com', 'https://demo.p6one.com/'].includes(configuredDomain);
assert.ok(hasExplicitUpstreamPort || requiresUpstreamPortProof, 'The configured Coolify domain must route only to DEMO');
assert.equal(app.settings?.is_auto_deploy_enabled, false, 'Disable the early push trigger before enabling delivery after CI');
if (checkOnly) {
  assert.match(app.git_commit_sha ?? '', shaPattern, 'A pinned initial rollback commit is required');
  await verifyPublicRelease(app.git_commit_sha);
  console.log(`DEMO_RUNNER_PREFLIGHT_PASS=${app.git_commit_sha}`);
  process.exit(0);
}

assert.equal(app.git_commit_sha, 'HEAD', 'Coolify must track the dedicated release branch');
const rules = await githubRead(`/rules/branches/${encodeURIComponent(releaseBranch)}`);
assert.ok(Array.isArray(rules) && ['update', 'non_fast_forward', 'deletion'].every(type => rules.some(rule => rule.type === type)),
  'The dedicated release branch must restrict updates, non-fast-forward changes and deletion');
const previousCommit = await verifyPublicRelease();
await verifyPreparedRef();
if (previousCommit === commit) {
  console.log(`DEMO_ALREADY_SERVING_COMMIT=${commit}`);
  process.exit(0);
}
const ancestry = await githubRead(`/compare/${previousCommit}...${commit}`);
assert.equal(ancestry.status, 'ahead', 'The qualified release must advance the currently served commit');
assert.equal(ancestry.merge_base_commit?.sha, previousCommit, 'The qualified release must preserve the served history');

const rollback = await api('GET', `${appPath}/rollback-images`);
assert.ok(Array.isArray(rollback.images) && rollback.images.some(image => image.tag === previousCommit && image.source === 'local'),
  'The previously served commit must have a local Coolify rollback image');
console.log(`DEMO_PREVIOUS_COMMIT=${previousCommit}`);

await verifyQueueIsIdle();
await verifyPreparedRef();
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

await verifyPreparedRef();
await verifyPublicRelease(commit);
console.log(`DEMO_DEPLOYED_COMMIT=${commit}`);
