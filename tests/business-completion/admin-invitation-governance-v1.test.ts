import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {adminInvitationCanOfferCancellation,adminInvitationExplanation,adminInvitationTimeline} from '../../src/lib/admin/adminInvitationGovernance.ts';
import {adminInvitationCopy,invitationCommandError,invitationDelivery,invitationValueLabel} from '../../src/lib/admin/adminInvitationWorkspaceCopy.ts';
import {adminInvitationSelection,adminInvitationsWorkspaceDefaults,adminServerPageHref} from '../../src/lib/admin/adminUsersWorkspace.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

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
 assert.match(workspace,/\['module_keys',invitationCopy\.modules,'text'\]/);
 assert.match(workspace,/adminInvitationExplanation\(context\.authoritySource,\{\s*status:detail\.status,intended_role:detail\.intended_role,revoked_at:detail\.revoked_at,delivery_state:detail\.delivery_state,\s*\},language\)/);
 assert.match(workspace,/key==='module_keys'\?<P6Domains/);
 assert.match(actions,/context\.permissions\.includes\('ADMIN'\)&&adminInvitationCanOfferCancellation\(context\.authoritySource,row\)/);
 assert.doesNotMatch(actions,/adminInvitationExplanation\(/);
});

test('cancellation display follows lifecycle and protects both canonical and alternate privileged role names',()=>{
 for(const role of ['owner','tenant_owner','admin','tenant_admin']){
  assert.equal(adminInvitationCanOfferCancellation('tenant_admin',{status:'pending',intended_role:role}),false);
 }
 assert.equal(adminInvitationCanOfferCancellation('tenant_admin',{status:'pending',intended_role:'member'}),true);
 assert.equal(adminInvitationCanOfferCancellation('tenant_owner',{status:'sent',intended_role:'admin'}),true);
 for(const row of [{status:'accepted'},{status:'PENDING'},{status:'sent',revoked_at:'2026-11-14'},{status:'pending',delivery_state:'CANCELLED'}]){
  assert.equal(adminInvitationCanOfferCancellation('tenant_owner',row),false);
 }
});

test('the invitation timeline reads only verified timestamps and distinguishes malformed and out-of-order records',()=>{
 const created='2026-11-14T09:00:00.000Z';
 const sent='2026-11-14 11:00:00.280001+01';
 const closed='2026-11-14T12:00:00Z';
 assert.deepEqual(adminInvitationTimeline({created_at:created,sent_at:sent,revoked_at:closed}),{
  items:[
   {id:'created',timestamp:Date.parse(created)},
   {id:'sent',timestamp:Date.parse('2026-11-14T10:00:00.280Z')},
   {id:'revoked',timestamp:Date.parse(closed)},
  ],incomplete:false,conflicting:false,
 });
 assert.deepEqual(adminInvitationTimeline({created_at:created,status:'accepted'}).items.slice(1),
  [{id:'sent',timestamp:null},{id:'revoked',timestamp:null}]);
 assert.equal(adminInvitationTimeline({created_at:'2026-02-30T09:00:00Z'}).incomplete,true);
 assert.equal(adminInvitationTimeline({created_at:'2026-11-14T09:00:00'}).incomplete,true);
 assert.equal(adminInvitationTimeline({created_at:created,sent_at:closed,revoked_at:sent}).conflicting,true);
 assert.equal(adminInvitationTimeline({created_at:created,sent_at:null,revoked_at:closed}).incomplete,false);
 const workspace=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 const timeline=readFileSync('src/components/admin/AdminInvitationTimeline.tsx','utf8');
 assert.match(workspace,/isInvitation&&<AdminInvitationTimeline row=\{detail\} language=\{language\}/);
 assert.match(timeline,/formatP6DateTime\(item\.timestamp,\{locale,fallback:copy\.unavailable\}\)/);
 assert.doesNotMatch(timeline,/fetch\(|mutate\(|runCommand/);
 assert.equal(adminInvitationCopy.FR.timeline.dates.sent,'Envoi enregistré');
 assert.equal(adminInvitationCopy.EN.timeline.dates.sent,'Sending recorded');
 assert.match(adminInvitationCopy.EN.timeline.coverage,/does not confirm receipt/);
});

test('invitation selection survives reload and follows the refreshed authorized row',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const previous=new URLSearchParams('page=2&table.admin-invitations.search=alex');
 const open=new URLSearchParams(mergeWorkspaceQuery(previous,adminInvitationsWorkspaceDefaults,{admin_invitation:id}));
 assert.equal(open.get('page'),'2');
 assert.equal(open.get('table.admin-invitations.search'),'alex');
 const pending={id,status:'pending',delivery_state:'READY_TO_SEND'};
 const revoked={id,status:'revoked',delivery_state:'CANCELLED'};
 const reload=new URLSearchParams(open.toString());
 assert.equal(adminInvitationSelection([pending],reload.getAll('admin_invitation')),pending);
 assert.equal(adminInvitationSelection([revoked],reload.getAll('admin_invitation')),revoked);
 assert.equal(adminInvitationSelection([],reload.getAll('admin_invitation')),null);
 assert.equal(adminInvitationSelection([pending],[id,id]),null);
 assert.equal(adminInvitationSelection([pending],['../invitations']),null);
 const next=new URL(adminServerPageHref('/asteria/admin/invitations',reload,3),'http://localhost');
 assert.equal(next.pathname,'/asteria/admin/invitations');
 assert.equal(next.searchParams.get('page'),'3');
 assert.equal(next.searchParams.get('table.admin-invitations.search'),'alex');
 assert.equal(next.searchParams.has('admin_invitation'),false);
 const closed=new URLSearchParams(mergeWorkspaceQuery(reload,adminInvitationsWorkspaceDefaults,{admin_invitation:''}));
 assert.equal(closed.has('admin_invitation'),false);
 assert.equal(closed.get('page'),'2');
});

test('invitation copy distinguishes lifecycle, confirmed delivery and unverified command outcomes',()=>{
 assert.equal(invitationValueLabel('statusLabels','accepted','EN'),'Accepted');
 assert.equal(invitationValueLabel('statusLabels','expired','FR'),'Expirée');
 assert.equal(invitationValueLabel('statusLabels','toString','EN'),'Not provided');
 assert.equal(invitationDelivery('pending','READY_TO_SEND'),'READY_TO_SEND');
 assert.equal(invitationDelivery('failed','READY_TO_SEND'),'UNAVAILABLE');
 assert.equal(invitationDelivery('expired','SENT'),'SENT');
 assert.equal(invitationDelivery('revoked','CANCELLED'),'CANCELLED');
 assert.equal(invitationDelivery('pending',undefined),'UNAVAILABLE');
 assert.equal(invitationCommandError('MFA_REQUIRED','EN'),'Two-step verification is required.');
 assert.match(invitationCommandError('MUTATION_VERIFICATION_PENDING','FR'),/Actualisez le registre/);
 assert.equal(invitationCommandError('toString','EN'),adminInvitationCopy.EN.errors.UNKNOWN);
 assert.match(adminInvitationCopy.EN.prepared,/No email was sent/);
});

test('both mounted Admin routes use the URL-selected invitation with fresh row and authorized commands',()=>{
 for(const path of ['src/app/[orgId]/(protected)/admin/[section]/page.tsx','src/app/platform/admin/[section]/page.tsx']){
  assert.match(readFileSync(path,'utf8'),/<AdminRoute[^>]+section=\{section\}/);
 }
 const workspace=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 const actions=readFileSync('src/components/admin/AdminProductActions.tsx','utf8');
 assert.match(workspace,/adminInvitationSelection\(model\.rows,invitationValues\)/);
 assert.match(workspace,/updateInvitationsWorkspace\(\{admin_invitation:row\?\.id\?\?""\}\)/);
 assert.match(workspace,/isInvitation&&invitationValues\.length>0&&!selectedInvitation/);
 assert.match(workspace,/selectedInvitation=isInvitation\?adminInvitationSelection\(model.rows,invitationValues\):null/);
 assert.match(workspace,/selectedId=\{\(selectedInvitation\?\?selectedAudit\?\?selectedUser\?\?selectedSession\?\?selectedPrivacy\)\?\.id\}/);
 assert.match(actions,/action:"cancel_invitation",targetId:row\.id,tenantId:String\(row\.organization_id\),reason/);
 assert.match(actions,/setReason\(""\);router\.refresh\(\)/);
 assert.match(actions,/if\(!response\.ok \|\| !result\.verified\)throw new AdminCommandError/);
});

test('the invitation register permits consultation copy only on READ and has no enabled export',()=>{
 const workspace=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 const context=readFileSync('src/lib/admin/adminContext.ts','utf8');
 assert.match(context,/permissions: \["READ", "ADMIN"\]/);
 assert.match(workspace,/canExport=\{!isInvitation\} canCopy=\{!isInvitation\|\|context\.permissions\.includes\('READ'\)\} copyMode=\{isInvitation\?'data':'visual'\}/);
 assert.match(workspace,/legend=\{isInvitation\?invitationCopy\.consultationScope:isPrivacy\?privacyCopy\.scope:undefined\}/);
 assert.match(adminInvitationCopy.FR.consultationScope,/copie.*lot chargé.*export du registre est indisponible/);
 assert.match(adminInvitationCopy.EN.consultationScope,/Copy.*loaded server page.*export is unavailable/);
});
