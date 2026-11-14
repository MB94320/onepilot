import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {adminUserGrantWindowState} from '../../src/lib/admin/adminUserAccessScope.ts';
import {adminUsersCopy} from '../../src/lib/admin/adminUsersCopy.ts';

const now=Date.parse('2026-11-14T12:00:00.000Z');
const grant=(values:Partial<{starts_at:string|null;ends_at:string|null;revoked_at:string|null}>={})=>({
 starts_at:'2026-11-01T00:00:00.000Z',ends_at:null,revoked_at:null,...values,
});

test('Project grant windows mirror canonical start, end and revocation boundaries without granting authority',()=>{
 assert.equal(adminUserGrantWindowState(grant(),now),'current');
 assert.equal(adminUserGrantWindowState(grant({starts_at:'2026-11-14T12:00:00.000Z'}),now),'current');
 assert.equal(adminUserGrantWindowState(grant({starts_at:'2026-11-14T12:00:00.001Z'}),now),'scheduled');
 assert.equal(adminUserGrantWindowState(grant({ends_at:'2026-11-14T12:00:00.000Z'}),now),'expired');
 assert.equal(adminUserGrantWindowState(grant({revoked_at:'2026-11-10T09:00:00.000Z'}),now),'revoked');
 for(const invalid of [grant({starts_at:null}),grant({starts_at:'not-a-date'}),grant({ends_at:'not-a-date'}),grant({ends_at:'2026-10-31T00:00:00.000Z'})]){
  assert.equal(adminUserGrantWindowState(invalid,now),'invalid');
 }
});

test('Admin read projection includes the canonical validity fields and keeps tenant pre-filtering',()=>{
 const source=readFileSync('src/lib/server/admin/readModelCore.ts','utf8');
 assert.match(source,/canonical_access_grants"\)\.select\("id,organization_id,user_id,scope_id,effect,starts_at,ends_at,revoked_at"\)/);
 assert.match(source,/grantsQuery=grantsQuery\.eq\("organization_id",context\.activeTenantId!\)/);
 assert.match(source,/\.eq\("module_key","projects"\)\.eq\("permission_key","READ"\)\.eq\("scope_key","project"\)/);
});

test('User details expose current, scheduled, expired and revoked scope states without replacing action-time authorization',()=>{
 const detail=readFileSync('src/components/admin/AdminUserDetails.tsx','utf8');
 assert.match(detail,/adminUserGrantWindowState\(grant\)/);
 assert.match(detail,/grant\.user_id===row\.id\)/);
 assert.doesNotMatch(detail,/grant\.user_id===row\.id&&!grant\.revoked_at/);
 assert.match(detail,/copy\.grantStates\[windowState\]/);
 assert.match(adminUsersCopy.FR.rulesCoverage,/droit effectif reste réévalué par le serveur/);
 assert.match(adminUsersCopy.EN.rulesCoverage,/server still re-evaluates effective permission/);
 assert.equal(adminUsersCopy.FR.grantStates.scheduled,'Planifiée');
 assert.equal(adminUsersCopy.EN.grantStates.revoked,'Revoked');
});
