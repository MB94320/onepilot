import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as rulePage from '../../src/lib/admin/adminAccessRulePage.ts';
import * as windows from '../../src/lib/admin/adminUserAccessScope.ts';
import * as userCopy from '../../src/lib/admin/adminUsersCopy.ts';
import * as adminContext from '../../src/lib/admin/adminContext.ts';
import * as workspace from '../../src/lib/admin/adminUsersWorkspace.ts';
import {formatP6DateTime} from '../../src/lib/p6-ui/formatters.ts';
const {adminUserAccessModules,adminUserGrantWindowState}=windows;
const {adminUsersCopy}=userCopy;

const now=Date.parse('2026-11-14T12:00:00.000Z');
const grant=(values:Partial<{starts_at:string|null;ends_at:string|null;revoked_at:string|null}>={})=>({
 starts_at:'2026-11-01T00:00:00.000Z',ends_at:null,revoked_at:null,...values,
});

test('tenant User details show only permitted rule dates and restore the validity facet after refresh',()=>{
 const tenant='11111111-1111-4111-8111-111111111111',foreign='22222222-2222-4222-8222-222222222222';
 const user='33333333-3333-4333-8333-333333333333',stranger='44444444-4444-4444-8444-444444444444';
 const grants=[
  {...grant({starts_at:'2000-01-01T10:00:00Z',ends_at:'2001-01-01T17:00:00Z'}),id:'1',scope_id:'a',organization_id:tenant,user_id:user,effect:'deny'},
  {...grant({starts_at:'2099-02-01T09:00:00Z'}),id:'2',scope_id:'b',organization_id:tenant,user_id:user,effect:'allow'},
  {...grant({revoked_at:'2001-01-02T13:00:00Z'}),id:'3',scope_id:'c',organization_id:tenant,user_id:user,effect:'deny'},
  {...grant(),id:'4',scope_id:'d',organization_id:foreign,user_id:user,effect:'deny'},
  {...grant(),id:'5',scope_id:'e',organization_id:tenant,user_id:stranger,effect:'deny'},
 ];
 const projects=[{id:'a',organization_id:foreign,name:'Wrong tenant name for same ID'},
  ...grants.map(item=>({id:item.scope_id,organization_id:item.organization_id,name:`Project ${item.id}`}))];
 const file='src/components/admin/AdminUserDetails.tsx';
 const compiled=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true});
 assert.equal(compiled.diagnostics?.length,0);
 const fallback=createRequire(import.meta.url);
 function render(language:'FR'|'EN',scope:'tenant'|'platform',search='',access?:windows.AdminUserAccessSources,membershipEndsAt?:string,actorId=stranger){
  const address=new URL('http://localhost/admin?'+search);
  const dependencies:Record<string,unknown>={
   './AdminProjectRoles':{AdminProjectRoles:()=>null},
   './AdminMembershipHistory':{AdminMembershipHistory:()=>null},
   './AdminMembershipArchive':{AdminMembershipArchive:()=>null},
   './AdminProductActions':{AdminMembershipRevocationAction:()=>null},
   'next/navigation':{useSearchParams:()=>new URLSearchParams(address.searchParams.toString())},
   'next/link':{default:({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
   '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:()=>[{},()=>{}]},
   '@/components/p6/P6Domains':{P6Domains:()=>null},'@/components/golden/GoldenPage':{},
   '@/components/p6/P6Primitives':{P6Button:'button',P6SemanticBadge:({label,tone}:{label:string;tone:string})=>React.createElement('span',{'data-tone':tone},label),
    P6CoverageNotice:({title}:{title:string})=>React.createElement('p',null,title),P6EmptyState:({title}:{title:string})=>React.createElement('p',null,title)},
   '@/lib/admin/adminUsersCopy':userCopy,'@/lib/admin/adminUsersWorkspace':workspace,'@/lib/admin/adminAccessRulePage':rulePage,'@/lib/admin/adminUserAccessScope':windows,'@/lib/admin/adminContext':adminContext,'@/lib/p6-ui/formatters':{formatP6DateTime},
  };
  const shipped={} as {AdminUserDetails:React.ComponentType<Record<string,unknown>>};
  new Function('require','exports',compiled.outputText)((id:string)=>dependencies[id]??fallback(id),shipped);
  return renderToStaticMarkup(React.createElement(shipped.AdminUserDetails,{row:{id:user,memberships:access?[{organization_id:tenant,organization:'Asteria',role:'member',status:'active',ends_at:membershipEndsAt}]:[]},context:{scope,actorId,activeTenantId:tenant},
   options:{grants,projects,modules:[{key:'finance',label:'Finance'}],tenantUserAccess:access,organizations:[{id:tenant,name:'Asteria'},{id:foreign,name:'Orion'}]},language}));
 }
 const restored=render('EN','tenant','admin_user_rule=deny&admin_user_rule_state=expired');
 assert.match(restored,/Project 1/);
 assert.match(restored,/Starts \(UTC\).*2000\/01\/01.*10:00/);
 assert.match(restored,/Ends \(UTC\).*2001\/01\/01.*17:00/);
 assert.doesNotMatch(restored,/Project [2345]|Wrong tenant name/);
 const all=render('FR','tenant');
 assert.match(all,/Aucune fin enregistrée/);
 assert.match(all,/Révocation \(UTC\).*02\/01\/2001.*13:00/);
 assert.doesNotMatch(all,/Project [45]|Wrong tenant name/);
 const platform=render('EN','platform',`admin_user_org=${foreign}`);
 assert.match(platform,/Project 4/);
 assert.doesNotMatch(platform,/Project [1235]/);
 const wrongScope=render('FR','tenant',`admin_user_org=${foreign}`);
 assert.match(wrongScope,/Un filtre de cette fiche n’est plus disponible/);
 assert.doesNotMatch(wrongScope,/Project [12345]/);
 const delegated:windows.AdminUserExplicitRule={
  ...grant({starts_at:'2000-01-01T10:00:00Z'}),id:'finance-rule',organization_id:tenant,user_id:user,module_key:'finance',scope_key:'finance.billing',
  scope_id:tenant,permission_key:'READ',effect:'allow',
 };
 const access:windows.AdminUserAccessSources={rules:[delegated],rolePermissions:[
  {role_key:'member',module_key:'finance',permission_key:'WRITE'},
 ],truncated:false};
 const tree=render('FR','tenant','',access);
 assert.match(tree,/Sources des droits d’accès/);
 assert.match(tree,/<summary[^>]*>Finance<\/summary>/);
 assert.match(tree,/Rôle principal · actions par défaut/);
 assert.match(tree,/WRITE/);
 assert.match(tree,/Règle explicite/);
 assert.match(tree,/finance\.billing/);
 assert.match(tree,/Le serveur vérifie les droits effectifs/);
 assert.match(tree,/data-tone="neutral">Autorisation<\/span>/);
 assert.match(tree,/Dans sa période/);
 assert.doesNotMatch(tree,/Applicable maintenant|Adhésion inactive|Un refus en cours/);
 assert.doesNotMatch(tree,new RegExp(tenant));
 assert.match(tree,/Sous-module/);
 assert.doesNotMatch(tree,/Vérifier la lecture Projet avec ma session/);
 const projectRule={...delegated,module_key:'projects',scope_key:'project',scope_id:'55555555-5555-4555-8555-555555555555'};
 assert.match(render('EN','tenant','',{...access,rules:[projectRule]},undefined,user),
  /Check Project read access with my session/);
 assert.doesNotMatch(render('EN','tenant','',{...access,rules:[projectRule]}),
  /Check Project read access with my session/);
 const orderRule:windows.AdminUserExplicitRule={...delegated,module_key:'commerce',scope_key:'contract',
  ends_at:'2099-01-01T10:00:00Z',scope_id:'55555555-5555-4555-8555-555555555555'};
 const orderAccess={...access,rules:[orderRule]};
 const self=render('EN','tenant','',orderAccess,undefined,user);
 assert.match(self,new RegExp(`href="/${tenant}/commandes-consultation/${orderRule.scope_id}">Open the order with my session`));
 const otherSession=render('FR','tenant','',orderAccess);
 assert.match(otherSession,/Copier le lien pour le bénéficiaire/);
 assert.doesNotMatch(otherSession,/href="[^"]*commandes-consultation|Ouvrir la commande avec ma session/);
 assert.doesNotMatch(render('EN','tenant','',orderAccess,'2001-01-01T17:00:00Z',user),
  /Open the order with my session|Copy link for the recipient/);
 const restricted={...access,rules:[delegated,{...delegated,id:'finance-denial',effect:'deny' as const}]};
 const restrictedTree=render('FR','tenant','',restricted);
 assert.match(restrictedTree,/Un refus en cours est enregistré pour cette action et ce périmètre/);
 assert.match(restrictedTree,/data-tone="danger">Refus<\/span>/);
 const expiredMembership=render('EN','tenant','',restricted,'2001-01-01T17:00:00Z');
 assert.match(expiredMembership,/Membership is inactive at the time of review/);
 assert.match(expiredMembership,/A current denial is recorded for this action and scope/);
 const notLoaded=render('EN','tenant','',{...access,rules:null});
 assert.match(notLoaded,/An access source is unavailable/);
 assert.doesNotMatch(notLoaded,/No role permission or explicit rule|finance\.billing/);
 const partial=render('EN','tenant','',{...access,rules:[],truncated:true});
 assert.match(partial,/Older rules may exist/);
 assert.doesNotMatch(partial,/No role permission or explicit rule/);
 assert.doesNotMatch(render('FR','platform','',access),/Sources des droits d’accès|finance\.billing/);
});

test('only a current exact Commerce READ allow for the beneficiary can route to the canonical consumer',()=>{
 const org='11111111-1111-4111-8111-111111111111';
 const user='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444';
 const order='55555555-5555-4555-8555-555555555555';
 const candidate:windows.AdminUserExplicitRule={...grant({ends_at:'2026-11-15T12:00:00Z'}),
  id:'order-rule',organization_id:org,user_id:user,module_key:'commerce',scope_key:'contract',scope_id:order,
  permission_key:'READ',effect:'allow'};
 const identity={tenantId:org,actorId:user,userId:user};
 const href=`/${org}/commandes-consultation/${order}`;
 assert.deepEqual(windows.adminUserPublishedOrderTarget(candidate,identity,now),{href,ownSession:true});
 assert.deepEqual(windows.adminUserPublishedOrderTarget(candidate,{...identity,actorId:other},now),{href,ownSession:false});
 for(const rule of [{...candidate,organization_id:other},{...candidate,user_id:other},{...candidate,effect:'deny' as const},
  {...candidate,scope_id:org},{...candidate,scope_id:'//hostile.test'},{...candidate,scope_key:'tenant'},
  {...candidate,permission_key:'WRITE'},{...candidate,ends_at:null},{...candidate,starts_at:'2026-11-15T01:00:00Z'},
  {...candidate,ends_at:'2026-11-14T12:00:00Z'},{...candidate,revoked_at:'2026-11-12T12:00:00Z'}]){
  assert.equal(windows.adminUserPublishedOrderTarget(rule,identity,now),null);
 }
 const component=readFileSync('src/components/admin/AdminUserDetails.tsx','utf8');
 assert.match(component,/<Link prefetch=\{false\} href=\{order.href\}/);
 assert.match(component,/navigator\.clipboard\.writeText\(new URL\(href,window\.location\.origin\)\.href\)/);
});

test('the live self-check uses only the canonical Project READ tuple in the active tenant',()=>{
 const org='11111111-1111-4111-8111-111111111111';
 const user='33333333-3333-4333-8333-333333333333';
 const project='55555555-5555-4555-8555-555555555555';
 const rule={organization_id:org,user_id:user,module_key:'projects',scope_key:'project',scope_id:project,permission_key:'READ'};
 const identity={tenantId:org,actorId:user,userId:user};
 assert.deepEqual(windows.adminUserOwnProjectRead(rule,identity),{p_organization_id:org,p_module_key:'projects',
  p_permission_key:'READ',p_scope_key:'project',p_scope_id:project});
 for(const candidate of [{...rule,scope_id:org},{...rule,scope_key:'projects.planning'},
   {...rule,module_key:'finance'},{...rule,permission_key:'WRITE'},{...rule,user_id:org}]){
  assert.equal(windows.adminUserOwnProjectRead(candidate,identity),null);
 }
 assert.equal(windows.adminUserOwnProjectRead(rule,{...identity,actorId:project}),null);
 assert.equal(windows.adminUserOwnProjectRead(rule,{...identity,tenantId:project}),null);
 assert.deepEqual(windows.adminUserRuleScope({...rule,scope_key:'projects.planning'}),
  {kind:'project',submodule:'projects.planning',objectId:project});
 assert.deepEqual(windows.adminUserRuleScope({...rule,scope_key:'projects.planning',scope_id:org}),
  {kind:'organization',submodule:'projects.planning',objectId:null});
 assert.deepEqual(windows.adminUserRuleScope({...rule,scope_key:'tenant',scope_id:null}),
  {kind:'organization',submodule:null,objectId:null});
 assert.deepEqual(windows.adminUserProjectDecision({allowed:false,source:'explicit_deny'}),
  {state:'denied',source:'explicit_deny'});
 assert.deepEqual(windows.adminUserProjectDecision({allowed:true,source:'grant'}),
  {state:'allowed',source:'grant'});
 assert.deepEqual(windows.adminUserProjectDecision({allowed:true,source:'exact_delegation'}),
  {state:'allowed',source:'exact_delegation'});
 assert.deepEqual(windows.adminUserProjectDecision({allowed:false,source:'undocumented'}),
  {state:'denied',source:null});
 assert.equal(windows.adminUserProjectDecision({allowed:'true',source:'grant'}),null);
 const detail=readFileSync('src/components/admin/AdminUserDetails.tsx','utf8');
 assert.match(detail,/client\.auth\.getUser\(\)[\s\S]*session\.data\.user\?\.id!==row\.id[\s\S]*client\.rpc\('p6one_authorization_decision'/);
});

test('a loaded restriction is flagged only for a current allow on the same tenant, user, action and object',()=>{
 const allow:windows.AdminUserExplicitRule={
  ...grant(),id:'allow',organization_id:'tenant-a',user_id:'recipient',module_key:'projects',
  permission_key:'READ',scope_key:'projects.planning',scope_id:'project-a',effect:'allow',
 };
 const deny={...allow,id:'deny',effect:'deny' as const};
 for(const unrelated of [
  {...deny,organization_id:'tenant-b'}, {...deny,user_id:'another-recipient'}, {...deny,module_key:'finance'},
  {...deny,permission_key:'WRITE'}, {...deny,scope_key:'project'}, {...deny,scope_id:'project-b'},
  {...deny,ends_at:new Date(now).toISOString()}, {...deny,revoked_at:new Date(now).toISOString()},
 ])assert.equal(windows.adminUserRulePresentation([allow,unrelated],now)[0].exactRestrictionLoaded,false);
 const [allowed,restriction]=windows.adminUserRulePresentation([allow,deny],now);
 assert.equal(allowed.exactRestrictionLoaded,true);
 assert.equal(restriction.exactRestrictionLoaded,false);
 const expired={...allow,ends_at:new Date(now).toISOString()};
 assert.equal(windows.adminUserRulePresentation([expired,deny],now)[0].exactRestrictionLoaded,false);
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
 assert.match(source,/db\.rpc\("p6_admin_access_sources" as never, \{p_tenant:tenant,p_recipients:accountIds\}/);
 assert.match(source,/payload\.rules\.some\(rule=>rule\?\.organization_id!==tenant \|\| !accounts\.has\(rule\.user_id\)\)/);
 assert.match(source,/rules:null,rolePermissions:null,truncated:false/);
 assert.match(source,/rules:payload\.rules\.slice\(0,maxRules\)/);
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

test('access modules keep role defaults and explicit restrictions distinct for the exact tenant and recipient',()=>{
 const base:windows.AdminUserExplicitRule={
  ...grant(),id:'match',organization_id:'selected-tenant',user_id:'selected-user',module_key:'finance',
  permission_key:'WRITE',scope_key:'finance.billing',scope_id:null,effect:'deny',
 };
 const access:windows.AdminUserAccessSources={
  rules:[base,{...base,id:'foreign',organization_id:'foreign-tenant'},{...base,id:'someone-else',user_id:'other-user'}],
  rolePermissions:[{role_key:'tenant_admin',module_key:'finance',permission_key:'WRITE'},
   {role_key:'tenant_owner',module_key:'projects',permission_key:'ADMIN'}],truncated:false,
 };
 assert.deepEqual(adminUserAccessModules(access,{organizationId:'selected-tenant',userId:'selected-user',role:'admin'}),[
  {moduleKey:'finance',rolePermissions:['WRITE'],rules:[base]},
 ]);
});

test('rule pages retain exact tenant and recipient scope and an honest continuation cursor',()=>{
 const tenant='11111111-1111-4111-8111-111111111111';
 const user='22222222-2222-4222-8222-222222222222';
 const id='33333333-3333-4333-8333-333333333333';
 const payload={organization_id:tenant,recipient_id:user,
  rules:[{id,organization_id:tenant,user_id:user,effect:'allow'}],
  coverage:{from_start:true,has_more:true,returned:1},
  next_cursor:{id,created_at:'2026-12-03T08:18:00Z'}};
 assert.equal(rulePage.readAdminAccessRulePage(payload,tenant,user,true).next_cursor?.id,id);
 assert.throws(()=>rulePage.readAdminAccessRulePage(payload,tenant,user,false));
 assert.throws(()=>rulePage.readAdminAccessRulePage({...payload,rules:[{...payload.rules[0],user_id:tenant}]},tenant,user,true));
 assert.throws(()=>rulePage.readAdminAccessRulePage({...payload,next_cursor:{...payload.next_cursor,id:user}},tenant,user,true));
});
