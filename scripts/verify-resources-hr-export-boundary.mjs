import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';import {join} from 'node:path';
import {createClient} from '@supabase/supabase-js';
import {createOrganizationAccessGuard} from '../src/lib/server/authorization/requireOrganizationAccessCore.ts';
import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
import {project,target,state,sql} from './resources-hr-runtime.mjs';
const checks=[],events=[];let stage='setup';
const pass=name=>{checks.push({name,status:'PASS'});console.log(name+'=PASS');};
const ok=result=>{if(result.error)throw Error('RH_EXPORT_BACKEND_FAILED');return result.data;};
try{
 const f=fixtures();stage='normal-login';const writer=await login('writer'),reader=await login('reader'),adminDenied=await login('adminDenied'),other=await login('outsider');
 stage='invariant-snapshot';
 const before=sql("SELECT md5((SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.organization_id,m.user_id),'[]'::jsonb)::text FROM public.organization_members m)||(SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY g.id),'[]'::jsonb)::text FROM public.canonical_access_grants g))");
 // This synthetic QA permission fixture uses the EXISTING platform grant
 // model. It cannot change canonical READ/WRITE, a role, a real person or prod.
 stage='fixture-grant';sql(`INSERT INTO public.platform_access_grants(id,organization_id,user_id,module_key,submodule_keys,action_keys,access_level,can_export,can_share,status,effect,justification)
 SELECT ${quote(randomUUID())},${quote(f.tenantA)},${quote(f.accounts.writer.id)},'hr',ARRAY[]::text[],ARRAY['export'],'view',true,false,'active','allow','QA_SYNTHETIC_RH_EXPORT_UI_ONLY'
 WHERE NOT EXISTS(SELECT 1 FROM public.platform_access_grants WHERE organization_id=${quote(f.tenantA)} AND user_id=${quote(f.accounts.writer.id)} AND justification='QA_SYNTHETIC_RH_EXPORT_UI_ONLY');`);
 const guardFor=actor=>createOrganizationAccessGuard({
  getVerifiedUser:async()=>{const result=await actor.client.auth.getUser();return result.error?null:{id:result.data.user.id};},
  resolveOrganizationId:async reference=>ok(await actor.client.from('organizations').select('id').eq('id',reference).maybeSingle())?.id??null,
  getMembership:async(organizationId,userId)=>{const row=ok(await actor.client.from('organization_members').select('*').eq('organization_id',organizationId).eq('user_id',userId).maybeSingle());return row?{role:row.role,status:row.status}:null;},
  getPlatformSuperadmin:async()=>ok(await actor.client.rpc('is_platform_superadmin'))?{status:'active'}:null,
  getGrants:async(organizationId,userId)=>ok(await actor.client.from('platform_access_grants').select('*').eq('organization_id',organizationId).eq('user_id',userId)).map(row=>({effect:row.effect,moduleKey:row.module_key,submoduleKeys:row.submodule_keys,actionKeys:row.action_keys,accessLevel:row.access_level,permissionMatrix:row.permission_matrix,canExport:row.can_export,canShare:row.can_share,status:row.status,startsAt:row.starts_at,endsAt:row.ends_at,suspendedAt:row.suspended_at,archivedAt:row.archived_at})),
  resourceBelongsToOrganization:async()=>false,
  audit:async event=>{events.push({userId:event.userId,decision:event.decision,reason:event.reason});}
 });
 const request={orgId:f.tenantA,module:'hr',submodule:'ressources',action:'export',allowPlatformSuperadmin:false,authorizeMembershipRoles:false,requireMembership:true};
 stage='positive';const decision=await guardFor(writer)(request);assert.equal(decision.decisionSource,'grant');pass('RH_EXPORT_CANONICAL_EXPLICIT_GRANT_ALLOWED');
 const read=ok(await reader.client.rpc('p6one_authorize',{p_organization_id:f.tenantA,p_module_key:'resources',p_permission_key:'READ'}));assert.equal(read,true);
 await assert.rejects(guardFor(reader)(request),error=>error.code==='GRANT_DENIED');pass('RH_READ_WITHOUT_EXPORT_DENIED');
 await assert.rejects(guardFor(adminDenied)(request),error=>error.code==='GRANT_DENIED');pass('RH_ADMIN_ROLE_NO_IMPLICIT_EXPORT');
 const foreign=await other.client.from('platform_access_grants').select('id').eq('organization_id',f.tenantA);assert.ok(!foreign.error&&foreign.data.length===0);pass('RH_EXPORT_GRANT_CROSS_TENANT_NOT_READABLE');
 await assert.rejects(guardFor(other)(request));pass('RH_EXPORT_CROSS_TENANT_DENIED');
 await assert.rejects(guardFor(writer)({...request,module:'commerce'}),error=>error.code==='GRANT_DENIED');pass('RH_EXPORT_GRANT_SCOPE_NOT_TRANSVERSE');
 stage='mutation';assert.ok((await reader.client.from('platform_access_grants').insert({organization_id:f.tenantA,user_id:reader.user.id,module_key:'hr',can_export:true})).error);pass('RH_EXPORT_CLIENT_CANNOT_GRANT_ITSELF');
 const anon=createClient(state().origin,state().anon,{auth:{persistSession:false,autoRefreshToken:false}});assert.ok((await anon.from('platform_access_grants').select('id')).error);pass('RH_EXPORT_ANON_NO_DATA');
 const after=sql("SELECT md5((SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.organization_id,m.user_id),'[]'::jsonb)::text FROM public.organization_members m)||(SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY g.id),'[]'::jsonb)::text FROM public.canonical_access_grants g))");assert.equal(after,before);pass('RH_EXPORT_EXISTING_MEMBERSHIPS_AND_CANONICAL_READ_WRITE_UNCHANGED');
 assert.ok(events.some(row=>row.decision==='allow')&&events.some(row=>row.decision==='deny'));pass('RH_EXPORT_SERVER_GUARD_DECISIONS_AUDITABLE');
 writeFileSync(join(project,'export-boundary-proof.json'),JSON.stringify({target,status:'PASS',checks,fixtureGrant:'QA_SYNTHETIC_RH_EXPORT_UI_ONLY',scope:'Only the existing synthetic writer; no real user/role/permission changed'},null,2));
}catch(error){writeFileSync(join(project,'export-boundary-proof.json'),JSON.stringify({target,status:'FAIL',stage,checks},null,2));console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_EXPORT_BOUNDARY_NOT_CONFIRMED'}));process.exitCode=1;}
