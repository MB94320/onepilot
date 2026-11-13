import {randomUUID,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {sql,project,target} from './resources-hr-runtime.mjs';
import {fixtures,quote} from './resources-hr-fixtures.mjs';
export const fixtureStateFile=join(project,'project-read-temporary-fixture-private.json');
const q=quote;
export function authorizationSnapshot(){return JSON.parse(sql(`SELECT jsonb_build_object(
 'versions',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY id),'[]') FROM public.platform_plan_versions t),
 'subscriptions',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY id),'[]') FROM public.platform_subscriptions t),
 'entitlements',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY plan_version_id,entitlement_key),'[]') FROM public.canonical_plan_entitlements t),
 'grants',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY id),'[]') FROM public.canonical_access_grants t),
 'memberships',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY organization_id,user_id),'[]') FROM public.organization_members t))`));}
export const fingerprint=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function businessFingerprint(){return sql(`SELECT md5(jsonb_build_object(
 'resources',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.hr_employees t),
 'contracts',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.hr_employee_contracts t),
 'projects',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.project_projects t),
 'tasks',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.project_tasks t),
 'needs',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.project_staffing_needs t),
 'requirements',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.project_staffing_need_skills t),
 'assignments',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.project_staffing_assignments t))::text)`);}
export function prepareTemporaryProjectReadFixture(){
 if(sql('SELECT current_database()')!==target)throw Error('RH_ONLY_TARGET_REQUIRED');
 const prior=existsSync(fixtureStateFile)?JSON.parse(readFileSync(fixtureStateFile,'utf8')):null;
 if(prior?.phase==='ACTIVE')throw Error('RH_ACTIVE_FIXTURE_RESTORE_FIRST');
 const f=fixtures(),before=authorizationSnapshot(),beforeHash=fingerprint(before);
 if(before.grants.some(g=>g.module_key==='projects'))throw Error('RH_PREEXISTING_PROJECT_GRANT_REVIEW_REQUIRED');
 const subscriptions=before.subscriptions.filter(s=>s.organization_id===f.tenantA&&s.is_current&&['trialing','active'].includes(s.status));
 if(subscriptions.length!==1)throw Error('RH_SINGLE_CURRENT_SUBSCRIPTION_REQUIRED');
 const subscription=subscriptions[0],version=before.versions.find(v=>v.id===subscription.plan_version_id);
 if(!version)throw Error('RH_EXISTING_PLAN_VERSION_REQUIRED');
 const ids=JSON.parse(sql(`SELECT jsonb_agg(id ORDER BY (SELECT count(*) FROM public.project_tasks t WHERE t.project_id=p.id) DESC,id) FROM public.project_projects p WHERE organization_id=${q(f.tenantA)}::uuid`));
 if(ids.length<2)throw Error('RH_TWO_EXISTING_PROJECTS_REQUIRED');
 const versionId=randomUUID(),grantIds=[],reason='QA_TEMP_PROJECT_READ_'+randomUUID(),expires=new Date(Date.now()+30*60*1000).toISOString();
 const permissionKeys=new Set(JSON.parse(sql("SELECT jsonb_agg(permission_key) FROM public.canonical_permission_registry")));
 const members=[...new Set(before.memberships.filter(m=>m.organization_id===f.tenantA&&m.status==='active').map(m=>m.user_id))];
 if(!members.includes(f.accounts.writer.id))throw Error('RH_EXISTING_WRITER_MEMBERSHIP_REQUIRED');
 const cloned={...version,id:versionId,version:Math.max(...before.versions.filter(v=>v.plan_id===version.plan_id).map(v=>v.version))+1};
 let setup=`INSERT INTO public.platform_plan_versions SELECT * FROM jsonb_populate_record(NULL::public.platform_plan_versions,${q(JSON.stringify(cloned))}::jsonb);`;
 setup+=`INSERT INTO public.canonical_plan_entitlements(plan_version_id,entitlement_key,enabled) SELECT ${q(versionId)}::uuid,entitlement_key,enabled FROM public.canonical_plan_entitlements WHERE plan_version_id=${q(version.id)}::uuid;`;
 setup+=`INSERT INTO public.canonical_plan_entitlements(plan_version_id,entitlement_key,enabled) VALUES(${q(versionId)}::uuid,'module.projects',true);`;
 setup+=`UPDATE public.platform_subscriptions SET plan_version_id=${q(versionId)}::uuid WHERE id=${q(subscription.id)}::uuid AND plan_version_id=${q(version.id)}::uuid;`;
 const grant=(user,permission,effect,scope,scopeId)=>{
  const id=randomUUID();grantIds.push(id);
  return `INSERT INTO public.canonical_access_grants(id,organization_id,user_id,module_key,permission_key,effect,scope_key,scope_id,ends_at,reason,created_by) VALUES(${q(id)}::uuid,${q(f.tenantA)}::uuid,${q(user)}::uuid,'projects',${q(permission)},${q(effect)},${q(scope)},${scopeId?q(scopeId)+'::uuid':'NULL'},${q(expires)}::timestamptz,${q(reason)},${q(f.accounts.writer.id)}::uuid);`;
 };
 const readGrantId=randomUUID();grantIds.push(readGrantId);
 setup+=`INSERT INTO public.canonical_access_grants(id,organization_id,user_id,module_key,permission_key,effect,scope_key,scope_id,ends_at,reason,created_by) VALUES(${q(readGrantId)}::uuid,${q(f.tenantA)}::uuid,${q(f.accounts.writer.id)}::uuid,'projects','READ','allow','project',${q(ids[0])}::uuid,${q(expires)}::timestamptz,${q(reason)},${q(f.accounts.writer.id)}::uuid);`;
 // The temporary entitlement must not expose WRITE/APPROVE/EXPORT through an
 // existing admin role, nor enable other existing tenant members. These are
 // restrictive fixture denies, not additional allow grants or role changes.
 for(const member of members)for(const permission of member===f.accounts.writer.id?['WRITE','APPROVE','EXPORT']:['READ','WRITE','APPROVE','EXPORT'])for(const scope of ['tenant','project'])if(permissionKeys.has(permission))setup+=grant(member,permission,'deny',scope,null);
 const restore=`BEGIN;DO $$BEGIN IF NOT EXISTS(SELECT 1 FROM public.platform_subscriptions WHERE id=${q(subscription.id)}::uuid AND plan_version_id IN (${q(version.id)}::uuid,${q(versionId)}::uuid)) THEN RAISE EXCEPTION 'RH_FIXTURE_RESTORE_STATE_CONFLICT';END IF;END$$;UPDATE public.platform_subscriptions SET plan_version_id=${q(version.id)}::uuid WHERE id=${q(subscription.id)}::uuid;DELETE FROM public.canonical_access_grants WHERE id IN (${grantIds.map(id=>q(id)+'::uuid').join(',')});DELETE FROM public.canonical_plan_entitlements WHERE plan_version_id=${q(versionId)}::uuid;DELETE FROM public.platform_plan_versions WHERE id=${q(versionId)}::uuid;COMMIT;`;
 const value={target,phase:'PREPARED',before,beforeHash,businessHash:businessFingerprint(),setup,restore,tenantId:f.tenantA,otherTenantId:f.tenantB,writerId:f.accounts.writer.id,projectId:ids[0],otherProjectId:ids[1],readGrantId,versionId,expires,reason,grantIds};
 writeFileSync(fixtureStateFile,JSON.stringify(value,null,2));writeFileSync(join(project,'project-read-fixture-restore.sql'),restore);return value;
}
export function markFixtureActive(value){writeFileSync(fixtureStateFile,JSON.stringify({...value,phase:'ACTIVE'},null,2));}
export function restoreTemporaryProjectReadFixture(value){
 sql(value.restore);
 if(fingerprint(authorizationSnapshot())!==value.beforeHash||businessFingerprint()!==value.businessHash)throw Error('RH_FIXTURE_RESTORATION_SECURITY_BLOCKER');
 writeFileSync(fixtureStateFile,JSON.stringify({...value,phase:'RESTORED',restoredAt:new Date().toISOString()},null,2));
 return {status:'RESTORED_EXACT',authorizationHash:value.beforeHash,businessUnchanged:true};
}
