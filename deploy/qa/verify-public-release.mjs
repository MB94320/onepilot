import assert from 'node:assert/strict';

const env = process.env;
const backend = env.NEXT_PUBLIC_SUPABASE_URL;
const appOrigin = env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN;
const release = env.P6ONE_PUBLIC_RELEASE;
const demoBackend = 'https://rstazhtzkfftspusooqc.supabase.co';

for (const [name, value] of Object.entries({NEXT_PUBLIC_SUPABASE_URL: backend, NEXT_PUBLIC_P6ONE_DEMO_ORIGIN: appOrigin})) {
  const url = URL.parse(value ?? '');
  assert.ok(url?.protocol === 'https:' && url.origin === value, `${name} must be an HTTPS origin`);
}
assert.ok(/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''),
  'Expected a public Supabase publishable key');

if (appOrigin === 'https://demo.p6one.com') {
  assert.ok(release === 'demo' && backend === demoBackend && /^[a-f0-9]{40}$/.test(env.SOURCE_COMMIT ?? ''),
    'The public DEMO release requires its exact Supabase project and source commit');
} else if (appOrigin === 'https://app.p6one.com') {
  assert.ok(release === 'app' && backend !== demoBackend && /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(backend),
    'The commercial APP release requires a separate Supabase project');
} else {
  assert.ok(!release, 'Public releases must use their exact approved origin');
}
