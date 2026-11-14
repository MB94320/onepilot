import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import React, {type ReactNode} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as alerts from '../../src/components/admin/adminAlertsWorkspace.ts';
import * as security from '../../src/components/admin/adminSecurityWorkspace.ts';
import * as adminContext from '../../src/lib/admin/adminContext.ts';
import * as invitationCopy from '../../src/lib/admin/adminInvitationWorkspaceCopy.ts';
import * as usersCopy from '../../src/lib/admin/adminUsersCopy.ts';
import * as usersWorkspace from '../../src/lib/admin/adminUsersWorkspace.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {mergeWorkspaceQuery,readWorkspaceColumnFilters,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const tenantId='00000000-0000-4000-8000-000000000001';
const accountId='00000000-0000-4000-8000-000000000002';
const suspendedId='00000000-0000-4000-8000-000000000003';
const excludedId='00000000-0000-4000-8000-000000000004';
const account={id:accountId,organization_id:tenantId,status:'active',role:'admin',mfa:false,full_name:'Authorized account',attention:'Ancien texte français'};
const suspended={...account,id:suspendedId,status:'suspended',mfa:false,full_name:'Suspended account'};
const read=(path:string)=>readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
const compiled=ts.transpileModule(read('src/components/admin/AdminWorkspace.tsx'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
}).outputText;

type Row=typeof account;
type TableProps={
  rows:Row[]; selectedId?:string; onSelect:(row:Row)=>void; emptyTitle:string; emptyDescription:string;
  columns:{key:string;label:string;displayValue:(row:Row)=>string;filter?:{options?:{value:string;label:string}[]}}[];
};

const container=({title,children,action,footer,subtitle}:React.PropsWithChildren<{title?:string;subtitle?:string;action?:ReactNode;footer?:ReactNode}>)=>
  React.createElement('section',{'aria-label':title},subtitle,children,action,footer);

function mount(language:'FR'|'EN', scope:adminContext.AdminScope, initial:string, rows:Row[], total=150, limited=true) {
  let search=new URLSearchParams(initial);
  let table:TableProps|undefined;
  let close:(()=>void)|undefined;
  const fallback=createRequire(import.meta.url);
  const localized=()=>({});
  const dependencies:Record<string,unknown>={
    'next/link':{default:({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
    'next/navigation':{useSearchParams:()=>search},
    '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
    '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>={})=>[
      readWorkspaceQuery(search,defaults),(updates:Record<string,string>)=>{search=new URLSearchParams(mergeWorkspaceQuery(search,defaults,updates));},
    ]},
    '@/components/p6/P6Primitives':{
      P6Button:'button',P6CoverageNotice:container,
      P6EmptyState:({title,description}:{title:string;description:string})=>React.createElement('p',null,title,' ',description),
      P6Drawer:(props:Parameters<typeof container>[0]&{onClose:()=>void})=>{close=props.onClose;return container(props);},
      P6PropertyGrid:({items}:{items:{label:string;value:ReactNode}[]})=>React.createElement('dl',null,
        items.map(({label,value})=>React.createElement('div',{key:label},React.createElement('dt',null,label),React.createElement('dd',null,value)))),
      P6PageHeader:({title,helpAction}:{title:string;helpAction:ReactNode})=>React.createElement('header',null,title,helpAction),
    },
    '@/components/ui/PageHelp':{default:({content}:{content:{objective:string}})=>React.createElement('aside',null,content.objective)},
    '@/components/p6/P6DataTable':{P6DataTable:(props:TableProps)=>{
      table=props;
      return React.createElement('section',{'data-selected':props.selectedId},props.rows.length?
        props.rows.map(row=>React.createElement('div',{key:row.id},props.columns.map(column=>React.createElement('span',{key:column.key},column.displayValue(row))))):
        [props.emptyTitle,' ',props.emptyDescription]);
    }},
    '@/lib/admin/adminContext':adminContext,
    '@/lib/admin/adminUsersWorkspace':usersWorkspace,
    '@/lib/admin/adminUsersCopy':usersCopy,
    '@/lib/admin/adminInvitationWorkspaceCopy':invitationCopy,
    '@/lib/admin/adminAuditWorkspaceCopy':{adminAuditWorkspaceCopy:{FR:{},EN:{}}},
    '@/lib/admin/adminSessionsWorkspace':{adminSessionsCopy:{FR:{},EN:{}}},
    '@/lib/admin/subscriptionComparison':{adminSubscriptionComparisonCopy:{},adminSubscriptionComparison:localized},
    '@/lib/p6-ui/formatters':formatters,
    './adminAlertsWorkspace':alerts,
    './adminSecurityWorkspace':security,
    './adminIdentityWorkspace':{adminIdentityCopy:localized},
    './adminOrganizationsWorkspace':{adminOrganizationsCopy:localized},
    './adminPrivacyWorkspace':{adminPrivacyCopy:localized,adminPrivacyPaginationSearch:(value:URLSearchParams)=>value},
  };
  const workspaceExports:{AdminWorkspace?:React.ComponentType<{context:adminContext.AdminContext;section:string;model:object}>}={};
  new Function('require','exports',compiled)((id:string)=>dependencies[id]??(id.startsWith('.')||id.startsWith('@/')?{}:fallback(id)),workspaceExports);
  assert.ok(workspaceExports.AdminWorkspace);
  const context=adminContext.resolveAdminContext({scope,actorId:accountId,founder:true,
    tenant:scope==='tenant'?{id:tenantId,name:'Organization',reference:'organization'}:null,membership:null,entitled:true,entitlements:[]});
  const Workspace=workspaceExports.AdminWorkspace;
  const render=()=>{
    close=undefined;
    return renderToStaticMarkup(React.createElement(Workspace,{context,section:'alerts',model:{
      scope,activeTenantId:context.activeTenantId,rows,total,limited,page:Number(search.get('page')??'0'),pageSize:50,
    }}));
  };
  return {render,table:()=>table,close:()=>{assert.ok(close);close();},query:()=>search.toString()};
}

test('the mounted registry opens and closes the exact alert across reload with the same filter and page',()=>{
  const query=new URLSearchParams({page:'1','table.admin-alerts.filters':JSON.stringify({priority:{values:['missingMfa']}})});
  const view=mount('EN','tenant',query.toString(),[account,suspended]);
  assert.doesNotMatch(view.render(),/Alert details/);
  const table=view.table();
  assert.ok(table);
  assert.deepEqual(table.columns.find(column=>column.key==='priority')?.filter?.options,[
    {value:'missingMfa',label:'Stronger security recommended'}, {value:'disabled',label:'Review required'},
  ]);
  table.onSelect(account);
  const reload=mount('EN','tenant',view.query(),[account,suspended]);
  const html=reload.render();
  assert.match(html,/Alert details/);
  assert.match(html,/Authorized account/);
  assert.match(html,/Find accounts that need a security review/);
  assert.match(html,/2 alerts on page 2 · 150 accounts in the source/);
  assert.match(html,new RegExp(`/organization/admin/securite\\?admin_security_user=${accountId}&amp;page=1`));
  assert.doesNotMatch(html,/Ancien texte français|Point d’attention/);
  assert.equal(reload.table()?.selectedId,accountId);
  reload.close();
  assert.doesNotMatch(reload.render(),/Alert details/);
  assert.deepEqual(readWorkspaceColumnFilters(new URLSearchParams(reload.query()).get('table.admin-alerts.filters')??'',['priority']),{priority:{values:['missingMfa']}});
  assert.equal(new URLSearchParams(reload.query()).get('page'),'1');
});

test('alerts preserve the authorized source and distinguish a partial page, empty results and denied selection',()=>{
  const partial=mount('FR','platform',`page=2&admin_alert=${suspendedId}`,[suspended],201,true).render();
  assert.match(partial,/Détail de l’alerte/);
  assert.match(partial,/Compte ou appartenance désactivé/);
  assert.match(partial,/1 alerte dans le lot 3 · 201 comptes dans la source/);
  assert.match(partial,new RegExp(`/platform/admin/security\\?admin_security_user=${suspendedId}&amp;page=2`));
  const absent=mount('EN','tenant',`admin_alert=${excludedId}`,[account],50,false).render();
  assert.match(absent,/Alert unavailable/);
  assert.doesNotMatch(absent,/Review account security|50 accounts in the source/);
  const empty=mount('EN','tenant','page=1',[],150,true).render();
  assert.match(empty,/No alerts on this page of accounts/);
  assert.match(empty,/0 alerts on page 2 · 150 accounts in the source/);
  assert.match(empty,/>Next<\/a>/);
  assert.equal(alerts.adminAlertSelection([account],[accountId,accountId],tenantId),null);
  assert.equal(alerts.adminAlertSelection([account,account],[accountId],tenantId),null);
  assert.equal(alerts.adminAlertSelection([account],[accountId],excludedId),null);
  assert.equal(alerts.adminAlertSelection([{...account,role:'member'}],[accountId],tenantId),null);
  assert.equal(alerts.adminAlertKind({...account,mfa:null}),null);
});

test('both live routes retain their independent authorization and source page',()=>{
  assert.match(read('src/app/platform/admin/[section]/page.tsx'),/<AdminRoute scope="platform" section=\{section\} page=/);
  assert.match(read('src/app/[orgId]/(protected)/admin/[section]/page.tsx'),/<AdminRoute scope="tenant" reference=\{orgId\} section=\{section\} page=/);
  const route=read('src/components/admin/AdminRoute.tsx');
  assert.match(route,/authorizedSection=requireAdminSection\(context,section\)/);
  assert.match(route,/readAdminSection\(context,authorizedSection,Number\.isSafeInteger\(page\) && page>=0 \? page : 0\)/);
  assert.match(route,/<AdminWorkspace[^>]+context=\{context\} section=\{authorizedSection\} model=\{model\}/);
});
