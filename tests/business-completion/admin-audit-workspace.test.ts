import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {adminAuditDisplay} from '../../src/lib/admin/adminAuditWorkspaceCopy.ts';
import {adminAuditSelection,adminAuditWorkspaceDefaults,adminServerPageHref} from '../../src/lib/admin/adminUsersWorkspace.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const id='419';

test('an audit event restores on its authorized server page and close preserves the filters',()=>{
 const initial=new URLSearchParams('page=2&table.admin-audit.search=access');
 const open=new URLSearchParams(mergeWorkspaceQuery(initial,adminAuditWorkspaceDefaults,{admin_audit:id}));
 const event={id,result:'deny'};
 assert.equal(adminAuditSelection([event],open.getAll('admin_audit')),event);
 assert.equal(adminAuditSelection([],open.getAll('admin_audit')),null);
 assert.equal(adminAuditSelection([event],[id,id]),null);
 assert.equal(adminAuditSelection([event],['../audit']),null);
 const closed=new URLSearchParams(mergeWorkspaceQuery(open,adminAuditWorkspaceDefaults,{admin_audit:''}));
 assert.equal(closed.get('page'),'2');
 assert.equal(closed.get('table.admin-audit.search'),'access');
 assert.equal(closed.has('admin_audit'),false);
 const next=new URL(adminServerPageHref('/platform/admin/audit',open,3),'http://localhost');
 assert.equal(next.searchParams.get('page'),'3');
 assert.equal(next.searchParams.get('table.admin-audit.search'),'access');
 assert.equal(next.searchParams.has('admin_audit'),false);
});

test('the Audit selector accepts exact bigint text and compatible UUIDs, independently of other registers',()=>{
 const lower={id:'9007199254740992'};
 const higher={id:'9007199254740993'};
 const max={id:'9223372036854775807'};
 const uuid={id:'6b065c1d-c3ba-4954-9c78-29888a21511d'};
 const rows=[lower,higher,max,uuid];
 assert.equal(adminAuditSelection(rows,[higher.id]),higher);
 assert.equal(adminAuditSelection(rows,[max.id]),max);
 assert.equal(adminAuditSelection(rows,[uuid.id.toUpperCase()]),uuid);
 assert.equal(adminAuditSelection([lower],[higher.id]),null);
 for(const value of ['0419','-419','419.0','4.19e2',' 419','419\n','0','9223372036854775808']){
  assert.equal(adminAuditSelection([{id:value}],[value]),null);
 }
});

test('the audit display localizes states, timestamps and known events while retaining source text for the reason',()=>{
 assert.equal(adminAuditDisplay('result','deny','EN'),'Denied');
 assert.equal(adminAuditDisplay('action_key','admin.cancel_invitation','EN'),'Invitation cancelled');
 assert.equal(adminAuditDisplay('action_key','admin.cancel_invitation','FR'),'Annulation d’une invitation');
 assert.equal(adminAuditDisplay('action_key','unknown-event','EN'),'Administrative event');
 assert.equal(adminAuditDisplay('authority_source','__proto__','EN'),'Not provided');
 assert.equal(adminAuditDisplay('actor_name','Identité de l’acteur non disponible','EN'),'Not provided');
 assert.equal(adminAuditDisplay('occurred_at','2026-11-14T12:34:56Z','EN'),'2026/11/14 · 12:34');
 assert.equal(adminAuditDisplay('occurred_at','invalid','FR'),'Non renseigné');
 assert.equal(adminAuditDisplay('reason','Motif source','EN'),'Motif source');
});

test('the mounted Admin journal shows the event and target IDs from its read-only projection',()=>{
 const workspace=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 const read=readFileSync('src/lib/server/admin/readModelCore.ts','utf8');
 const schema=readFileSync('supabase/migrations/20260930000200_p6one_v18_lot1_canonical_core.sql','utf8');
 for(const route of ['src/app/[orgId]/(protected)/admin/[section]/page.tsx','src/app/platform/admin/[section]/page.tsx'])assert.match(readFileSync(route,'utf8'),/<AdminRoute[^>]+section=\{section\}/);
 assert.match(read,/audit:\{table:"canonical_audit_events",select:"id,actor_user_id,organization_id,action_key,target_type,target_id,result,occurred_at/);
 assert.match(schema,/CREATE TABLE public\.canonical_audit_events \(\s+id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY/);
 assert.match(workspace,/isAudit&&!model\.unavailable\?adminAuditSelection\(model\.rows,auditValues\):null/);
 assert.match(workspace,/updateAuditWorkspace\(\{admin_audit:row\?\.id\?\?""\}\)/);
 assert.match(workspace,/\['id',auditCopy\.eventId\],\['target_id',auditCopy\.targetId\]/);
});

test('organization creation, role assignment and manual licence lifecycle use specific bilingual audit labels',()=>{
 const actions=[
  ['admin.create_organization','Création d’une entreprise de recette','Test organization created'],
  ['admin.rename_organization','Modification de la désignation','Organization name changed'],
  ['admin.project_role_assignment.create','Attribution d’un rôle additionnel','Additional role assigned'],
  ['admin.project_role_assignment.extend','Prolongation d’un rôle additionnel','Additional role extended'],
  ['admin.project_role_assignment.suspend','Suspension d’un rôle additionnel','Additional role suspended'],
  ['admin.project_role_assignment.reactivate','Réactivation d’un rôle additionnel','Additional role reactivated'],
  ['admin.project_role_assignment.revoke','Révocation d’un rôle additionnel','Additional role revoked'],
  ['admin.extend_manual_subscription','Prolongation d’une licence manuelle','Manual licence extended'],
  ['admin.suspend_manual_subscription','Suspension d’une licence manuelle','Manual licence suspended'],
  ['admin.reactivate_manual_subscription','Réactivation d’une licence manuelle','Manual licence reactivated'],
  ['admin.revoke_manual_subscription','Révocation d’une licence manuelle','Manual licence revoked'],
 ];
 for(const [action,fr,en] of actions){
  assert.equal(adminAuditDisplay('action_key',action,'FR'),fr);
  assert.equal(adminAuditDisplay('action_key',action,'EN'),en);
 }
 assert.equal(adminAuditDisplay('target_type','role_assignment','FR'),'Attribution de rôle');
 assert.equal(adminAuditDisplay('target_type','role_assignment','EN'),'Role assignment');
});
