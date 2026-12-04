import assert from 'node:assert/strict';

const [profile, ...extra] = process.argv.slice(2);
assert.ok(['read', 'deploy'].includes(profile) && extra.length === 0);
assert.equal(process.env.GITHUB_REPOSITORY, 'MB94320/onepilot');
assert.equal(process.env.GITHUB_REF, 'refs/heads/codex/v18-reconciliation');
const origin = new URL(process.env.P6ONE_COOLIFY_DEMO_API ?? '');
assert.equal(origin.href, 'http://127.0.0.1:8000/');
const application = process.env.P6ONE_COOLIFY_DEMO_UUID;
assert.equal(application, 'tjanzumtuuspqufrneuwumtp', 'Use the authorized DEMO resource');
const token = process.env.P6ONE_COOLIFY_SCOPE_TOKEN;
assert.ok(token, 'The Coolify scope check requires its dedicated GitHub secret');

async function request(path) {
  return fetch(new URL('/api/v1' + path, origin), {
    headers: { authorization: 'Bearer ' + token, accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
}

const allowed = await request('/applications/' + application);
assert.equal(allowed.status, 200, 'The token must read the DEMO application');
assert.ok((await allowed.json()).uuid === application, 'The response must be the DEMO application');

const applications = await request('/applications');
assert.equal(applications.status, 200, 'The scoped application list must be readable');
const list = await applications.json();
assert.ok(Array.isArray(list) && list.length === 1 && list[0].uuid === application,
  'The only visible application must be DEMO');

for (const path of ['/services/tdcha9ihed4tvhjku41mg9dp', '/services/2mazuffo0jvu0k2t8ehbfgb6']) {
  const denied = await request(path);
  assert.ok([403, 404].includes(denied.status), 'The token must neither read private QA nor access the separate ingress');
}

// Coolify v4.7.9 authorizes deploy on this GET route, then rejects the method without starting anything.
const deploy = await request('/applications/' + application + '/start');
assert.equal(deploy.status, profile === 'read' ? 403 : 405, 'Unexpected deployment permission for this token');
console.log('DEMO_COOLIFY_SCOPE_PASS=' + profile);
