import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {adminInvitationExplanation} from '../../src/lib/admin/adminInvitationGovernance.ts';

test('invitation explanations distinguish lifecycle, hierarchy and server authority without granting a command',()=>{
 assert.equal(adminInvitationExplanation('tenant_admin',{status:'pending',intended_role:'tenant_owner'},'FR').code,'hierarchy_guarded');
 assert.equal(adminInvitationExplanation('tenant_admin',{status:'sent',intended_role:'tenant_admin'},'EN').code,'hierarchy_guarded');
 assert.equal(adminInvitationExplanation('tenant_owner',{status:'pending',intended_role:'member'},'FR').code,'server_guarded');
 assert.equal(adminInvitationExplanation('tenant_owner',{status:'accepted',intended_role:'member'},'FR').code,'state_guarded');
 assert.equal(adminInvitationExplanation('tenant_owner',{status:'pending',revoked_at:'2026-11-13'},'FR').code,'terminal');
});

test('the explanation is bilingual and states that the canonical server remains authoritative',()=>{
 const fr=adminInvitationExplanation('tenant_admin',{status:'pending',intended_role:'owner'},'FR');
 const en=adminInvitationExplanation('tenant_admin',{status:'pending',intended_role:'admin'},'EN');
 assert.match(fr.description,/serveur doit revérifier/);
 assert.match(en.description,/server must recheck/);
 const source=readFileSync(new URL('../../src/lib/admin/adminInvitationGovernance.ts',import.meta.url),'utf8');
 assert.doesNotMatch(source,/fetch\(|runCommand|createClient|supabase|p6one_authorize/);
});

test('the authorized invitation detail exposes prepared modules and the governed explanation only',()=>{
 const workspace=readFileSync(new URL('../../src/components/admin/AdminWorkspace.tsx',import.meta.url),'utf8');
 const actions=readFileSync(new URL('../../src/components/admin/AdminProductActions.tsx',import.meta.url),'utf8');
 assert.match(workspace,/\["module_keys","Modules préparés","text"\]/);
 assert.match(workspace,/adminInvitationExplanation\(context\.authoritySource,\{\s*status:detail\.status,intended_role:detail\.intended_role,revoked_at:detail\.revoked_at,delivery_state:detail\.delivery_state,\s*\},language\)/);
 assert.match(workspace,/key==='module_keys'\?<P6Domains/);
 assert.doesNotMatch(actions,/adminInvitationExplanation|adminInvitationGovernance/);
});
