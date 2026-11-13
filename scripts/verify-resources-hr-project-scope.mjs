import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {sql,docker,project,target} from './resources-hr-runtime.mjs';
import {fixtures,login,quote} from './resources-hr-fixtures.mjs';

// Preflight only. It cannot install persistently or create permissions/fixtures.
// Identity claims below come verbatim from normal Auth sessions verified with
// getUser, never from a manufactured JWT. This is a SQL/RLS test, not UI proof.
const q=quote,hash=value=>createHash('sha256').update(value).digest('hex');
const fixture=fixtures();
const accounts=[];
for(const label of ['writer','reader','adminDenied','outsider','platform']){
 const auth=await login(label),verified=await auth.client.auth.getUser(auth.session.access_token);
 if(verified.error||verified.data.user?.id!==fixture.accounts[label].id)throw Error('RH_VERIFIED_NORMAL_IDENTITY_REQUIRED');
 const claims=JSON.parse(Buffer.from(auth.session.access_token.split('.')[1],'base64url').toString('utf8'));
 if(claims.sub!==verified.data.user.id)throw Error('RH_AUTH_CLAIMS_MISMATCH');
 accounts.push({label,claims});
}
if(sql('SELECT current_database()')!==target)throw Error('RH_TARGET_REQUIRED');
const signatures=['p6one_delivery.guard(uuid,text,text,text,uuid)','p6one_delivery.target_guard(uuid,text,uuid,text)','public.p6_project_resource_scope(uuid,uuid)'];
if(signatures.some(name=>sql(`SELECT to_regprocedure(${q(name)}) IS NOT NULL`)==='t'))throw Error('RH_EXISTING_SCOPE_NOT_REPLACED');
const source=docker(['exec','-i','supabase_db_p6one-v18-lot0-restore','psql','-X','-w','-U','postgres','-d','p6one_business_completion_20261012a','-At','-v','ON_ERROR_STOP=1'],`BEGIN READ ONLY;SELECT json_agg(pg_get_functiondef(oid) ORDER BY proname) FROM pg_proc WHERE oid IN ('p6one_delivery.guard(uuid,text,text,text,uuid)'::regprocedure,'p6one_delivery.target_guard(uuid,text,uuid,text)'::regprocedure);COMMIT;`).split('\n').filter(line=>!['BEGIN','COMMIT'].includes(line)).join('\n');
const guards=JSON.parse(source);if(guards.length!==2)throw Error('RH_EXACT_GUARDS_REQUIRED');
const migration=readFileSync('supabase/migrations/20261027123000_p6one_project_resource_read_scope.sql','utf8');
const scopeBody=migration.replace(/^BEGIN;$/m,'').replace(/^COMMIT;$/m,'');
const bootstrap='CREATE SCHEMA p6one_delivery;'+guards.map(definition=>definition.trimEnd()+';\n').join('')+signatures.slice(0,2).map(name=>`REVOKE ALL ON FUNCTION ${name} FROM PUBLIC,anon,authenticated;`).join('');
writeFileSync(join(project,'project-resource-scope-prepared.sql'),'BEGIN;'+bootstrap+scopeBody+'COMMIT;');
writeFileSync(join(project,'project-resource-scope-rollback.sql'),`BEGIN;DROP FUNCTION public.p6_project_resource_scope(uuid,uuid);DROP FUNCTION p6one_delivery.target_guard(uuid,text,uuid,text);DROP FUNCTION p6one_delivery.guard(uuid,text,text,text,uuid);DROP SCHEMA p6one_delivery RESTRICT;COMMIT;`);
const fixtureProject=sql(`SELECT id FROM public.project_projects WHERE organization_id=${q(fixture.tenantA)}::uuid ORDER BY id LIMIT 1`);
if(!fixtureProject)throw Error('RH_EXISTING_CANONICAL_PROJECT_REQUIRED');
const cases=accounts.map(account=>({...account,tenant:fixture.tenantA,projectId:fixtureProject}));
cases.push({...accounts[0],label:'writer_wrong_tenant',tenant:fixture.tenantB,projectId:fixtureProject},{...accounts[0],label:'writer_missing_object',tenant:fixture.tenantA,projectId:'00000000-0000-0000-0000-000000000001'});
const deny=(role,claims,tenant,projectId,label)=>`SAVEPOINT probe;SET LOCAL ROLE ${role};DO $claims$ BEGIN PERFORM set_config('request.jwt.claims',${q(JSON.stringify(claims))},true);END $claims$;DO $probe$ BEGIN BEGIN PERFORM public.p6_project_resource_scope(${q(tenant)}::uuid,${q(projectId)}::uuid);RAISE EXCEPTION 'RH_UNEXPECTED_PROJECT_ALLOW';EXCEPTION WHEN insufficient_privilege THEN NULL;END;END $probe$;ROLLBACK TO SAVEPOINT probe;SELECT '${label}:DENIED';`;
const fingerprint=()=>sql(`SELECT md5(jsonb_build_object('resources',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.hr_employees t),'contracts',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.hr_employee_contracts t),'projects',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.project_projects t),'tasks',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.project_tasks t),'grants',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.canonical_access_grants t),'memberships',(SELECT jsonb_agg(to_jsonb(t) ORDER BY organization_id,user_id) FROM public.organization_members t),'entitlements',(SELECT jsonb_agg(to_jsonb(t) ORDER BY plan_version_id,entitlement_key) FROM public.canonical_plan_entitlements t))::text)`);
const before=fingerprint();
const assertions=`DO $$BEGIN
 IF has_function_privilege('anon','public.p6_project_resource_scope(uuid,uuid)','EXECUTE') OR NOT has_function_privilege('authenticated','public.p6_project_resource_scope(uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'RH_SCOPE_ACL_INVALID';END IF;
 IF has_function_privilege('authenticated','p6one_delivery.guard(uuid,text,text,text,uuid)','EXECUTE') OR has_function_privilege('authenticated','p6one_delivery.target_guard(uuid,text,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'RH_PRIVATE_GUARD_EXPOSED';END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid='public.p6_project_resource_scope(uuid,uuid)'::regprocedure AND prosecdef AND provolatile='s' AND proconfig @> ARRAY['search_path=pg_catalog']) THEN RAISE EXCEPTION 'RH_SCOPE_EXECUTION_CONTEXT_INVALID';END IF;
END$$;`;
const output=sql('BEGIN;'+bootstrap+scopeBody+assertions+cases.map(c=>deny('authenticated',c.claims,c.tenant,c.projectId,c.label)).join('')+deny('anon',{},fixture.tenantA,fixtureProject,'anon')+`SELECT json_agg(pg_get_functiondef(oid) ORDER BY proname) FROM pg_proc WHERE oid IN ('p6one_delivery.guard(uuid,text,text,text,uuid)'::regprocedure,'p6one_delivery.target_guard(uuid,text,uuid,text)'::regprocedure);ROLLBACK;`);
const sourceLine=output.split('\n').find(line=>line.startsWith('["CREATE OR REPLACE FUNCTION'));
if(!sourceLine||JSON.stringify(JSON.parse(sourceLine))!==JSON.stringify(guards))throw Error('RH_GUARD_BODY_CHANGED');
const denied=output.split('\n').filter(line=>line.endsWith(':DENIED'));
if(denied.length!==8||fingerprint()!==before||signatures.some(name=>sql(`SELECT to_regprocedure(${q(name)}) IS NOT NULL`)==='t'))throw Error('RH_SCOPE_PREFLIGHT_NOT_CLEAN');
const prerequisites={projectEntitledSubscriptions:Number(sql(`SELECT count(*) FROM public.platform_subscriptions s WHERE s.is_current AND s.status IN ('trialing','active') AND EXISTS(SELECT 1 FROM public.canonical_plan_entitlements e WHERE e.plan_version_id=s.plan_version_id AND e.entitlement_key='module.projects' AND e.enabled)`)),projectReadAllowGrants:Number(sql("SELECT count(*) FROM public.canonical_access_grants WHERE module_key='projects' AND permission_key='READ' AND effect='allow' AND revoked_at IS NULL"))};
const receipt={target,status:'PENDING_POSITIVE_AUTHORIZED_FIXTURE',durableApplication:false,negativeChecks:denied,sqlAcl:'PASS',executionContext:'STABLE_DEFINER_FIXED_SEARCH_PATH',exactCanonicalGuards:true,guardSourceSha256:hash(JSON.stringify(guards)),businessIdentityPermissionsUnchanged:true,rollbackExecuted:true,rollbackAvailable:'project-resource-scope-rollback.sql',prerequisites,positiveProjection:'PENDING',permissionSpecificEntitledPersona:'PENDING',ui:'PENDING'};
writeFileSync(join(project,'project-resource-scope-preflight-receipt.json'),JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt));
