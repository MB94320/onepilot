import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveProjectEditAccess} from '../../src/lib/server/authorization/projectEditAccessCore.ts';
import type {AuthorizationDecision,OrganizationAccessRequest} from '../../src/lib/server/authorization/requireOrganizationAccessCore';
const request={orgId:'tenant-a',module:'projects',submodule:'portefeuille projets',action:'edit',allowedRoles:['owner'],resource:{type:'project',id:'project-a'}} satisfies OrganizationAccessRequest;
const identity={userId:'owner-a',organizationId:'tenant-a',organizationReference:'tenant-a',role:'owner',platformSuperadmin:false,module:'projects',submodule:'portefeuille projets',action:'view',decisionSource:'membership_role'} as AuthorizationDecision;
test('Owner edit is an adapter of an existing canonical scoped WRITE, not a grant mutation',async()=>{
 const calls:OrganizationAccessRequest[]=[];
 const result=await resolveProjectEditAccess(request,{legacy:async req=>{calls.push(req);if(!req.authorizeMembershipRoles)throw Error('GRANT_DENIED');return {...identity,action:req.action};},canonicalWrite:async(access,req)=>access.organizationId==='tenant-a'&&req.resource?.id==='project-a',isMissingLegacyGrant:e=>e instanceof Error&&e.message==='GRANT_DENIED'});
 assert.equal(result.action,'edit');assert.equal(calls.length,3);assert.ok(calls.every(c=>c.requireMembership&&c.resource?.id==='project-a'));
});
test('explicit, suspended, expired, wrong tenant and backend denials never trigger fallback',async()=>{
 for(const code of ['EXPLICIT_DENY','GRANT_SUSPENDED','GRANT_EXPIRED','RESOURCE_TENANT_MISMATCH','ROLE_DENIED','AUTHORIZATION_BACKEND_ERROR']){
  let canonicalCalls=0;
  await assert.rejects(resolveProjectEditAccess(request,{legacy:async()=>{throw Error(code);},canonicalWrite:async()=>{canonicalCalls++;return true;},isMissingLegacyGrant:e=>e instanceof Error&&e.message==='GRANT_DENIED'}),new RegExp(code));
  assert.equal(canonicalCalls,0);
 }
});
test('missing canonical WRITE and simulated roles cannot borrow authority',async()=>{
 for(const scenario of ['no-write','simulation']){
  let calls=0;
  await assert.rejects(resolveProjectEditAccess(request,{legacy:async()=>{calls++;if(calls===1)throw Error('GRANT_DENIED');return {...identity,...(scenario==='simulation'?{simulatedRole:'owner' as const,simulationSessionId:'test'}:{})};},canonicalWrite:async()=>scenario!=='no-write',isMissingLegacyGrant:e=>e instanceof Error&&e.message==='GRANT_DENIED'}),/GRANT_DENIED/);
  assert.equal(calls,2);
 }
});
test('legacy allow still requires canonical WRITE',async()=>{
 await assert.rejects(resolveProjectEditAccess(request,{legacy:async()=>identity,canonicalWrite:async()=>false,isMissingLegacyGrant:()=>false}),/CANONICAL_PROJECT_WRITE_DENIED/);
});
