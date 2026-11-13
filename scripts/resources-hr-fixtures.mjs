import {createClient} from '@supabase/supabase-js';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {project,state,sql} from './resources-hr-runtime.mjs';

export const fixtureFile=join(project,'fixtures-private.json');
export function fixtures(){const value=JSON.parse(readFileSync(fixtureFile,'utf8'));if(value.target!==state().target)throw Error('RH_FIXTURE_TARGET_MISMATCH');return value;}
export async function login(label){
 const fixture=fixtures().accounts[label];if(!fixture)throw Error('RH_FIXTURE_NOT_DECLARED');
 const config=state();
 const client=createClient(config.origin,config.anon,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const result=await client.auth.signInWithPassword({email:fixture.email,password:fixture.password});
 if(result.error||!result.data.session||result.data.user.id!==fixture.id)throw Error('RH_NORMAL_LOGIN_FAILED');
 return {client,session:result.data.session,user:result.data.user};
}
export const quote=value=>`'${String(value).replaceAll("'","''")}'`;
export function insert(table,row){
 if(!/^[a-z_]+$/.test(table))throw Error('RH_FIXTURE_TABLE_INVALID');
 return sql(`INSERT INTO public.${table} SELECT * FROM jsonb_populate_record(null::public.${table},${quote(JSON.stringify(row))}::jsonb) RETURNING id`);
}
async function provision(){
 const saved=existsSync(fixtureFile)?fixtures():null;
 if(saved?.ready){console.log('RH_EXISTING_FIXTURES_PRESERVED');return;}
 const config=state(),accounts=saved?.accounts??{};
 const admin=createClient(config.origin,config.admin,{auth:{persistSession:false,autoRefreshToken:false}});
 for(const label of ['writer','reader','adminDenied','outsider','platform']){
  if(accounts[label])continue;
  const email=`rh-${label.toLowerCase()}-${randomBytes(4).toString('hex')}@fixture.invalid`,password=randomBytes(32).toString('base64url');
  const result=await admin.auth.admin.createUser({email,password,email_confirm:true});
  if(result.error||!result.data.user){console.log(JSON.stringify({stage:'synthetic_account',status:result.error?.status,code:/^[a-z_]+$/.test(result.error?.code??'')?result.error.code:'unavailable'}));throw Error('RH_SYNTHETIC_ACCOUNT_NOT_CREATED');}
  accounts[label]={id:result.data.user.id,email,password};
  writeFileSync(fixtureFile,JSON.stringify({target:config.target,accounts,ready:false}),{mode:0o600});
 }
 const tenantA=randomUUID(),tenantB=randomUUID(),plan=randomUUID(),version=randomUUID();
 // No real person or business fact: all rows below are named QA synthetic.
 sql('BEGIN;'+Object.entries(accounts).map(([label,a])=>`INSERT INTO public.profiles(id,email,full_name) VALUES(${quote(a.id)}::uuid,${quote(a.email)},${quote(`QA RH ${label}`)});`).join('\n')+
 `INSERT INTO public.organizations(id,name,slug,owner_user_id) VALUES(${quote(tenantA)}::uuid,'QA RH SYNTHETIC A','qa-rh-a',${quote(accounts.writer.id)}::uuid),(${quote(tenantB)}::uuid,'QA RH SYNTHETIC B','qa-rh-b',${quote(accounts.outsider.id)}::uuid);
 INSERT INTO public.platform_plans(id,code,name,status,created_by) VALUES(${quote(plan)}::uuid,'qa-rh','QA RH TEST','active',${quote(accounts.writer.id)}::uuid);
 INSERT INTO public.platform_plan_versions(id,plan_id,version,included_seats,created_by) VALUES(${quote(version)}::uuid,${quote(plan)}::uuid,1,25,${quote(accounts.writer.id)}::uuid);
 INSERT INTO public.canonical_plan_entitlements(plan_version_id,entitlement_key,enabled) VALUES(${quote(version)}::uuid,'module.resources',true);
 INSERT INTO public.platform_subscriptions(organization_id,plan_version_id,status,is_current,reason,created_by) VALUES(${quote(tenantA)}::uuid,${quote(version)}::uuid,'active',true,'QA_SYNTHETIC_FIXTURE',${quote(accounts.writer.id)}::uuid),(${quote(tenantB)}::uuid,${quote(version)}::uuid,'active',true,'QA_SYNTHETIC_FIXTURE',${quote(accounts.outsider.id)}::uuid);
 INSERT INTO public.organization_members(organization_id,user_id,role,status) VALUES
 (${quote(tenantA)}::uuid,${quote(accounts.writer.id)}::uuid,'admin','active'),
 (${quote(tenantA)}::uuid,${quote(accounts.reader.id)}::uuid,'member','active'),
 (${quote(tenantA)}::uuid,${quote(accounts.adminDenied.id)}::uuid,'admin','active'),
 (${quote(tenantB)}::uuid,${quote(accounts.outsider.id)}::uuid,'admin','active');
 INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,effect,scope_key,reason) VALUES
 (${quote(tenantA)}::uuid,${quote(accounts.reader.id)}::uuid,'resources','WRITE','deny','tenant','QA_SYNTHETIC_PERMISSION_TEST'),
 (${quote(tenantA)}::uuid,${quote(accounts.adminDenied.id)}::uuid,'resources','WRITE','deny','tenant','QA_SYNTHETIC_PERMISSION_TEST');
 INSERT INTO public.platform_superadmins(user_id,status,reason,approved_by,t0_reference) VALUES(${quote(accounts.platform.id)}::uuid,'active','QA_SYNTHETIC_CANONICAL_RULE_TEST',${quote(accounts.writer.id)}::uuid,'QA_SYNTHETIC_NOT_REAL_AUTHORITY'); COMMIT;`);
 writeFileSync(fixtureFile,JSON.stringify({target:config.target,accounts,tenantA,tenantB,plan,version,ready:true}),{mode:0o600});
 await login('writer');await login('reader');console.log('RH_SYNTHETIC_FIXTURES_NORMAL_LOGIN_READY');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{await provision();}catch{console.error('RH_FIXTURE_PROVISION_NOT_CONFIRMED');process.exitCode=1;}}
