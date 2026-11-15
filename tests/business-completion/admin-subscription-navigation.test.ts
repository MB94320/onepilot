import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import ts from 'typescript';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {adminServerPage,adminServerPageHref} from '../../src/lib/admin/adminUsersWorkspace.ts';
import {adminSubscriptionComparisonCopy,adminSubscriptionPaginationSearch,adminSubscriptionSelection} from '../../src/lib/admin/subscriptionComparison.ts';

test('subscription detail and catalogue comparison persist independently after reload',()=>{
 const defaults={admin_subscription:'',admin_compare:''};
 const id='11111111-1111-4111-8111-111111111111';
 const open=new URLSearchParams(mergeWorkspaceQuery(new URLSearchParams('page=1'),defaults,{admin_subscription:id,admin_compare:'1'}));
 assert.deepEqual(readWorkspaceQuery(open,defaults),{admin_subscription:id,admin_compare:'1'});
 const close=new URLSearchParams(mergeWorkspaceQuery(open,defaults,{admin_subscription:''}));
 assert.equal(close.get('admin_compare'),'1');
 assert.equal(close.get('page'),'1');
 assert.equal(close.has('admin_subscription'),false);
});

test('live Admin subscriptions resolve details against the verified server lot only',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/admin/abonnements/page.tsx','utf8');
 const adminRoute=readFileSync('src/components/admin/AdminRoute.tsx','utf8');
 const workspace=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 assert.match(route,/<AdminRoute scope="tenant" reference=\{orgId\} section="subscriptions" page=\{adminServerPage\(page\)\}/);
 assert.match(adminRoute,/readAdminSection\(context,authorizedSection/);
 assert.match(workspace,/adminSubscriptionSelection\(model\.rows,subscriptionValues\)/);
 assert.match(workspace,/subscriptionValues\.length>0&&!selectedSubscription&&<P6CoverageNotice/);
 const row={id:'11111111-1111-4111-8111-111111111111',plan_version_id:'22222222-2222-4222-8222-222222222222'};
 assert.equal(adminSubscriptionSelection([row],[row.id]),row);
 assert.equal(adminSubscriptionSelection([],[row.id]),null);
 assert.equal(adminSubscriptionSelection([row],[row.id,row.id]),null);
 assert.equal(adminSubscriptionSelection([row,row],[row.id]),null);
 assert.equal(adminSubscriptionComparisonCopy.EN.unavailable,'Contract unavailable');
 assert.equal(adminSubscriptionComparisonCopy.FR.unavailable,'Contrat indisponible');
 assert.doesNotMatch(workspace,/fetch\(|createClient|service_role/);
});

test('the mounted Abonnements alias forwards only a canonical server page to the tenant route',async()=>{
 const route='src/app/[orgId]/(protected)/admin/abonnements/page.tsx';
 const compiled=ts.transpileModule(readFileSync(route,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
 }).outputText;
 const require=createRequire(import.meta.url);
 const AdminRoute=()=>null;
 const modules:Record<string,unknown>={
  '@/components/admin/AdminRoute':{AdminRoute},
  '@/lib/admin/adminUsersWorkspace':{adminServerPage},
 };
 const exports:Record<string,unknown>={};
 new Function('require','exports',compiled)((id:string)=>modules[id]??require(id),exports);
 const Page=exports.default as typeof import('../../src/app/[orgId]/(protected)/admin/abonnements/page.tsx').default;
 for(const [page,expected] of [['2',2],[undefined,0],[['1','2'],0],['-1',0],['1e3',0]] as const){
  const result=await Page({params:Promise.resolve({orgId:'asteria'}),searchParams:Promise.resolve({page:Array.isArray(page)?[...page]:page as string|undefined})});
  assert.equal(result.type,AdminRoute);
  assert.deepEqual(result.props,{scope:'tenant',reference:'asteria',section:'subscriptions',page:expected});
 }
});

test('paging starts a new authorized lot while preserving register filters and independent comparison',()=>{
 const path='/asteria/admin/abonnements';
 const contract='11111111-1111-4111-8111-111111111111';
 const version='22222222-2222-4222-8222-222222222222';
 const origin=new URLSearchParams({page:'1',admin_subscription:contract,admin_compare:'1',admin_plan:version,
  'table.admin-subscriptions.search':'Pro','table.admin-subscriptions.sort':'ends_at','table.admin-subscriptions.page':'3'});
 const next=new URL(adminServerPageHref(path,adminSubscriptionPaginationSearch(origin),2),'https://p6one.invalid');
 assert.equal(next.pathname,path);
 assert.equal(next.searchParams.get('page'),'2');
 assert.equal(next.searchParams.get('table.admin-subscriptions.search'),'Pro');
 assert.equal(next.searchParams.get('table.admin-subscriptions.sort'),'ends_at');
 for(const key of ['admin_subscription','admin_compare','admin_plan','table.admin-subscriptions.page'])assert.equal(next.searchParams.has(key),false);
 assert.equal(origin.get('admin_subscription'),contract);
 const unscoped=new URLSearchParams({admin_compare:'1',admin_plan:version});
 assert.equal(adminSubscriptionPaginationSearch(unscoped).toString(),unscoped.toString());
 const code=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 assert.match(code,/paginationSearch=isSubscription\?adminSubscriptionPaginationSearch\(search\)/);
 assert.match(code,/key==="subscriptions"\?"abonnements"/);
 assert.match(code,/adminServerPageHref\(sectionHref\(section\),paginationSearch,model\.page[+-]1\)/);
});
