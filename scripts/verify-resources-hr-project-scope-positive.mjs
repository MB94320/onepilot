import {readFileSync,writeFileSync} from 'node:fs';import {createHash} from 'node:crypto';import {join} from 'node:path';
import {sql,project} from './resources-hr-runtime.mjs';
import {login,quote} from './resources-hr-fixtures.mjs';
import {prepareTemporaryProjectReadFixture,authorizationSnapshot,fingerprint,businessFingerprint,markFixtureActive,restoreTemporaryProjectReadFixture} from './resources-hr-project-read-fixture.mjs';
const q=quote,value=prepareTemporaryProjectReadFixture();
const sessions={};for(const label of ['writer','reader','outsider']){const a=await login(label),v=await a.client.auth.getUser(a.session.access_token);if(v.error||v.data.user.id!==a.user.id)throw Error('RH_NORMAL_AUTH_REQUIRED');sessions[label]={...a,claims:JSON.parse(Buffer.from(a.session.access_token.split('.')[1],'base64url').toString('utf8'))};}
const prepared=readFileSync(join(project,'project-resource-scope-prepared.sql'),'utf8');
const installed=sql("SELECT to_regprocedure('public.p6_project_resource_scope(uuid,uuid)') IS NOT NULL")==='t';
if(installed){
 const expected=readFileSync('supabase/migrations/20261027123000_p6one_project_resource_read_scope.sql','utf8').match(/AS \$\$([\s\S]*?)\$\$/i)?.[1];
 const actual=sql("SELECT prosrc FROM pg_proc WHERE oid='public.p6_project_resource_scope(uuid,uuid)'::regprocedure");
 if(!expected||expected.replaceAll('\r','').trim()!==actual.replaceAll('\r','').trim())throw Error('RH_INSTALLED_SCOPE_DELTA_REVIEW_REQUIRED');
 const guards=JSON.parse(sql("SELECT json_agg(pg_get_functiondef(oid) ORDER BY proname) FROM pg_proc WHERE oid IN ('p6one_delivery.guard(uuid,text,text,text,uuid)'::regprocedure,'p6one_delivery.target_guard(uuid,text,uuid,text)'::regprocedure)"));
 const prior=JSON.parse(readFileSync(join(project,'project-resource-scope-preflight-receipt.json'),'utf8'));
 if(createHash('sha256').update(JSON.stringify(guards)).digest('hex')!==prior.guardSourceSha256)throw Error('RH_INSTALLED_GUARDS_DELTA_REVIEW_REQUIRED');
}
const body=installed?'':prepared.replace(/^BEGIN;/,'').replace(/COMMIT;\s*$/,'');
const installClaims=claims=>`SET LOCAL ROLE authenticated;DO $claims$ BEGIN PERFORM set_config('request.jwt.claims',${q(JSON.stringify(claims))},true);END $claims$;`;
const probe=(label,{account='writer',projectId=value.projectId,tenant=value.tenantId,before='',allow=false}={})=>`SAVEPOINT probe;${before}${installClaims(sessions[account].claims)}DO $probe$ DECLARE result jsonb;BEGIN ${allow?`result:=public.p6_project_resource_scope(${q(tenant)}::uuid,${q(projectId)}::uuid);IF result#>>'{currentSnapshot,project,id}' IS DISTINCT FROM ${q(projectId)} OR EXISTS(SELECT 1 FROM jsonb_object_keys(result) k WHERE k NOT IN('currentSnapshot','people')) OR EXISTS(SELECT 1 FROM jsonb_array_elements(result->'people') p CROSS JOIN LATERAL jsonb_object_keys(p) k WHERE k NOT IN('id','name')) OR EXISTS(SELECT 1 FROM jsonb_array_elements(result#>'{currentSnapshot,tasks}') t CROSS JOIN LATERAL jsonb_object_keys(t) k WHERE k NOT IN('id','name','startDate','dueDate','plannedHours')) THEN RAISE EXCEPTION 'RH_SCOPE_PRIVATE_DATA_LEAK';END IF;`: `BEGIN PERFORM public.p6_project_resource_scope(${q(tenant)}::uuid,${q(projectId)}::uuid);RAISE EXCEPTION 'RH_UNEXPECTED_PROJECT_ALLOW';EXCEPTION WHEN insufficient_privilege THEN NULL;END;`} END $probe$;ROLLBACK TO SAVEPOINT probe;SELECT '${label}:PASS';`;
const probes=[probe('positive_allowlist',{allow:true}),probe('no_read',{before:`DELETE FROM public.canonical_access_grants WHERE id=${q(value.readGrantId)}::uuid;`}),probe('other_project',{projectId:value.otherProjectId}),probe('other_tenant',{tenant:value.otherTenantId}),probe('reader_denied',{account:'reader'}),probe('outsider_denied',{account:'outsider'}),probe('no_entitlement',{before:`UPDATE public.canonical_plan_entitlements SET enabled=false WHERE plan_version_id=${q(value.versionId)}::uuid AND entitlement_key='module.projects';`})];
const noWrite=`SAVEPOINT caps;${installClaims(sessions.writer.claims)}DO $$DECLARE permission text;BEGIN FOREACH permission IN ARRAY ARRAY['WRITE','APPROVE','EXPORT'] LOOP IF public.p6one_authorize(${q(value.tenantId)}::uuid,'projects',permission,'project',${q(value.projectId)}::uuid) OR public.p6one_authorize(${q(value.tenantId)}::uuid,'projects',permission) THEN RAISE EXCEPTION 'RH_TEMPORARY_FIXTURE_OVERGRANT';END IF;END LOOP;END$$;ROLLBACK TO SAVEPOINT caps;SELECT 'no_write_approve_export:PASS';`;
const rehearsal=sql('BEGIN;'+body+value.setup+probes.join('')+noWrite+'ROLLBACK;');
if(rehearsal.split('\n').filter(line=>line.endsWith(':PASS')).length!==8||fingerprint(authorizationSnapshot())!==value.beforeHash||businessFingerprint()!==value.businessHash)throw Error('RH_POSITIVE_PREFLIGHT_NOT_CLEAN');
writeFileSync(join(project,'project-resource-positive-preflight-receipt.json'),JSON.stringify({status:'PASS',checks:8,transactionRolledBack:true,businessUnchanged:true,authorizationRestored:true},null,2));
// Durable scope installation is allowed only after this successful rehearsal.
if(!installed){sql(prepared);sql("NOTIFY pgrst,'reload schema';");}
let active=false,restoring=false,finish;
function restore(reason){if(restoring)return;restoring=true;try{const result=restoreTemporaryProjectReadFixture(value);active=false;writeFileSync(join(project,'project-read-fixture-restoration-receipt.json'),JSON.stringify({...result,reason},null,2));console.log(JSON.stringify({...result,reason}));finish?.();}catch{console.error('RH_FIXTURE_RESTORATION_SECURITY_BLOCKER');process.exitCode=1;finish?.();}}
process.on('exit',()=>{if(active&&!restoring)restore('process_exit');});
process.on('SIGINT',()=>restore('SIGINT'));process.on('SIGTERM',()=>restore('SIGTERM'));
try{
 sql('BEGIN;'+value.setup+'COMMIT;');active=true;markFixtureActive(value);
 const args={p_tenant:value.tenantId,p_project:value.projectId};
 let result;for(let i=0;i<15;i++){result=await sessions.writer.client.rpc('p6_project_resource_scope',args);if(result.error?.code!=='PGRST202')break;await new Promise(resolve=>setTimeout(resolve,250));}
 if(result.error||result.data?.currentSnapshot?.project?.id!==value.projectId)throw Error('RH_POSITIVE_NORMAL_RPC_NOT_PROVEN');
 const checks=['normal_auth_positive'];
 for(const [label,client,testArgs] of [['reader',sessions.reader.client,args],['outsider',sessions.outsider.client,args],['other_project',sessions.writer.client,{...args,p_project:value.otherProjectId}],['other_tenant',sessions.writer.client,{...args,p_tenant:value.otherTenantId}]]){const r=await client.rpc('p6_project_resource_scope',testArgs);if(!r.error||r.error.code!=='42501')throw Error('RH_NORMAL_RPC_DENIAL_NOT_PROVEN');checks.push(label+'_denied');}
 // Probe removal over normal HTTP, then restore the exact temporary fixture.
 sql(`DELETE FROM public.canonical_access_grants WHERE id=${q(value.readGrantId)}::uuid;`);
 const noRead=await sessions.writer.client.rpc('p6_project_resource_scope',args);if(!noRead.error||noRead.error.code!=='42501')throw Error('RH_HTTP_NO_READ_NOT_PROVEN');checks.push('no_read_denied');
 const readInsert=value.setup.split(';').find(statement=>statement.includes(q(value.readGrantId)));sql(readInsert+';');
 sql(`UPDATE public.canonical_plan_entitlements SET enabled=false WHERE plan_version_id=${q(value.versionId)}::uuid AND entitlement_key='module.projects';`);
 const noEntitlement=await sessions.writer.client.rpc('p6_project_resource_scope',args);if(!noEntitlement.error||noEntitlement.error.code!=='42501')throw Error('RH_HTTP_NO_ENTITLEMENT_NOT_PROVEN');checks.push('no_entitlement_denied');
 sql(`UPDATE public.canonical_plan_entitlements SET enabled=true WHERE plan_version_id=${q(value.versionId)}::uuid AND entitlement_key='module.projects';`);
 const positive=await sessions.writer.client.rpc('p6_project_resource_scope',args);if(positive.error)throw Error('RH_SCOPE_POSITIVE_NOT_RESTORED');
 writeFileSync(join(project,'project-resource-normal-http-receipt.json'),JSON.stringify({status:'PASS',checks,projectId:value.projectId,scopeFields:Object.keys(positive.data),businessUnchanged:businessFingerprint()===value.businessHash},null,2));
 console.log(JSON.stringify({status:'RH_PROJECT_READ_FIXTURE_ACTIVE',target:value.target,projectId:value.projectId,otherProjectId:value.otherProjectId,checks,watchdogMinutes:20,restorationRequired:true}));
 const timer=setTimeout(()=>restore('watchdog_20_minutes'),20*60*1000);
 process.stdin.setEncoding('utf8');process.stdin.on('data',data=>{if(data.trim()==='RESTORE')restore('browser_recipe_completed');});
 await new Promise(resolve=>{finish=resolve;});clearTimeout(timer);process.stdin.pause();
}catch(error){if(active)restore('test_failure');throw error;}
