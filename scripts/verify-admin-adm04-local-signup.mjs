import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { docker } from './mfa-production-like-runtime.mjs';
import { installAttachmentFixture, prepareBrowserAttachment, verifyAttachment, verifyPreAuthTransport } from './admin-adm04-local-attachment.mjs';
import { signupFrontend, verifySignupInBrowser } from './admin-adm04-local-signup-browser.mjs';
import { invitationReferencePath } from '../src/lib/admin/adminInvitationClaim.ts';

// Standalone proof using only preloaded local images and synthetic identities.
// This neither enables public signup for P6ONE nor installs an Auth endpoint.
const network = `p6one-adm04-signup-${randomUUID()}`;
const label = `p6one.recipe=${network}`;
const target = 'adm04_signup';
const password = () => randomBytes(32).toString('hex');
const containers = [];
const [mode, ...rest] = process.argv.slice(2);
assert.ok(!rest.length && (mode === undefined || mode === "--app-callback" || mode === "--browser" || mode === "--attachment" || mode === "--browser-attachment" || mode === "--pre-auth-transport" || mode === "--pre-auth-admin-transport" || mode === "--pre-auth-admin-browser"), "Unknown recipe mode");
const recipeOrigin = mode ? signupFrontend : "http://p6one-local.invalid";
const callbackSources = mode === "--app-callback" ? Object.fromEntries(
  ["app/auth/callback/route", "lib/auth/invitationSignup", "lib/auth/loginDestination", "lib/admin/adminInvitationClaim"]
    .map(path => [path, readFileSync(new URL("../src/" + path + ".ts", import.meta.url), "utf8")]),
) : null;
const adminBrowser = mode === '--pre-auth-admin-browser';
const adminMode = mode === '--pre-auth-admin-transport' || adminBrowser;
let networkId;
function isolatedAdminCredential() {
  const temporary = realpathSync(tmpdir());
  const workdir = realpathSync(mkdtempSync(join(temporary, 'p6one-adm04-auth-')));
  const cli = fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js', import.meta.url));
  function local(...args) {
    const result = spawnSync(process.execPath, [cli, ...args, '--workdir', workdir], {encoding:'utf8', windowsHide:true});
    if (result.status !== 0) throw new Error('ADM04_LOCAL_GO_TRUE_CREDENTIAL_UNAVAILABLE');
    return result.stdout;
  }
  try {
    local('init');
    const config = join(workdir, 'supabase', 'config.toml');
    const original = readFileSync(config,'utf8');
    assert.match(original, /^# signing_keys_path = .*$/m);
    const key = JSON.parse(local('gen','signing-key','--algorithm','ES256'));
    const keys = Array.isArray(key) ? key : [key];
    writeFileSync(join(workdir,'supabase','signing_keys.json'), JSON.stringify(keys), {mode:0o600});
    writeFileSync(config, original.replace(/^# signing_keys_path = .*$/m,'signing_keys_path = "./signing_keys.json"'));
    const admin = local('gen','bearer-jwt','--role','service_role','--valid-for','15m').match(/eyJ[\w-]+\.[\w-]+\.[\w-]+/)?.[0];
    assert.ok(admin);
    const publicKeys = keys.map(({kty,kid,use,alg,crv,x,y}) => ({kty,kid,use,alg,crv,x,y}));
    return {admin, keys, publicKeys};
  } finally {
    assert.equal(dirname(workdir), temporary);
    assert.match(basename(workdir), /^p6one-adm04-auth-[a-zA-Z0-9]+$/);
    rmSync(workdir,{recursive:true,force:true});
  }
}
let stage = 'container preflight';

function run(alias, image, env, options = [], command = []) {
  const id = docker(['run', '-d', '--pull', 'never', '--network', network, '--network-alias', alias,
    '--label', label, ...Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]),
    ...options, image, ...command]);
  containers.push(id);
  return id;
}

async function waitFor(test) {
  for (let attempt = 0; attempt < 45; attempt++) {
    try { if (await test()) return; } catch { /* tolerate briefly unavailable readiness endpoints */ }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error('Readiness timeout');
}

async function verifySignup(path, callbackSources) {
  const { strict: check } = await import('node:assert');
  const { createHmac, randomBytes } = await import('node:crypto');
  const { AuthClient } = await import('@supabase/auth-js');
  const authOrigin = 'http://auth:8080';
  const appOrigin = callbackSources ? "http://127.0.0.1:53263" : "http://p6one-local.invalid";
  const callback = new URL("/auth/callback", appOrigin);
  if (callbackSources) callback.searchParams.set("intent", "invitation-signup");
  callback.searchParams.set('next', path);
  const mailOrigin = 'http://mail:8025';
  const request = (url, init) => fetch(url, { signal: AbortSignal.timeout(5000), ...init });
  const client = new AuthClient({ url: authOrigin, flowType: 'pkce', autoRefreshToken: false,
    persistSession: true, detectSessionInUrl: false });
  const email = `adm04-${randomBytes(8).toString('hex')}@p6one.invalid`;
  const password = randomBytes(24).toString('base64url');
  let phase = 'signup';
  try {
    const signup = await client.signUp({ email, password, options: { emailRedirectTo: callback.href } });
    check.equal(signup.error, null);
    check.equal(signup.data.user.email, email);
    check.equal(signup.data.session, null);
    const earlySignIn = await client.signInWithPassword({ email, password });
    check.equal(earlySignIn.error?.code, 'email_not_confirmed');

    phase = 'mail capture';
    const inbox = await (await request(`${mailOrigin}/api/v1/messages`)).json();
    check.equal(inbox.total, 1);
    const message = await (await request(`${mailOrigin}/api/v1/message/${encodeURIComponent(inbox.messages[0].ID)}`)).json();
    check.deepEqual(message.To.map(recipient => recipient.Address), [email]);
    const confirmationHref = message.HTML.match(/href="([^"]+)"/)?.[1]?.replaceAll('&amp;', '&');
    const confirmation = new URL(confirmationHref);
    check.equal(confirmation.origin, authOrigin);
    check.equal(confirmation.pathname, '/verify');
    check.equal(confirmation.searchParams.get('type'), 'signup');

    phase = 'PKCE confirmation and return';
    const reply = await request(confirmation, { redirect: 'manual' });
    check.ok([302, 303, 307].includes(reply.status));
    const returned = new URL(reply.headers.get('location'));
    check.equal(returned.origin, callback.origin);
    check.equal(returned.pathname, callback.pathname);
    check.deepEqual([...returned.searchParams.keys()].sort(), callbackSources ? ["code", "intent", "next"] : ["code", "next"]);
    check.equal(returned.searchParams.get('next'), path);
    if (callbackSources) {
      phase = "P6ONE callback integration";
      const { default: ts } = await import("typescript");
      function load(path, imports = {}) {
        const source = ts.transpileModule(callbackSources[path], { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
        const exports = {};
        new Function("exports", "require", source)(exports, name => {
          check.ok(Object.hasOwn(imports, name));
          return imports[name];
        });
        return exports;
      }
      process.env.NODE_ENV = "development";
      process.env.NEXT_PUBLIC_P6ONE_LOCAL_INVITATION_SIGNUP = "1";
      process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:53264";
      const route = load("app/auth/callback/route", {
        "next/server": { NextResponse: Response },
        "@/lib/auth/loginDestination": load("lib/auth/loginDestination"),
        "@/lib/auth/invitationSignup": load("lib/auth/invitationSignup", {
          "../admin/adminInvitationClaim.ts": load("lib/admin/adminInvitationClaim"),
        }),
        "@/lib/supabase/server": { createClient: async () => ({ auth: client }) },
      });
      const response = await route.GET(new Request(returned));
      check.equal(response.headers.get("location"), appOrigin + path);
    } else {
      const exchange = await client.exchangeCodeForSession(returned.searchParams.get("code"));
      check.equal(exchange.error, null);
    }
    const confirmed = await client.getUser();
    check.equal(confirmed.data.user.id, signup.data.user.id);
    check.ok(confirmed.data.user.email_confirmed_at);

    phase = 'MFA enrollment and verification';
    const initialAssurance = await client.mfa.getAuthenticatorAssuranceLevel();
    check.equal(initialAssurance.data.currentLevel, 'aal1');
    const factor = await client.mfa.enroll({ factorType: 'totp', friendlyName: 'Recette locale ADM-04' });
    check.equal(factor.error, null);
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const secretBits = [...factor.data.totp.secret.replace(/=+$/, '')]
      .map(character => alphabet.indexOf(character).toString(2).padStart(5, '0')).join('');
    const key = Buffer.from(secretBits.match(/.{8}/g).map(byte => parseInt(byte, 2)));
    const intervalRemaining = 30000 - Date.now() % 30000;
    if (intervalRemaining < 4000) await new Promise(resolve => setTimeout(resolve, intervalRemaining + 250));
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
    const hash = createHmac('sha1', key).update(counter).digest();
    const code = String((hash.readUInt32BE(hash.at(-1) & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
    const verified = await client.mfa.challengeAndVerify({ factorId: factor.data.id, code });
    check.equal(verified.error, null);
    const assurance = await client.mfa.getAuthenticatorAssuranceLevel();
    check.equal(assurance.data.currentLevel, 'aal2');
    console.log('ADM04_LOCAL_AUTH_SIGNUP_PASS');
  } catch {
    // Never print assertion actual/expected values: email links, JWTs and passwords are private.
    console.error(`ADM04_LOCAL_AUTH_SIGNUP_FAILED phase=${phase}`);
    process.exitCode = 1;
  }
}

try {
  networkId = docker(['network', 'create', '--internal', '--label', label, network]);
  assert.equal(docker(['network', 'inspect', '--format', '{{.Internal}}', networkId]), 'true');
  const database = run('db', 'postgres:17.6', { POSTGRES_DB: target, POSTGRES_PASSWORD: password() });
  stage = 'database readiness';
  await waitFor(() => docker(['exec', database, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres', '-d', target]));
  const authPassword = password();
  const jwtSecret = password();
  const isolatedAuth = adminMode ? isolatedAdminCredential() : null;
  const sql = query => {
    const result = spawnSync('docker', ['exec', '-i', database, 'psql', '-X', '-w', '-q', '-At', '-U', 'postgres', '-d', target,
      '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose'], { input: query, encoding: 'utf8', windowsHide: true });
    if (result.status !== 0) {
      const state = result.stderr?.match(/ERROR: +([0-9A-Z]{5}):/)?.[1] ?? 'UNKNOWN';
      const guard = result.stderr?.match(/ERROR: +[0-9A-Z]{5}: ([A-Z0-9_]{8,90})(?=\s|$)/)?.[1];
      throw new Error(guard ? state + '/' + guard : state);
    }
    return result.stdout.trim();
  };
  stage = 'database bootstrap';
  docker(['exec', '-i', database, 'psql', '-X', '-w', '-U', 'postgres', '-d', target, '-v', 'ON_ERROR_STOP=1'],
    `CREATE ROLE supabase_auth_admin LOGIN PASSWORD '${authPassword}';
     CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;`);
  run('mail', 'public.ecr.aws/supabase/mailpit:v1.22.3', {});
  run('auth', 'public.ecr.aws/supabase/gotrue:v2.192.0', {
    API_EXTERNAL_URL: 'http://auth:8080', GOTRUE_API_HOST: '0.0.0.0', GOTRUE_API_PORT: '8080',
    GOTRUE_DB_DRIVER: 'postgres', GOTRUE_DB_DATABASE_URL: `postgres://supabase_auth_admin:${authPassword}@db:5432/${target}?search_path=auth`,
    GOTRUE_SITE_URL: recipeOrigin, GOTRUE_URI_ALLOW_LIST: recipeOrigin + "/auth/callback",
    GOTRUE_DISABLE_SIGNUP: adminMode ? 'true' : 'false', GOTRUE_EXTERNAL_EMAIL_ENABLED: 'true', GOTRUE_MAILER_AUTOCONFIRM: 'false',
    ...(isolatedAuth ? {GOTRUE_JWT_ADMIN_ROLES:'service_role', GOTRUE_JWT_KEYS:JSON.stringify(isolatedAuth.keys),
      GOTRUE_JWT_KEY_ID:isolatedAuth.keys[0].kid} : {}),
    GOTRUE_JWT_SECRET: jwtSecret, GOTRUE_JWT_AUD: 'authenticated', GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated',
    GOTRUE_MFA_TOTP_ENROLL_ENABLED: 'true', GOTRUE_MFA_TOTP_VERIFY_ENABLED: 'true',
    GOTRUE_SMTP_HOST: 'mail', GOTRUE_SMTP_PORT: '1025', GOTRUE_SMTP_ADMIN_EMAIL: 'notifications@p6one.invalid',
    GOTRUE_LOG_LEVEL: 'error',
  });
  const modules = fileURLToPath(new URL('../node_modules', import.meta.url));
  const runner = run('probe', 'node:24.12.0-bookworm', {}, [
    '--mount', `type=bind,source=${modules},target=/node_modules,readonly`,
  ], ['node', '-e', 'setInterval(() => {}, 60000)']);
  stage = 'Auth readiness';
  await waitFor(() => docker(['exec', runner, 'node', '-e',
    'fetch("http://auth:8080/health", {signal: AbortSignal.timeout(2000)}).then(r => {if (!r.ok) process.exit(1); console.log("ready");}).catch(() => process.exit(1))']));
  if (mode === "--attachment" || mode === "--browser-attachment" || mode === "--pre-auth-transport" || adminMode) {
    stage = 'attachment schema and canonical migration installation';
    const restPassword = password();
    installAttachmentFixture((query, label) => {
      try { return sql(query); } catch (error) { stage = 'schema ' + label + ' ' + error.message; throw error; }
    }, restPassword, adminMode);
    if (mode === "--pre-auth-transport" || adminMode) {
      const file = new URL('../docs/p6one-v18/candidates/admin-tenant-invitation-pre-auth-proof.sql', import.meta.url);
      sql(readFileSync(file, 'utf8'));
      if(adminMode){
        const bridge=new URL('../docs/p6one-v18/candidates/admin-tenant-invitation-pre-auth-demo-transport.sql',import.meta.url);
        sql(readFileSync(bridge,'utf8'));
        const scope=new URL('../docs/p6one-v18/candidates/admin-tenant-invitation-pre-auth-demo-scope.sql',import.meta.url);
        sql(readFileSync(scope,'utf8'));
      }
      if(!adminMode)sql('UPDATE p6one_admin_invite_claim.pre_auth_control SET enabled=true WHERE singleton;');
    }
    run('rest', 'public.ecr.aws/supabase/postgrest:v14.12', {
      PGRST_DB_URI: `postgres://authenticator:${restPassword}@db:5432/${target}`, PGRST_DB_SCHEMAS: 'public',
      PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: isolatedAuth ? JSON.stringify({keys:isolatedAuth.publicKeys}) : jwtSecret, PGRST_JWT_AUD: 'authenticated',
      PGRST_SERVER_PORT: '3000', PGRST_LOG_LEVEL: 'error',
    });
    stage = 'PostgREST readiness';
    await waitFor(() => docker(['exec', runner, 'node', '-e',
      'fetch("http://rest:3000/", {signal: AbortSignal.timeout(2000)}).then(r => {if (!r.ok) process.exit(1); console.log("ready");}).catch(() => process.exit(1))']));
  }
  stage = 'network confinement';
  for (const id of containers) {
    const networks = JSON.parse(docker(['inspect', '--format', '{{json .NetworkSettings.Networks}}', id]));
    assert.deepEqual(Object.keys(networks), [network]);
    assert.equal(docker(['port', id]), '');
  }

  stage = 'account and confirmation proof';
  const destination = invitationReferencePath('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002');
  assert.ok(destination);
  if (mode === "--pre-auth-transport" || adminMode) {
    stage = "private pre-auth reservation and persisted provider receipt";
    await verifyPreAuthTransport(runner, sql, recipeOrigin, {adminCredential:isolatedAuth?.admin, browser:adminBrowser?verifySignupInBrowser:null});
  } else if (mode === "--attachment") {
    stage = "confirmed account attachment through canonical PostgREST commands";
    verifyAttachment(runner, sql, recipeOrigin);
  } else if (mode === "--browser" || mode === "--browser-attachment") {
    const attachment = mode === "--browser-attachment" ? prepareBrowserAttachment(runner, sql, recipeOrigin) : null;
    await verifySignupInBrowser(runner, destination, attachment);
  } else {
    const result = docker(['exec', '-i', runner, 'node', '--input-type=module', '-'], `(${verifySignup})(${JSON.stringify(destination)},${JSON.stringify(callbackSources)});`);
    assert.equal(result, 'ADM04_LOCAL_AUTH_SIGNUP_PASS');
    console.log(result, JSON.stringify({ networkInternal: true, publishedPorts: 0, mailCaptured: 1,
      confirmationRequired: true, pkce: true, appCallback: callbackSources !== null, referencesPreserved: true, invitationCodeInUrl: false, assurance: 'aal2' }));
  }
} catch (error) {
  if(error instanceof Error && stage === "private pre-auth reservation and persisted provider receipt"){
   const location=error.stack?.split("\n").find(line=>/admin-adm04-local-attachment\.mjs:\d+:\d+/.test(line))?.match(/:\d+:\d+/)?.[0];
   const code=/^[0-9A-Z]{5}(?:\/[A-Z0-9_]{8,90})?$/.test(error.message)?error.message:error.name;
   console.error("ADM04_LOCAL_ADMISSION_FAILURE",code,location??"unknown");
  }
  console.error(error instanceof Error && (error.message.startsWith('ADM04_LOCAL_AUTH_BROWSER_FAILED phase=') || /^ADM04_ATTACHMENT_ASSERT_RPC_[A-Z0-9_]{1,170}$/.test(error.message))
    ? error.message : `ADM04_LOCAL_AUTH_RUNTIME_FAILED stage=${stage}`);
  process.exitCode = 1;
} finally {
  try {
    for (const id of containers.reverse()) docker(['rm', '-fv', id]);
    if (networkId) docker(['network', 'rm', networkId]);
    console.log('ADM04_LOCAL_AUTH_RESOURCES_REMOVED');
  } catch {
    console.error(`ADM04_LOCAL_AUTH_CLEANUP_FAILED network=${network}`);
    process.exitCode = 1;
  }
}
