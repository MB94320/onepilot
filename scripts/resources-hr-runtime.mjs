import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:http';

export const target='p6one_resources_hr_20261022';
export const project=join(tmpdir(),target);
const db=`${target}_db`,network=`${target}_network`;
const privateFile=join(project,'runtime-private.json');
function run(command,args,input){
 const r=spawnSync(command,args,{input,encoding:'utf8',windowsHide:true,maxBuffer:64*1024*1024});
 if(r.status!==0){
  if(command==='docker'&&args.includes('psql')){
   const sqlState=/ERROR:\s+([0-9A-Z]{5})(?:\s|$)/m.exec(r.stderr??'')?.[1];
   const stage=[...(r.stdout??'').matchAll(/^RH_PORT_[A-Z_0-9]+$/gm)].at(-1)?.[0];
   // Only SQLSTATE and our own fixed stage labels may leave this process.
   // Never print raw SQL errors or read a previous private error log.
   throw Error(`${stage??'RH_SQL_OPERATION'}_${sqlState??'FAILED'}`);
  }
  throw Error('RH_LOCAL_OPERATION_FAILED');
 }
 return r.stdout.trim();
}
export const docker=(args,input)=>run('docker',args,input);
export function state(){const value=JSON.parse(readFileSync(privateFile,'utf8'));if(value.target!==target||value.origin!=='http://127.0.0.1:56630')throw Error('RH_TARGET_MISMATCH');return value;}
export function sql(statement){return docker(['exec','-i',db,'psql','-X','-w','-U','postgres','-d',target,'-At','-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate'],statement);}
async function wait(test){for(let i=0;i<40;i++){try{if(await test())return;}catch{}await new Promise(r=>setTimeout(r,500));}throw Error('RH_SERVICE_NOT_READY');}
function cli(args){return run('cmd.exe',['/d','/s','/c',`npx supabase ${args} --workdir ${project}`]);}
function token(role){const out=cli(`gen bearer-jwt --role ${role} --valid-for 8h`);const value=out.match(/eyJ[\w-]+\.[\w-]+\.[\w-]+/)?.[0];if(!value)throw Error('RH_OFFICIAL_TEST_TOKEN_MISSING');return value;}
function container(suffix,image,env,port){docker(['run','-d','--name',`${target}_${suffix}`,'--label',`p6one.rh.target=${target}`,'--network',network,
 ...(port?['-p',`127.0.0.1:${port.host}:${port.inner}`]:[]),...Object.entries(env).flatMap(([k,v])=>['-e',`${k}=${v}`]),image]);}
async function start(){
 mkdirSync(project,{recursive:true});
 if(existsSync(privateFile))throw Error('RH_EXISTING_RUNTIME_NOT_RECREATED');
 for(const suffix of ['db','auth','rest'])if(spawnSync('docker',['inspect','--format','{{.Name}}',`${target}_${suffix}`],{windowsHide:true,stdio:'ignore'}).status===0)throw Error('RH_CONTAINER_ALREADY_EXISTS');
 if(!existsSync(join(project,'supabase','config.toml')))cli('init');
 const keyPath=join(project,'supabase','signing_keys.json');
 if(!existsSync(keyPath)){
  const generated=JSON.parse(cli('gen signing-key --algorithm ES256'));
  writeFileSync(keyPath,JSON.stringify(Array.isArray(generated)?generated:[generated]),{mode:0o600});
 }
 const configPath=join(project,'supabase','config.toml');
 const config=readFileSync(configPath,'utf8');
 writeFileSync(configPath,config.replace(/^# signing_keys_path = .*$/m,'signing_keys_path = "./signing_keys.json"'));
 const keys=JSON.parse(readFileSync(join(project,'supabase','signing_keys.json'),'utf8'));
 const admin=token('service_role'),anon=token('anon');
 const credentials={db:randomBytes(32).toString('hex'),auth:randomBytes(32).toString('hex'),rest:randomBytes(32).toString('hex')};
 writeFileSync(privateFile,JSON.stringify({target,admin,anon,origin:'http://127.0.0.1:56630',auth:'http://127.0.0.1:56631',rest:'http://127.0.0.1:56632',credentials}),{mode:0o600});
 docker(['network','create','--label',`p6one.rh.target=${target}`,'--opt','com.docker.network.bridge.enable_ip_masquerade=false',network]);
 container('db','postgres:17.6',{POSTGRES_DB:target,POSTGRES_PASSWORD:credentials.db});
 await wait(()=>{sql('SELECT 1');return true;});
 sql(`CREATE ROLE supabase_auth_admin LOGIN PASSWORD '${credentials.auth}'; CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;
 CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
 CREATE ROLE authenticator LOGIN NOINHERIT PASSWORD '${credentials.rest}'; GRANT anon,authenticated,service_role TO authenticator;
 CREATE ROLE supabase_admin NOLOGIN; CREATE ROLE supabase_storage_admin NOLOGIN; CREATE ROLE supabase_read_only_user NOLOGIN;
 CREATE SCHEMA extensions; CREATE EXTENSION pgcrypto WITH SCHEMA extensions; CREATE EXTENSION "uuid-ossp" WITH SCHEMA extensions;
 GRANT USAGE ON SCHEMA public,auth,extensions TO anon,authenticated,service_role;`);
 container('auth','public.ecr.aws/supabase/gotrue:v2.192.0',{
  GOTRUE_API_HOST:'0.0.0.0',GOTRUE_API_PORT:'8080',API_EXTERNAL_URL:'http://127.0.0.1:56630/auth/v1',
  GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:`postgres://supabase_auth_admin:${credentials.auth}@${db}:5432/${target}?search_path=auth`,
  GOTRUE_SITE_URL:'http://localhost:3003',GOTRUE_URI_ALLOW_LIST:'http://localhost:3003/**',GOTRUE_DISABLE_SIGNUP:'true',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',
  GOTRUE_JWT_SECRET:randomBytes(48).toString('hex'),GOTRUE_JWT_KEYS:JSON.stringify(keys),GOTRUE_JWT_KEY_ID:keys[0].kid,
  GOTRUE_JWT_ADMIN_ROLES:'service_role',GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_JWT_AUD:'authenticated',GOTRUE_JWT_EXP:'3600',
  GOTRUE_MFA_TOTP_ENROLL_ENABLED:'true',GOTRUE_MFA_TOTP_VERIFY_ENABLED:'true',GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED:'true',GOTRUE_LOG_LEVEL:'error',
 },{host:56631,inner:8080});
 await wait(async()=> (await fetch(state().auth+'/health',{signal:AbortSignal.timeout(2000)})).ok);
 console.log('RH_ISOLATED_DB_AUTH_READY');
}
function schema(){
 const tablesPresent=sql("SELECT to_regclass('public.hr_employees') IS NOT NULL")==='t';
 if(tablesPresent&&sql('SELECT count(*) FROM public.hr_employees')!=='0')throw Error('RH_EXISTING_FIXTURES_NOT_REBUILT');
 const source=query=>docker(['exec','-i','supabase_db_p6one-v18-lot0-restore','psql','-X','-U','postgres','-d','p6one_business_completion_20261012a','-At','-v','ON_ERROR_STOP=1'],`BEGIN READ ONLY;${query};ROLLBACK;`).split('\n').filter(line=>!['BEGIN','ROLLBACK'].includes(line)).join('\n');
 // Exact approved RH scope, plus the existing authority's structural dependencies.
 // No broad schema import, no delivery/commercial/profile workflow port.
 const roots=['organizations','organization_members','profiles','platform_superadmins','platform_subscriptions',
  'canonical_access_grants','canonical_role_registry','canonical_module_registry','canonical_permission_registry','canonical_role_permissions',
  'canonical_plan_entitlements','canonical_entitlement_registry','canonical_scope_registry',
  'hr_employees','hr_employee_contracts','hr_employee_sequences','hr_audit_logs','hr_settings','hr_sites','hr_departments','hr_jobs','hr_job_families','hr_functions',
  'hr_contract_types','hr_work_schedules','hr_employer_charge_profiles','hr_holiday_calendars','hr_holidays','hr_employee_skills','hr_skill_catalog','hr_skill_domains','hr_skills'];
 const names=roots.map(name=>`'public.${name}'::regclass`).join(',');
 const tables=JSON.parse(source(`WITH RECURSIVE needed(oid) AS (SELECT unnest(ARRAY[${names}])::oid UNION SELECT c.confrelid FROM pg_constraint c JOIN needed d ON c.conrelid=d.oid WHERE c.contype='f') SELECT json_agg(c.relname ORDER BY c.relname) FROM needed d JOIN pg_class c ON c.oid=d.oid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'`));
 const allowed=new Set([...roots,'companies','platform_plans','platform_plan_versions']);
 if(tables.some(name=>!allowed.has(name))){writeFileSync(join(project,'rh-schema-dependencies.json'),JSON.stringify(tables));throw Error('RH_SCHEMA_DEPENDENCY_REVIEW_REQUIRED');}
 const dump=section=>docker(['exec','-e','PGOPTIONS=-c default_transaction_read_only=on','supabase_db_p6one-v18-lot0-restore',
  'pg_dump','-U','postgres','-d','p6one_business_completion_20261012a','--schema-only','--no-owner',`--section=${section}`,...tables.flatMap(name=>['--table',`public.${name}`])]);
 const enumSql=source(`SELECT coalesce(string_agg(format('CREATE TYPE %I.%I AS ENUM (%s);',n.nspname,t.typname,(SELECT string_agg(quote_literal(e.enumlabel),',' ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid)),E'\n'),'') FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE t.typtype='e' AND t.oid IN (SELECT a.atttypid FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid WHERE c.relname=ANY(ARRAY[${tables.map(n=>`'${n}'`).join(',')}]) AND a.attnum>0)`);
 const functions=new Map();
 const queue=['is_platform_superadmin','current_organization_role','is_organization_member','has_organization_role','current_hr_employee_id','p6one_authorization_decision','p6one_authorize',
  'create_hr_employee_with_contract','update_hr_employee_with_contract','set_hr_employee_archived','get_hr_employee_holiday_calendar','get_hr_employee_active_contract'];
 const triggerNames=JSON.parse(source(`SELECT coalesce(json_agg(DISTINCT p.proname),'[]') FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relname=ANY(ARRAY[${tables.filter(n=>n.startsWith('hr_')).map(n=>`'${n}'`).join(',')}]) AND NOT t.tgisinternal`));queue.push(...triggerNames);
 for(let i=0;i<queue.length;i++){
  const name=queue[i];if(functions.has(name))continue;
  if(!/^[a-z0-9_]+$/.test(name))throw Error('RH_FUNCTION_NAME_INVALID');
  const definitions=source(`SELECT coalesce(json_agg(pg_get_functiondef(p.oid)),'[]') FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='${name}' AND p.prokind='f'`);
  const bodies=JSON.parse(definitions);functions.set(name,bodies.join('\n'));
  for(const match of bodies.join('\n').matchAll(/public\.([a-z0-9_]+)\s*\(/g))if(!functions.has(match[1])&&!queue.includes(match[1]))queue.push(match[1]);
 }
 const snapshot={tables,functions:[...functions.keys()]};
 writeFileSync(join(project,'rh-schema-allowlist.json'),JSON.stringify(snapshot,null,2));
 const before=dump('pre-data');
 // Non-RH boundary tables are empty structural dependencies, not runnable
 // copies of organization provisioning, subscription or commercial workflows.
 const after=dump('post-data').replace(/^CREATE (?:CONSTRAINT )?TRIGGER [^]*?;\n/gm,statement=>/ON public\.hr_[a-z_]+/.test(statement)?statement:'');
 sql(`CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid $$;
 CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
 CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_setting('request.jwt.claims',true)::jsonb->>'role' $$;
 GRANT EXECUTE ON FUNCTION auth.uid(),auth.jwt(),auth.role() TO anon,authenticated,service_role;`);
 if(!tablesPresent)sql(enumSql+'\n'+before);
 sql("SET check_function_bodies=false;\n"+[...functions.values()].filter(Boolean).join(';\n')+';');
 sql('BEGIN;\n'+after+'\nCOMMIT;');
 for(const view of ['hr_employee_overview','hr_employee_audit_history'])sql(`CREATE VIEW public.${view} AS ${source(`SELECT pg_get_viewdef('public.${view}'::regclass,true)`)}`);
 // Published registry values, not memberships/grants/accounts or real HR rows.
 for(const table of ['canonical_role_registry','canonical_module_registry','canonical_permission_registry','canonical_scope_registry','canonical_role_permissions','canonical_entitlement_registry']){
  const rows=JSON.parse(source(`SELECT coalesce(json_agg(t),'[]') FROM public.${table} t`));
  sql(`INSERT INTO public.${table} SELECT * FROM json_populate_recordset(null::public.${table},'${JSON.stringify(rows).replaceAll("'","''")}')`);
 }
 console.log('RH_CANONICAL_SCHEMA_ONLY_IMPORTED_NO_BUSINESS_ROWS');
}
async function rest(){
 const current=state();
 const keys=JSON.parse(readFileSync(join(project,'supabase','signing_keys.json'),'utf8')).map(k=>Object.fromEntries(Object.entries(k).filter(([name])=>!['d','p','q','dp','dq','qi','oth'].includes(name))));
 container('rest','public.ecr.aws/supabase/postgrest:v14.12',{
  PGRST_DB_URI:`postgres://authenticator:${current.credentials.rest}@${db}:5432/${target}`,PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',
  PGRST_JWT_SECRET:JSON.stringify({keys}),PGRST_SERVER_PORT:'3000',PGRST_LOG_LEVEL:'error',
 },{host:56632,inner:3000});
 await wait(async()=> (await fetch(current.rest+'/',{headers:{apikey:current.anon,Authorization:`Bearer ${current.anon}`},signal:AbortSignal.timeout(3000)})).ok);
 console.log('RH_ISOLATED_REST_READY');
}
function gateway(){
 const expected=state();
 createServer(async(req,res)=>{
  const origin=req.headers.origin;
  if(origin&&!['http://localhost:3003','http://127.0.0.1:3003'].includes(origin)){res.writeHead(403);res.end();return;}
  if(origin)res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','authorization,apikey,content-type,x-client-info,prefer,accept-profile,content-profile,x-supabase-api-version');
  res.setHeader('Access-Control-Allow-Methods','GET,POST,PUT,PATCH,DELETE,OPTIONS');if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
  const prefix=req.url?.startsWith('/auth/v1/')?'/auth/v1':req.url?.startsWith('/rest/v1')?'/rest/v1':null;
  if(!prefix){res.writeHead(404);res.end();return;}
  try{const body=[];for await(const part of req)body.push(part);const response=await fetch((prefix==='/auth/v1'?expected.auth:expected.rest)+req.url.slice(prefix.length),{
   method:req.method,headers:Object.fromEntries(Object.entries(req.headers).filter(([key])=>!['host','connection','content-length'].includes(key))),
   body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(body),redirect:'error'});
   res.writeHead(response.status,Object.fromEntries([...response.headers].filter(([key])=>!['content-encoding','content-length','transfer-encoding','access-control-allow-origin'].includes(key))));res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.writeHead(502);res.end('RH_LOCAL_UPSTREAM_UNAVAILABLE');}
 }).listen(56630,'127.0.0.1',()=>console.log('RH_GATEWAY_LOOPBACK_READY'));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{if(process.argv[2]==='start')await start();else if(process.argv[2]==='schema')schema();else if(process.argv[2]==='rest')await rest();else if(process.argv[2]==='gateway')gateway();
 else if(process.argv[2]==='apply'){
  if(!/^supabase[/\\]migrations[/\\][0-9]{14}_p6one_resources_hr_[a-z_]+\.sql$/.test(process.argv[3]??''))throw Error('RH_MIGRATION_ALLOWLIST_REQUIRED');
  sql(`SET p6one.rh_apply_target='${target}';`+readFileSync(process.argv[3],'utf8'));console.log('RH_TARGET_MIGRATION_APPLIED');
 }else throw Error('RH_RUNTIME_ACTION_REQUIRED');}
 catch(error){console.error(/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_RUNTIME_FAILED_NO_RAW_LOG');process.exitCode=1;}
}
