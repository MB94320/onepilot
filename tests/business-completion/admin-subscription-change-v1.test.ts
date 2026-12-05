import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {adminDenial,AdminDenied} from '../../src/lib/admin/adminContext.ts';
import {isAdminAccessDelegationAction} from '../../src/lib/admin/adminAccessDelegation.ts';
import {canOfferAdminInvitationAction,isAdminTenantInvitationAction} from '../../src/lib/admin/adminInvitationCommandReceipt.ts';
import {parseAdminCommand} from '../../src/lib/admin/adminCommand.ts';
import {confirmedAdminPlanChange} from '../../src/lib/admin/currentSubscription.ts';
import {accountSubscriptionReceipt} from '../../src/lib/subscription/accountSubscriptionConfirmation.ts';
import {validAuditReason} from '../../src/lib/p6-ui/reason.ts';

const tenant='a1111111-1111-4111-8111-111111111111';
const old='a2222222-2222-4222-8222-222222222222';
const next='a3333333-3333-4333-8333-333333333333';
const plan='a4444444-4444-4444-8444-444444444444';
const formerPlan='a5555555-5555-4555-8555-555555555555';
const expected={tenantId:tenant,previousId:old,cycle:'annual'};
const receipt={subscription_id:next,operation:'CHANGE_PLAN',plan_key:'team',billing_cycle:'annual',status:'active'};
const confirmed={ok:true,verified:true,action:'change_plan',tenantId:tenant,targetId:old,result:receipt};
const command={action:'change_plan',targetId:old,tenantId:tenant,reason:'Synthetic authorized change',payload:{plan_version_id:plan,billing_cycle:'annual'}};
const former={id:old,organization_id:tenant,is_current:true};
const fresh={id:next,organization_id:tenant,is_current:true,plan_version_id:plan,billing_cycle:'annual',status:'active'};
const fallback=createRequire(import.meta.url);

function moduleFor(file:string,deps:Record<string,unknown>){
 const source=readFileSync(file,'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const exports:Record<string,unknown>={};
 new Function('require','exports',compiled)((name:string)=>Object.hasOwn(deps,name)?deps[name]:fallback(name),exports);
 return exports;
}

function mountHandler({before=former,after=fresh,received=receipt,denied=false,cutoverRequired=false}={}){
 let writes=0;
 const reads:Array<{columns:string;equals:Record<string,unknown>}>=[];
 const from=(table:string)=>{
  assert.equal(table,'platform_subscriptions');
  const eq:Record<string,unknown>={};
  return {select:(columns:string)=>{
   const builder={eq:(column:string,value:unknown)=>{eq[column]=value;return builder;},
    maybeSingle:async()=>{reads.push({columns,equals:eq});return {error:null,data:writes?after:before};}};
   return builder;
  }};
 };
 const mod=moduleFor('src/lib/server/admin/commandHandler.ts',{
  'server-only':{},'next/server':{NextResponse:{json:(value:unknown,init?:ResponseInit)=>Response.json(value,init)}},
  './context':{getAdminContext:async()=>{if(denied)throw new AdminDenied('ROLE_DENIED',403);return {scope:'platform'};}},
  '@/lib/admin/adminContext':{AdminDenied,adminDenial},'@/lib/admin/adminCommand':{parseAdminCommand},
  '@/lib/admin/adminAccessDelegation':{isAdminAccessDelegationAction},'./accessDelegation':{},
  '@/lib/admin/adminInvitationCommandReceipt':{canOfferAdminInvitationAction,isAdminTenantInvitationAction},'./invitationCommands':{},
  '@/lib/supabase/server':{createClient:async()=>({from,rpc:async(name:string,args:Record<string,unknown>)=>{
   assert.equal(name,'p6_admin_command');
   assert.equal(args.p_target,old);
   assert.equal(args.p_tenant,tenant);
   writes++;
   if(cutoverRequired)return {error:{code:'42501',message:'ADMIN_CUTOVER_REQUIRED'},data:null};
   return {error:null,data:{result:received}};
  }})},
  '@/lib/subscription/accountSubscriptionConfirmation':{accountSubscriptionReceipt},
 });
 const handle=mod.handleAdminCommand as (request:Request,scope:'platform')=>Promise<Response>;
 const submit=(input:unknown=command)=>handle(new Request('http://example.test/api/platform/admin/commands',{
  method:'POST',headers:{origin:'http://example.test','sec-fetch-site':'same-origin'},body:JSON.stringify(input),
 }),'platform');
 return {submit,reads,writes:()=>writes};
}

test('the command checks the displayed current contract and verifies the exact new current version',async()=>{
 const c=mountHandler(),response=await c.submit();
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),confirmed);
 assert.equal(c.writes(),1);
 assert.deepEqual(c.reads.map(read=>read.equals),[
  {organization_id:tenant,is_current:true},
  {organization_id:tenant,id:next,is_current:true},
 ]);
 const superseded=mountHandler({before:{...former,id:next}});
 assert.equal((await superseded.submit()).status,409);
 assert.equal(superseded.writes(),0);
 const denied=mountHandler({denied:true});
 assert.equal((await denied.submit()).status,403);
 assert.equal(denied.writes(),0);
});

test('a provider cutover denial has no fallback and a user-supplied attestation never reaches the database',async()=>{
 const provider={...former,source:'stripe'};
 const protectedContract=mountHandler({before:provider,cutoverRequired:true});
 const rejected=await protectedContract.submit();
 assert.equal(rejected.status,403);
 assert.equal((await rejected.json()).error,'ADMIN_CUTOVER_REQUIRED');
 assert.equal(protectedContract.writes(),1);
 assert.deepEqual(protectedContract.reads.map(read=>read.equals),[{organization_id:tenant,is_current:true}]);

 const untrusted=mountHandler({before:provider});
 const forged=await untrusted.submit({...command,payload:{...command.payload,provider_event_id:'local-fixture-event'}});
 assert.equal(forged.status,400);
 assert.equal((await forged.json()).error,'VALIDATION_ERROR');
 assert.equal(untrusted.writes(),0);
 assert.equal(untrusted.reads.length,0);
});

test('a historical, foreign or mismatched replacement leaves verification pending',async()=>{
 for(const delta of [{is_current:false},{id:old},{organization_id:old},{plan_version_id:formerPlan},{status:'cancelled'},{billing_cycle:'monthly'}]){
  const c=mountHandler({after:{...fresh,...delta}});
  const response=await c.submit();
  assert.equal(response.status,409);
  assert.equal((await response.json()).error,'MUTATION_VERIFICATION_PENDING');
  assert.equal(c.writes(),1);
 }
 for(const change of [{subscription_id:old},{operation:'CHANGE_CYCLE'},{billing_cycle:'monthly'}]){
  const c=mountHandler({received:{...receipt,...change}});
  assert.equal((await c.submit()).status,409);
  assert.equal(c.reads.length,1);
 }
});

function mountForm(language:'FR'|'EN',result:unknown,authority='platform_superadmin'){
 let stateIndex=0,posted=0,refreshes=0;
 const state:unknown[]=[];
 const submitting={current:false};
 let actions:{label:string;onSelect:()=>void}[]=[];
 let onConfirm:(()=>Promise<void>)|undefined;
 let reason:(value:string)=>void=()=>{};
 function rawRender(){
  stateIndex=0;
  actions=[];onConfirm=undefined;
  return renderToStaticMarkup(React.createElement(Form,{
   context:{scope:'platform',authoritySource:authority},
   row:{id:old,organization_id:tenant,organization:'Synthetic tenant',plan_version_id:plan,billing_cycle:'monthly'},
   choices:[{id:plan,name:'Team',version:1}],onView:()=>{},
  }));
 }
 const deps:Record<string,unknown>={
  react:{...React,useId:()=>':id',useRef:()=>submitting,useState:(initial:unknown)=>{
   const index=stateIndex++;
   if(!(index in state))state[index]=index===2?'annual':initial;
   return [state[index],(value:unknown)=>{state[index]=value;}];
  }},
  'next/navigation':{useRouter:()=>({refresh:()=>{refreshes++;}})},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  '@/components/golden/GoldenPage':{goldenInputClassName:''},
  '@/components/p6/P6ReasonField':{P6ReasonField:({onChange}:{onChange:(value:string)=>void})=>{reason=onChange;return null;}},
  '@/components/p6/P6Primitives':{
   P6ActionMenu:({extraItems=[]}:{extraItems:typeof actions})=>{actions=extraItems;return null;},
   P6Button:({children}:React.PropsWithChildren)=>React.createElement('button',null,children),
   P6CoverageNotice:({children,action}:React.PropsWithChildren<{action:React.ReactNode}>)=>React.createElement('section',null,children,action),
   P6Modal:({open,children,onConfirm:confirm}:React.PropsWithChildren<{open:boolean;onConfirm?:typeof onConfirm}>)=>{
    if(!open)return null;
    onConfirm=confirm;
    return React.createElement('section',null,children);
   },
  },
  '@/lib/p6-ui/reason':{validAuditReason},
  '@/lib/admin/currentSubscription':{confirmedAdminPlanChange},
 };
 const content=readFileSync('src/components/admin/AdminSubscriptionActions.tsx','utf8');
 const compiled=ts.transpileModule(content,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const exports:Record<string,unknown>={};
 new Function('require','exports','fetch',compiled)((name:string)=>deps[name]??fallback(name),exports,async (_url:string,init:RequestInit)=>{
  assert.deepEqual(JSON.parse(String(init.body)),command);
  posted++;
  return Response.json(result);
 });
 const Form=exports.AdminSubscriptionActions as React.ComponentType<Record<string,unknown>>;
 return {render:rawRender,show:()=>actions[0]?.onSelect(),draft:()=>{state[2]='annual';reason(command.reason);},
  actionCount:()=>actions.length,confirm:()=>onConfirm,calls:()=>({posted,refreshes})};
}

test('the localized form sends one current contract and stays read-only on a crossed receipt',async()=>{
 assert.equal(confirmedAdminPlanChange(confirmed,expected),true);
 for(const delta of [{tenantId:old},{targetId:next},{verified:false},{result:{...receipt,subscription_id:old}}]){
  assert.equal(confirmedAdminPlanChange({...confirmed,...delta},expected),false);
 }
 const allowed=mountForm('EN',confirmed);
 allowed.render();allowed.show();allowed.render();allowed.draft();allowed.render();
 const submit=allowed.confirm();
 assert.ok(submit);
 await Promise.all([submit(),submit()]);
 assert.match(allowed.render(),/The new current contract was verified/);
 assert.deepEqual(allowed.calls(),{posted:1,refreshes:1});
 const wrong=mountForm('FR',{...confirmed,tenantId:old});
 wrong.render();wrong.show();wrong.render();wrong.draft();wrong.render();
 await wrong.confirm()?.();
 assert.match(wrong.render(),/Relire le registre/);
 assert.doesNotMatch(wrong.render(),/a été relu et confirmé/);
 assert.equal(wrong.confirm(),undefined);
 assert.deepEqual(wrong.calls(),{posted:1,refreshes:0});
 const readOnly=mountForm('EN',confirmed,'tenant_owner');
 readOnly.render();
 assert.equal(readOnly.actionCount(),0);
 assert.deepEqual(readOnly.calls(),{posted:0,refreshes:0});
});
