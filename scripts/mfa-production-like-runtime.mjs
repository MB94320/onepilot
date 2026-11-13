import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const target = 'p6one_mfa_production_like_20261022';
export const project = join(tmpdir(), target);
export const dbContainer = `${target}_db`;
const network = `${target}_network`;
const accessNetwork = `${target}_access`;
const names = ['rest','auth','mail','db'].map(suffix => `${target}_${suffix}`);
const privateState = join(project, 'runtime-private.json');
export function docker(args, input) {
  const result = spawnSync('docker', args, { input, encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  if (result.status !== 0) throw new Error('MFA_DISPOSABLE_DOCKER_OPERATION_FAILED');
  return result.stdout.trim();
}
export function sql(text) {
  return docker(['exec','-i',dbContainer,'psql','-X','-w','-U','postgres','-d',target,'-At','-v','ON_ERROR_STOP=1'], text);
}
export function runtimeState() {
  const state = JSON.parse(readFileSync(privateState, 'utf8'));
  if (state.target !== target || state.auth !== 'http://127.0.0.1:56531' || state.rest !== 'http://127.0.0.1:56532') throw new Error('MFA_DISPOSABLE_TARGET_MISMATCH');
  return state;
}
function cliToken(role) {
  const output = spawnSync('cmd.exe', ['/d','/s','/c',`npx supabase gen bearer-jwt --role ${role} --valid-for 3h --workdir ${project}`], { encoding: 'utf8', windowsHide: true });
  const token = output.stdout?.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/)?.[0];
  if (output.status || !token) throw new Error('MFA_OFFICIAL_CLI_TEST_CREDENTIAL_FAILED');
  return token;
}
export function refreshTestCredentials() {
  const state=runtimeState();
  const expires=JSON.parse(Buffer.from(state.admin.split('.')[1],'base64url').toString('utf8')).exp;
  if(expires>Date.now()/1000+600) return;
  state.admin=cliToken('service_role'); state.anon=cliToken('anon');
  writeFileSync(privateState,JSON.stringify(state),{mode:0o600});
}
async function waitFor(test, stage) {
  for (let i=0; i<45; i++) { try { if (await test()) return; } catch { /* no raw provider/credential logging */ } await new Promise(resolve=>setTimeout(resolve, 1000)); }
  throw new Error(`MFA_DISPOSABLE_${stage}_UNAVAILABLE`);
}
function run(suffix, image, env, port) {
  docker(['run','-d','--name',`${target}_${suffix}`,'--label',`p6one.mfa.target=${target}`,'--network',network,
    ...(port ? ['-p',`127.0.0.1:${port.host}:${port.container}`] : []), ...Object.entries(env).flatMap(([k,v])=>['-e',`${k}=${v}`]), image]);
  if (port) docker(['network','connect',accessNetwork,`${target}_${suffix}`]);
}
export async function start() {
  // Never inspect/reuse/restart a frozen service. Existing disposable state is
  // refused, not reset. No published database port and no external network.
  if (names.some(name => spawnSync('docker',['inspect','--format','{{.Name}}',name],{encoding:'utf8',windowsHide:true}).status===0)) throw new Error('MFA_DISPOSABLE_ALREADY_EXISTS');
  const keys = JSON.parse(readFileSync(join(project,'supabase','signing_keys.json'),'utf8'));
  if (!Array.isArray(keys) || !keys.length) throw new Error('MFA_EPHEMERAL_SIGNING_KEY_REQUIRED');
  const publicKeys = keys.map(key => Object.fromEntries(Object.entries(key).filter(([name])=>!['d','p','q','dp','dq','qi','oth'].includes(name))));
  const admin = cliToken('service_role'); const anon = cliToken('anon');
  const password = randomBytes(32).toString('hex');
  const authPassword = randomBytes(32).toString('hex');
  const state = { target, admin, anon, auth:'http://127.0.0.1:56531', rest:'http://127.0.0.1:56532', mail:'http://127.0.0.1:56526' };
  writeFileSync(privateState, JSON.stringify(state), { mode:0o600 }); // generated runtime state, outside Git
  docker(['network','create','--internal','--label',`p6one.mfa.target=${target}`,network]);
  docker(['network','create','--label',`p6one.mfa.target=${target}`,'--opt','com.docker.network.bridge.enable_ip_masquerade=false',accessNetwork]);
  run('db','postgres:17.6',{POSTGRES_DB:target,POSTGRES_PASSWORD:password},null);
  await waitFor(()=>{sql('SELECT 1'); return true;},'POSTGRES');
  console.log('MFA_DISPOSABLE_POSTGRES_READY');
  sql(`CREATE ROLE supabase_auth_admin LOGIN PASSWORD '${authPassword}'; CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE ROLE authenticator LOGIN NOINHERIT; GRANT anon,authenticated,service_role TO authenticator;
    CREATE SCHEMA extensions; CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
    GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
    GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;`);
  run('mail','public.ecr.aws/supabase/mailpit:v1.22.3',{}, {host:56526,container:8025});
  run('auth','public.ecr.aws/supabase/gotrue:v2.192.0',{
    GOTRUE_API_HOST:'0.0.0.0',GOTRUE_API_PORT:'8080',API_EXTERNAL_URL:'http://127.0.0.1:56531',
    GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:`postgres://supabase_auth_admin:${authPassword}@${dbContainer}:5432/${target}?search_path=auth`,
    GOTRUE_SITE_URL:'http://127.0.0.1:56533',GOTRUE_DISABLE_SIGNUP:'true',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',
    GOTRUE_JWT_SECRET:randomBytes(48).toString('hex'),GOTRUE_JWT_KEYS:JSON.stringify(keys),GOTRUE_JWT_KEY_ID:keys[0].kid,
    GOTRUE_JWT_ADMIN_ROLES:'service_role',GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_JWT_AUD:'authenticated',
    GOTRUE_JWT_EXP:'3600',GOTRUE_MFA_TOTP_ENROLL_ENABLED:'true',GOTRUE_MFA_TOTP_VERIFY_ENABLED:'true',
    GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED:'true',GOTRUE_LOG_LEVEL:'error',GOTRUE_MAILER_AUTOCONFIRM:'false',
    GOTRUE_SMTP_HOST:`${target}_mail`,GOTRUE_SMTP_PORT:'1025',GOTRUE_SMTP_ADMIN_EMAIL:'security@production-like.invalid',
  },{host:56531,container:8080});
  await waitFor(async()=> (await fetch(`${state.auth}/health`)).ok,'AUTH');
  console.log('MFA_DISPOSABLE_AUTH_READY');
  await finishRuntime(state, publicKeys);
}
async function finishRuntime(state, publicKeys) {
  const restPassword=randomBytes(32).toString('hex');
  // Schema-only synthetic prerequisites: NO business records copied or used.
  sql(`CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
   CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(auth.jwt()->>'sub','')::uuid $$;
   GRANT EXECUTE ON FUNCTION auth.jwt(),auth.uid() TO anon,authenticated,service_role;
   ALTER ROLE authenticator PASSWORD '${restPassword}';
   CREATE TABLE public.organization_members(user_id uuid,organization_id uuid,status text,suspended_at timestamptz,revoked_at timestamptz);
   CREATE TABLE public.platform_superadmins(user_id uuid PRIMARY KEY,status text,suspended_at timestamptz,revoked_at timestamptz,starts_at timestamptz,ends_at timestamptz);
   CREATE TABLE public.canonical_access_grants(id uuid); CREATE TABLE public.platform_access_grants(id uuid); CREATE TABLE public.project_access_grants(id uuid);
   CREATE FUNCTION public.prevent_authorization_audit_mutation() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='AUDIT_IMMUTABLE'; END $$;
   CREATE TABLE public.mfa_probe(id integer PRIMARY KEY); INSERT INTO public.mfa_probe VALUES(1);
   ALTER TABLE public.mfa_probe ENABLE ROW LEVEL SECURITY; CREATE POLICY fixture_probe_read ON public.mfa_probe FOR SELECT TO authenticated USING(true);
   GRANT SELECT ON public.mfa_probe TO authenticated;
   CREATE FUNCTION public.mfa_probe_rpc() RETURNS integer LANGUAGE sql SECURITY INVOKER AS $$ SELECT count(*)::integer FROM public.mfa_probe $$;
   REVOKE ALL ON FUNCTION public.mfa_probe_rpc() FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.mfa_probe_rpc() TO authenticated;
   GRANT CONNECT ON DATABASE ${target} TO authenticator;
   ALTER ROLE authenticator IN DATABASE ${target} SET pgrst.db_pre_request='public.p6one_mfa_recovery_guard';`);
  run('rest','public.ecr.aws/supabase/postgrest:v14.12',{
    PGRST_DB_URI:`postgres://authenticator:${restPassword}@${dbContainer}:5432/${target}`,
    PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:JSON.stringify({keys:publicKeys}),
    PGRST_SERVER_PORT:'3000',PGRST_LOG_LEVEL:'error',
  },{host:56532,container:3000});
  console.log('MFA_DISPOSABLE_CREATED');
}
async function resume() {
  const state=runtimeState();
  if(docker(['inspect','--format','{{index .Config.Labels "p6one.mfa.target"}}',`${target}_auth`])!==target) throw new Error('MFA_DISPOSABLE_LABEL_MISMATCH');
  // Recovery of a partially initialized disposable test service only.
  sql('ALTER FUNCTION auth.uid() OWNER TO supabase_auth_admin; ALTER FUNCTION auth.jwt() OWNER TO supabase_auth_admin;');
  docker(['start',`${target}_auth`]);
  await waitFor(async()=> (await fetch(`${state.auth}/health`)).ok,'AUTH');
  const keys=JSON.parse(readFileSync(join(project,'supabase','signing_keys.json'),'utf8'));
  await finishRuntime(state,keys.map(key=>Object.fromEntries(Object.entries(key).filter(([name])=>!['d','p','q','dp','dq','qi','oth'].includes(name)))));
}
async function resumeAccess() {
  const state=runtimeState();
  // All three existing resources are checked before touching any one of them.
  for (const suffix of ['db','auth','mail']) {
    if(docker(['inspect','--format','{{index .Config.Labels "p6one.mfa.target"}}',`${target}_${suffix}`])!==target) throw new Error('MFA_DISPOSABLE_LABEL_MISMATCH');
  }
  const present=spawnSync('docker',['network','inspect','--format','{{index .Labels "p6one.mfa.target"}}',accessNetwork],{encoding:'utf8',windowsHide:true});
  if(present.status!==0) docker(['network','create','--label',`p6one.mfa.target=${target}`,'--opt','com.docker.network.bridge.enable_ip_masquerade=false',accessNetwork]);
  else if(present.stdout.trim()!==target) throw new Error('MFA_DISPOSABLE_NETWORK_MISMATCH');
  for(const suffix of ['auth','mail']) {
    const connected=docker(['inspect','--format','{{json .NetworkSettings.Networks}}',`${target}_${suffix}`]);
    if(!Object.hasOwn(JSON.parse(connected),accessNetwork)) docker(['network','connect',accessNetwork,`${target}_${suffix}`]);
  }
  await waitFor(async()=> (await fetch(`${state.auth}/health`,{signal:AbortSignal.timeout(2000)})).ok,'AUTH');
  const keys=JSON.parse(readFileSync(join(project,'supabase','signing_keys.json'),'utf8'));
  const publicKeys=keys.map(key=>Object.fromEntries(Object.entries(key).filter(([name])=>!['d','p','q','dp','dq','qi','oth'].includes(name))));
  const objects=sql("SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='mfa_probe'");
  if(objects!=='0') throw new Error('MFA_DISPOSABLE_BASELINE_ALREADY_PRESENT');
  await finishRuntime(state,publicKeys);
}
async function configureOtpTemplate() {
  const name=`${target}_auth`;
  const old=JSON.parse(docker(['inspect',name]))[0];
  if(old.Config.Labels?.['p6one.mfa.target']!==target || old.Mounts.length) throw new Error('MFA_DISPOSABLE_AUTH_CONTEXT_MISMATCH');
  if(old.Config.Env.some(value=>value.startsWith('GOTRUE_MAILER_TEMPLATES_MAGIC_LINK='))) {
    console.log('MFA_DISPOSABLE_OTP_TEMPLATE_ALREADY_CONFIGURED');return;
  }
  const templateName=`${target}_template`;
  docker(['run','-d','--name',templateName,'--label',`p6one.mfa.target=${target}`,'--network',network,'--entrypoint','node',
    'public.ecr.aws/supabase/studio:2026.06.03-sha-0bca601','-e',
    "require('node:http').createServer((req,res)=>{res.setHeader('content-type','text/html');res.end('<h2>Vérification de votre identité</h2><p>Votre code : {{ .Token }}</p>');}).listen(8081,'0.0.0.0')"]);
  docker(['stop',name]);docker(['rename',name,`${name}_before_template`]);
  const env=Object.fromEntries(old.Config.Env.map(value=>{const i=value.indexOf('=');return [value.slice(0,i),value.slice(i+1)];}));
  env.GOTRUE_MAILER_TEMPLATES_MAGIC_LINK=`http://${templateName}:8081/`;
  run('auth',old.Config.Image,env,{host:56531,container:8080});
  await waitFor(async()=> (await fetch(`${runtimeState().auth}/health`,{signal:AbortSignal.timeout(2000)})).ok,'AUTH');
  console.log('MFA_DISPOSABLE_OTP_TEMPLATE_CONFIGURED_OTHER_ENV_UNCHANGED');
}
export function stop() {
  const ownNames=[...names,`${target}_template`,`${target}_auth_before_template`];
  for (const name of ownNames) {
    const present=spawnSync('docker',['inspect','--format','{{.Name}}',name],{encoding:'utf8',windowsHide:true});
    if(present.status!==0) continue;
    const label=docker(['inspect','--format','{{index .Config.Labels "p6one.mfa.target"}}',name]);
    if(label!==target) throw new Error('MFA_DISPOSABLE_LABEL_MISMATCH');
    docker(['stop',name]);
  }
  console.log('MFA_DISPOSABLE_STOPPED_RECOVERABLE');
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try { if(process.argv[2]==='start') await start(); else if(process.argv[2]==='configure-otp-template') await configureOtpTemplate(); else if(process.argv[2]==='resume-access') await resumeAccess(); else if(process.argv[2]==='resume') await resume(); else if(process.argv[2]==='stop') stop(); else throw new Error('MFA_RUNTIME_ACTION_REQUIRED'); }
  catch(error) { console.error(/^[A-Z0-9_]+$/.test(error.message)?error.message:'MFA_RUNTIME_FAILED_NO_RAW_LOG'); process.exitCode=1; }
}
