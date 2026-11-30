import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceBillingCopy} from '../../src/components/finance/financeBillingCopy.ts';
import {financeReceivableAlertMatches} from '../../src/lib/business/financePeriods.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {financeArtifactAuthority,financeAuthoritySubmodules,requestFinanceArtifactAuthority,requestFinanceCollectionPaymentAuthority} from '../../src/lib/finance/authorization.ts';

const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
const defaults={finance_view:'pilotage',finance_alert:'',finance_project:'',finance_year:''};

test('billing overdue and missing-due-date alerts open distinct canonical slices and keep scope on reload',()=>{
 const date='2026-10-06';
 const rows=[
  {outstanding:125,dueDate:'2026-09-30'},
  {outstanding:80,dueDate:null},
  {outstanding:0,dueDate:'2026-09-30'},
  {outstanding:null,dueDate:'2026-09-30'},
 ];
 const start=new URLSearchParams('finance_view=alerts&finance_project=atlas&finance_year=2026');
 const drill=new URLSearchParams(mergeWorkspaceQuery(start,defaults,{finance_view:'pilotage',finance_alert:'overdue'}));
 assert.equal(drill.get('finance_alert'),'overdue');
 assert.equal(drill.get('finance_project'),'atlas');
 assert.equal(drill.get('finance_year'),'2026');
 assert.deepEqual(rows.filter(row=>financeReceivableAlertMatches(row,'overdue',date)),[rows[0]]);
 assert.deepEqual(rows.filter(row=>financeReceivableAlertMatches(row,'undated',date)),[rows[1]]);
 const back=new URLSearchParams(mergeWorkspaceQuery(drill,defaults,{finance_view:'alerts',finance_alert:''}));
 assert.equal(back.toString(),start.toString());
 assert.match(page,/collectionAlert=\(collectionMode\|\|isBilling\)&&inOperations&&tab==='pilotage'/);
 assert.match(page,/collectionAlert\?scopedRows\.filter\(row=>matchesCollectionAlert\(row,collectionAlert\)\)/);
});

test('billing supplies its own localized variance, workflow help, action and retry copy',()=>{
 const fr=getFinanceBillingCopy('fr');
 const en=getFinanceBillingCopy('en');
 assert.equal(fr.page.title,'Facturation');
 assert.equal(en.page.title,'Billing');
 assert.equal(en.variance,'Invoiced versus forecast');
 assert.equal(en.actions.view,'View invoice');
 assert.match(en.help.recommendedActions?.join(' ')??'',/Collections/);
 assert.match(page,/billingCopy\.variance, value: row => collectionMoney\(delta\(/);
 assert.match(page,/isBilling\?billingCopy\.alertsTitle:collectionsCopy\.alerts\.title/);
});

test('finance artifact authority intersects independent canonical and exact effective grants',async()=>{
 const canonical:string[]=[];
 const guarded:string[]=[];
 const decision=await financeArtifactAuthority('asteria','billing',{
  context:async()=>({tenants:[{id:'tenant-a',slug:'asteria'}],allowedModules:['finance']}),
  decide:async(organizationId,permission)=>{canonical.push(`${organizationId}:${permission}`);return {data:true,error:null};},
  guard:async(organizationId,submodule,action)=>{guarded.push(`${organizationId}:${submodule}:${action}`);return {data:action==='view',error:null};},
 });
 assert.deepEqual(decision,{canRead:true,canWrite:false,canExport:false});
 assert.deepEqual(canonical,['tenant-a:READ','tenant-a:EXPORT']);
 assert.deepEqual(guarded,['tenant-a:finance.billing:view','tenant-a:finance.billing:export']);
 assert.deepEqual(financeAuthoritySubmodules,{
  overview:'finance.overview',margins:'finance.margins',billing:'finance.billing',
  cash:'finance.cash',collections:'finance.collections',expenses:'finance.expenses',
 });
 await assert.rejects(()=>financeArtifactAuthority('asteria','cash',{
  context:async()=>({tenants:[{id:'tenant-a',slug:'asteria'}],allowedModules:['finance']}),
  decide:async()=>({data:true,error:null}),
  guard:async()=>({data:false,error:new Error('guard unavailable')}),
 },'export'),/FINANCE_AUTHORITY_UNAVAILABLE/);
});

test('finance read action never queries export and projection preserves acquired read on export outage',async()=>{
 const readCalls:string[]=[];
 const deps={
  context:async()=>({tenants:[{id:'tenant-a',slug:'asteria'}],allowedModules:['finance']}),
  decide:async(_organizationId:string,permission:'READ'|'WRITE'|'EXPORT')=>{readCalls.push(permission);return permission==='READ'?{data:true,error:null}:{data:false,error:new Error('authority unavailable')};},
  guard:async(_organizationId:string,_submodule:string,action:'view'|'edit'|'export')=>{readCalls.push(action);return action==='view'?{data:true,error:null}:{data:false,error:new Error('guard unavailable')};},
 };
 assert.deepEqual(await financeArtifactAuthority('asteria','overview',deps,'read'),{canRead:true,canWrite:false,canExport:false});
 assert.deepEqual(readCalls,['READ','view']);
 readCalls.length=0;
 assert.deepEqual(await financeArtifactAuthority('asteria','overview',deps),{canRead:true,canWrite:false,canExport:false});
 assert.deepEqual(readCalls,['READ','view','EXPORT','export']);
});

test('finance authority client requests fresh no-store action decisions and fails closed',async()=>{
 let observed:Parameters<typeof fetch>|undefined;
 const allowed=await requestFinanceArtifactAuthority('asteria sud','collections','export',async(...args)=>{
  observed=args;
  return new Response(JSON.stringify({canRead:true,canWrite:false,canExport:true}),{status:200,headers:{'content-type':'application/json'}});
 });
 assert.deepEqual(allowed,{canRead:true,canWrite:false,canExport:true});
 assert.equal(observed?.[0],'/api/organizations/asteria%20sud/finance/authority?scope=collections&action=export');
 assert.deepEqual(observed?.[1],{cache:'no-store',credentials:'same-origin'});
 await assert.rejects(()=>requestFinanceArtifactAuthority('asteria','billing','export',async()=>new Response('{}',{status:403})),/non autorisée/);
 await assert.rejects(()=>requestFinanceArtifactAuthority('asteria','billing',undefined,async()=>new Response('{}',{status:200,headers:{'content-type':'application/json'}})),/indisponible/);
});

test('collection payment authority requires fresh exact WRITE for both Cash and Collections',async()=>{
 const canonical:string[]=[];
 const guarded:string[]=[];
 const write=await financeArtifactAuthority('asteria','cash',{
  context:async()=>({tenants:[{id:'tenant-a',slug:'asteria'}],allowedModules:['finance']}),
  decide:async(organizationId,permission)=>{canonical.push(`${organizationId}:${permission}`);return {data:true,error:null};},
  guard:async(organizationId,submodule,action)=>{guarded.push(`${organizationId}:${submodule}:${action}`);return {data:true,error:null};},
 },'write');
 assert.deepEqual(write,{canRead:true,canWrite:true,canExport:false});
 assert.deepEqual(canonical,['tenant-a:READ','tenant-a:WRITE']);
 assert.deepEqual(guarded,['tenant-a:finance.cash:view','tenant-a:finance.cash:edit']);

 const urls:string[]=[];
 assert.equal(await requestFinanceCollectionPaymentAuthority('asteria',async(input,init)=>{
  urls.push(String(input));
  assert.deepEqual(init,{cache:'no-store',credentials:'same-origin'});
  return new Response(JSON.stringify({canRead:true,canWrite:true,canExport:false}),{status:200,headers:{'content-type':'application/json'}});
 }),true);
 assert.deepEqual(urls,[
  '/api/organizations/asteria/finance/authority?scope=cash&action=write',
  '/api/organizations/asteria/finance/authority?scope=collections&action=write',
 ]);
 assert.equal(await requestFinanceCollectionPaymentAuthority('asteria',async(input)=>new Response(JSON.stringify({canRead:true,canWrite:!String(input).includes('collections'),canExport:false}),{status:200,headers:{'content-type':'application/json'}})),false);
});

test('finance table and chart artifacts require tenant-bound fresh server permissions',()=>{
 const wrapper=page.slice(page.indexOf('return <P6ExportPolicyProvider'));
 assert.match(page,/active\?\.id===organizationId && allowedModules\.includes\("finance"\)/);
 assert.match(page,/requestFinanceArtifactAuthority\(orgId,mode\)/);
 assert.match(page,/requestFinanceArtifactAuthority\(orgId,mode,action\)/);
 assert.match(wrapper,/authorize:\(\)=>authorizeArtifact\("export"\)/);
 assert.match(wrapper,/copy:\{allowed:[^\n]+authorize:\(\)=>authorizeArtifact\("read"\)/);
 assert.match(wrapper,/<P6DataTable<RegisterRow>[\s\S]*?rows=\{visible\}/);
 assert.match(wrapper,/<HrChartCard title=\{chartTitle\}/);
});

test('finance authority route combines canonical RPC and exact effective guards without inherited roles',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/finance/authority/route.ts','utf8');
 assert.match(route,/p_module_key:'finance',p_permission_key:permission/);
 assert.match(route,/financeAuthoritySubmodules/);
 assert.match(route,/module:'finance',submodule,action:guardAction,authorizeMembershipRoles:false/);
 assert.match(route,/error\.status===403\|\|error\.status===404/);
 assert.match(route,/action==='read'&&!decision\.canRead/);
 assert.match(route,/action==='write'&&!decision\.canWrite/);
 assert.match(route,/action==='export'&&!decision\.canExport/);
 assert.match(route,/scopeValues\.length!==1\|\|!scope\|\|!scopes\.includes\(scope\)/);
 assert.match(route,/actionValues\.length>1\|\|\(actionValues\.length===1&&\(!action\|\|!actions\.includes\(action\)\)\)/);
 assert.match(route,/'Cache-Control':'private, no-store'/);
 assert.doesNotMatch(route,/service_role/i);
});
