import {canOfferAdminInvitationAction} from '../../src/lib/admin/adminInvitationCommandReceipt.ts';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {adminInvitationCanOfferCancellation,adminInvitationExplanation,adminInvitationOpenWindow,adminInvitationTimeline} from '../../src/lib/admin/adminInvitationGovernance.ts';
import * as invitationCopy from '../../src/lib/admin/adminInvitationWorkspaceCopy.ts';
import {adminInvitationCopy,invitationCancellationNeedsReadback,invitationCommandError,invitationDelivery,invitationValueLabel} from '../../src/lib/admin/adminInvitationWorkspaceCopy.ts';
import {adminInvitationSelection,adminInvitationsWorkspaceDefaults,adminServerPageHref} from '../../src/lib/admin/adminUsersWorkspace.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {validAuditReason} from '../../src/lib/p6-ui/reason.ts';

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
 assert.match(actions,/context\.permissions\.includes\('ADMIN'\)&&canOfferAdminInvitationAction\(context,"cancel_invitation"\)[\s\S]*?adminInvitationCanOfferCancellation\(context\.authoritySource,row\)/);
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
   {id:'accepted',timestamp:null},
   {id:'revoked',timestamp:Date.parse(closed)},
   {id:'expiry',timestamp:null},
  ],incomplete:false,conflicting:false,
 });
 assert.deepEqual(adminInvitationTimeline({created_at:created,status:'accepted'}).items.slice(1),
  [{id:'sent',timestamp:null},{id:'accepted',timestamp:null},{id:'revoked',timestamp:null},{id:'expiry',timestamp:null}]);
 assert.equal(adminInvitationTimeline({created_at:created,status:'accepted'}).incomplete,true);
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

test('invitation validity expires exactly at the recorded deadline and remains distinct from stored lifecycle',()=>{
 const created_at='2026-11-14T09:00:00Z',expires_at='2026-11-15T09:00:00Z';
 const observed=Date.parse(expires_at);
 const row={status:'pending',created_at,expires_at};
 assert.equal(adminInvitationOpenWindow(row,observed-1),'open');
 assert.equal(adminInvitationOpenWindow(row,observed),'expired');
 assert.equal(adminInvitationOpenWindow({...row,expires_at:null},observed),'unknown');
 assert.equal(adminInvitationOpenWindow({...row,expires_at:created_at},observed),'unknown');
 assert.equal(adminInvitationOpenWindow({...row,revoked_at:created_at},observed),null);
 assert.equal(adminInvitationOpenWindow({...row,status:'accepted'},observed),null);
 assert.equal(adminInvitationCanOfferCancellation('tenant_admin',{...row,intended_role:'member'}),true);
 assert.equal(adminInvitationTimeline({...row,status:'accepted',accepted_at:expires_at}).conflicting,true);
 assert.equal(adminInvitationTimeline({...row,status:'accepted',accepted_at:'2026-11-15T08:59:00Z'}).conflicting,false);
 assert.equal(adminInvitationTimeline({...row,status:'revoked',revoked_at:'2026-11-16T08:59:00Z'}).conflicting,false);
 const source=readFileSync('src/lib/server/admin/readModelCore.ts','utf8');
 assert.match(source,/invited_user_id,sent_at,accepted_at,revoked_at,expires_at/);
 assert.match(source,/invitationWindow==="open" \? "READY_TO_SEND" : "UNAVAILABLE"/);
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
 for(const state of ['MUTATION_VERIFICATION_PENDING','SOURCE_OF_TRUTH_UNAVAILABLE','UNKNOWN','CONFLICT'])assert.equal(invitationCancellationNeedsReadback(state),true);
 for(const state of ['ROLE_DENIED','VALIDATION_ERROR','MFA_REQUIRED','ADMIN_CUTOVER_REQUIRED'])assert.equal(invitationCancellationNeedsReadback(state),false);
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
 assert.match(workspace,/selectedId=\{\(selectedInvitation(?:\?\?\w+)*\)\?\.id\}/);
 assert.match(actions,/action:"cancel_invitation",targetId:row\.id,tenantId:String\(row\.organization_id\),reason/);
 assert.match(actions,/function readBack\(\)[\s\S]*onView\(\);\s*router\.refresh\(\)/);
 assert.match(actions,/if\(!response\.ok \|\| !result\.verified\)throw new AdminCommandError/);
});

const actionSource=readFileSync('src/components/admin/AdminProductActions.tsx','utf8');
const actionModule=ts.transpileModule(actionSource,{
 compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
}).outputText;
const invitation='11111111-1111-4111-8111-111111111111';
const tenant='22222222-2222-4222-8222-222222222222';
const currentInvitation={id:invitation,organization_id:tenant,status:'pending',intended_role:'member'};
type Modal={open:boolean;onClose:()=>void;onConfirm?:()=>Promise<void>;loading?:boolean};
function mountCancellation(language:'FR'|'EN',request:typeof fetch){
 const fallback=createRequire(import.meta.url);
 const state:unknown[]=[],refs:{current:unknown}[]=[],refreshes:string[]=[],buttons=new Map<string,()=>void>();
 let index=0,refIndex=0,modal:Modal|undefined,begin:(()=>void)|undefined,reasonInput:((value:string)=>void)|undefined;
 let register=new URLSearchParams('page=1&table.admin-invitations.search=Approved&table.admin-invitations.sort=created_at');
 const ports:Record<string,unknown>={
  react:{...React,useState:(initial:unknown)=>{
   const position=index++;
   if(!(position in state))state[position]=initial;
   return [state[position],(value:unknown)=>{state[position]=value;}];
  },useRef:(initial:unknown)=>{const position=refIndex++;return refs[position]??(refs[position]={current:initial});}},
  'next/navigation':{useRouter:()=>({refresh:()=>refreshes.push(register.toString())})},
  '@/lib/admin/adminInvitationWorkspaceCopy':invitationCopy,
  '@/lib/admin/adminInvitationGovernance':{adminInvitationCanOfferCancellation},
  '@/lib/admin/adminInvitationCommandReceipt':{canOfferAdminInvitationAction},
  '@/lib/p6-ui/reason':{validAuditReason},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  '@/components/p6/P6Primitives':{
   P6Modal:({children,...props}:React.PropsWithChildren<Modal>)=>{
    modal=props;
    return props.open?React.createElement('section',null,children):null;
   },
   P6ActionMenu:({extraItems,onView}:{extraItems:{label:string;onSelect:()=>void}[];onView:()=>void})=>{
    begin=extraItems[0]?.onSelect;
    buttons.set('view',onView);
    return React.createElement('span',null,extraItems[0]?.label);
   },
   P6Button:({children,onClick}:React.PropsWithChildren<{onClick:()=>void}>)=>{
    if(typeof children==='string')buttons.set(children,onClick);
    return React.createElement('button',null,children);
   },
   P6CoverageNotice:({children,title,action}:React.PropsWithChildren<{title:string;action:React.ReactNode}>)=>React.createElement('section',null,title,children,action),
  },
  '@/components/p6/P6ReasonField':{P6ReasonField:({value,onChange,disabled}:{value:string;onChange:(value:string)=>void;disabled?:boolean})=>{
   reasonInput=onChange;
   return React.createElement('input',{value,disabled,readOnly:true});
  }},
 };
 const entries:Record<string,React.ComponentType<Record<string,unknown>>>={};
 new Function('require','exports','fetch',actionModule)((id:string)=>ports[id]??(id.startsWith('.')||id.startsWith('@/')?{}:fallback(id)),entries,request);
 function render(row=currentInvitation, permissions:readonly string[]=['READ','ADMIN']):{html:string;modal:Modal|undefined}{
  index=0;refIndex=0;buttons.clear();
  const html=renderToStaticMarkup(React.createElement(entries.AdminInvitationRowActions,{
   context:{scope:'tenant',tenantReference:'asteria-industries',activeTenantId:tenant,permissions,authoritySource:'tenant_admin',invitationActions:['cancel_invitation']},
   row,onView:()=>{register=new URLSearchParams(mergeWorkspaceQuery(register,adminInvitationsWorkspaceDefaults,{admin_invitation:row.id}));},
  }));
  return {html,modal};
 }
 return {render,refreshes,begin:()=>{assert.ok(begin);begin();},
  reason:(value:string)=>{assert.ok(reasonInput);reasonInput(value);},
  click:(label:string)=>{const action=buttons.get(label);assert.ok(action,label);action();},
 };
}

test('mounted cancellation locks a duplicate write and uses the exact URL detail to verify an uncertain result',async()=>{
 const response=Promise.withResolvers<Response>(),calls:unknown[]=[];
 const view=mountCancellation('EN',async(input,init)=>{
  assert.equal(input,'/api/organizations/asteria-industries/admin/commands');
  assert.equal(init?.method,'POST');
  calls.push(JSON.parse(String(init.body)));
  return response.promise;
 });
 view.render();view.begin();view.render();
 view.reason('Cancelled at the customer’s request');
 const confirm=view.render().modal?.onConfirm;
 assert.ok(confirm);
 const submitted=Promise.all([confirm(),confirm()]);
 assert.equal(calls.length,1);
 const waiting=view.render().modal;
 assert.equal(waiting?.loading,true);
 waiting?.onClose();
 assert.equal(view.render().modal?.open,true);
 response.resolve(Response.json({verified:false,error:'MUTATION_VERIFICATION_PENDING'},{status:409}));
 await submitted;
 const uncertain=view.render();
 assert.match(uncertain.html,/Cancellation status to verify/);
 assert.match(uncertain.html,/Cancelled at the customer’s request/);
 assert.equal(uncertain.modal?.onConfirm,undefined);
 assert.doesNotMatch(view.render(currentInvitation,['ADMIN']).html,/Read this invitation again<\/button>/);
 view.render();
 await confirm();
 assert.equal(calls.length,1);
 view.click('Read this invitation again');
 assert.equal(view.render().modal?.open,false);
 assert.deepEqual(calls,[{action:'cancel_invitation',targetId:invitation,tenantId:tenant,reason:'Cancelled at the customer’s request',payload:{}}]);
 assert.deepEqual(view.refreshes,[
  'page=1&table.admin-invitations.search=Approved&table.admin-invitations.sort=created_at&admin_invitation='+invitation,
 ]);
 const fresh=view.render({...currentInvitation,status:'revoked'});
 assert.doesNotMatch(fresh.html,/Cancel invitation/);
});

test('a translated definitive cancellation refusal keeps the reason and a verified retry opens the same detail',async()=>{
 let calls=0;
 const view=mountCancellation('FR',async()=>{
  calls++;
  return calls===1?Response.json({verified:false,error:'ROLE_DENIED'},{status:403}):Response.json({verified:true});
 });
 view.render();view.begin();view.render();
 view.reason('Motif de contrôle');
 const submit=view.render().modal?.onConfirm;
 assert.ok(submit);
 await submit();
 const refused=view.render();
 assert.match(refused.html,/Votre rôle ne permet pas cette action/);
 assert.match(refused.html,/Motif de contrôle/);
 assert.doesNotMatch(refused.html,/État de l’annulation à vérifier/);
 assert.equal(view.refreshes.length,0);
 assert.ok(refused.modal?.onConfirm);
 await refused.modal.onConfirm();
 assert.equal(view.render().modal?.open,false);
 assert.equal(view.refreshes.length,1);
 await submit();
 assert.equal(calls,2);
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
