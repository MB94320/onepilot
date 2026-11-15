import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../../src/lib/supabase/database.types.ts";
import { privacyRequestDetailKey, readPrivacyRequestDetail, readPrivacyRequestHistory, readPrivacyRequestSummary, requestedPrivacyRequestId } from "../../src/lib/profile/privacyRequestDetail.ts";
import { getAccountPrivacyCopy } from "../../src/components/profile/accountPrivacyCopy.ts";
import { canSubmitPrivacyRequest, hasPrivacySubmissionReceipt, organizationPrivacyFromProfileHref, privacyProfileReturnHref, privacySubmissionRequestId, privacyRequestTypes, profilePrivacyOrganizations, selectedPrivacyRequest, validPrivacyReason } from "../../src/lib/profile/privacyRequest.ts";
import {mergeWorkspaceQuery,readWorkspaceQuery} from "../../src/lib/p6-ui/workspaceQuery.ts";
import * as privacyRequest from "../../src/lib/profile/privacyRequest.ts";
import * as privacyDetail from "../../src/lib/profile/privacyRequestDetail.ts";
import * as formatters from "../../src/lib/p6-ui/formatters.ts";

test("privacy request availability is scoped to active membership in the current tenant", () => {
  const now = Date.parse("2026-11-13T10:00:00Z");
  const active = { organization_id: "ASTERIA", status: "active", starts_at: "2026-11-01T00:00:00Z" };
  assert.equal(canSubmitPrivacyRequest("ASTERIA", [active], now), true);
  assert.equal(canSubmitPrivacyRequest("ORION", [active], now), false);
  assert.equal(canSubmitPrivacyRequest("ASTERIA", [], now), false);
  assert.equal(canSubmitPrivacyRequest("ASTERIA", [{ ...active, suspended_at: "2026-11-09T00:00:00Z" }], now), false);
  assert.equal(canSubmitPrivacyRequest("ASTERIA", [{ ...active, revoked_at: "2026-11-09T00:00:00Z" }], now), false);
  assert.equal(canSubmitPrivacyRequest("ASTERIA", [{ ...active, starts_at: "2026-11-14T00:00:00Z" }], now), false);
  assert.equal(canSubmitPrivacyRequest("ASTERIA", [{ ...active, ends_at: "2026-11-13T10:00:00Z" }], now), false);
});

test("privacy request validates the reason and requires a matching audited submission receipt", () => {
  assert.equal(validPrivacyReason("    sept    "), false);
  assert.equal(validPrivacyReason("   reason text   "), true);
  assert.equal(validPrivacyReason("x".repeat(2001)), false);
  const receipt = { request_id: "6b065c1d-c3ba-4954-9c78-29888a21511d", status: "submitted", request_type: "erasure" };
  assert.equal(hasPrivacySubmissionReceipt(receipt, "erasure"), true);
  assert.equal(hasPrivacySubmissionReceipt(receipt, "rectification"), false);
  assert.equal(hasPrivacySubmissionReceipt({ ...receipt, status: "completed" }, "erasure"), false);
  assert.equal(hasPrivacySubmissionReceipt({ ...receipt, request_id: "invalid" }, "erasure"), false);
  assert.equal(hasPrivacySubmissionReceipt(null, "erasure"), false);
});

test("active privacy route preserves the self-service RPC, localized receipts and verified history", () => {
  const route = readFileSync("src/app/[orgId]/(protected)/account/privacy/page.tsx", "utf8");
  const page = readFileSync("src/components/profile/AccountPrivacyPage.tsx", "utf8");
  const fr = getAccountPrivacyCopy("FR");
  const en = getAccountPrivacyCopy("EN");
  assert.deepEqual(Object.keys(fr), Object.keys(en));
  assert.deepEqual(Object.keys(fr.types), privacyRequestTypes);
  assert.deepEqual(Object.keys(en.statuses), Object.keys(fr.statuses));
  assert.equal(en.statuses.in_review, "Under review");
  assert.match(en.submitted, /recorded and audited/);
  assert.match(route, /<AccountPrivacyPage params=\{params\}/);
  assert.match(page, /<P6PageShell composition=/);
  assert.match(page, /const organizationMatchesRoute=Boolean\(organization&&\(organization\.id===orgId\|\|organization\.slug===orgId\)\)/);
  assert.match(page, /const tenantId = organizationMatchesRoute \? organization\?\.id : undefined/);
  assert.match(page, /readPrivacyRequestHistory\(createClient\(\), tenantId, rawUser.id, signal\)/);
  assert.equal(fr.closedWithoutProcessing, "Refusées ou annulées");
  assert.equal(en.closedWithoutProcessing, "Rejected or cancelled");
  assert.doesNotMatch(page, /\.limit\(500\)|query\.data\.partial/);
  assert.match(page, /list_my_applicable_retention_policies/);
  assert.match(page, /submit_account_privacy_request/);
  assert.match(page, /const requestId=privacySubmissionRequestId\(data,requestType\)/);
  assert.match(page, /useP6CanonicalDirtyGuard/);
  assert.doesNotMatch(page, /\.delete\(|error\.message/);
});

function mountPrivacyFixture(){
 const source=readFileSync('src/components/profile/AccountPrivacyPage.tsx','utf8');
 const script=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true},reportDiagnostics:true});
 assert.equal(script.diagnostics?.length,0);
 const fallback=createRequire(import.meta.url);
 const history=[{id:'record-1',status:'submitted',request_type:'rectification',reason:'Synthetic',created_at:'2026-11-01'}];
 const policies=[{data_category:'Synthetic retention rule',legal_basis:'Retention test',retention_months:6,action_after_expiry:'review',status:'active',scope_label:'Plateforme'}];
 const checkedFilters:[string,string][]=[];
 let rpcCalls=0;
 let historyReads=0;
 let rejectRetention=false;
 let rejectHistory=false;
 let detailRead:((signal:AbortSignal)=>Promise<unknown>)|undefined;
 let submitRequest:((payload:unknown)=>Promise<unknown>)|undefined;
 const builder={select:()=>builder,eq:(key:string,value:string)=>{checkedFilters.push([key,value]);return builder;},order:()=>builder,range:()=>builder,
  abortSignal:(signal:AbortSignal)=>{
   assert.ok(signal);
   return Object.assign(Promise.resolve(rejectHistory?{data:null,error:true}:{data:history,count:1}),{maybeSingle:()=>{
    assert.ok(detailRead);return detailRead(signal);
   }});
  }};
 const client={from:(table:string)=>{assert.equal(table,'account_privacy_requests');historyReads++;return builder;},rpc:(procedure:string,payload:unknown)=>{
  if(procedure==='submit_account_privacy_request'){
   assert.ok(submitRequest);
   return submitRequest(payload);
  }
  assert.equal(procedure,'list_my_applicable_retention_policies');rpcCalls++;
  return {abortSignal:async(signal:AbortSignal)=>{assert.ok(signal);return rejectRetention?{data:null,error:true}:{data:policies,error:null};}};
 }};
 const block=({title,subtitle,children,action}:React.PropsWithChildren<{title:string;subtitle?:string;action?:React.ReactNode}>)=>
  React.createElement('section',null,title,subtitle,children,action);
 type Query={queryKey:unknown[];enabled?:boolean;queryFn:(args:{signal:AbortSignal})=>Promise<unknown>};
 type Result={data?:unknown;isSuccess?:boolean;isPending?:boolean;isError?:boolean;isFetching?:boolean;isPlaceholderData?:boolean};
 type Scenario={history?:Result;policies?:Result;organization?:string;loading?:boolean;language?:'FR'|'EN';search?:URLSearchParams;react?:object;route?:string;user?:string;canSubmit?:boolean;retryHistory?:()=>Promise<Result>};
 function render(scenario:Scenario={}){
  const queries:Query[]=[];
  const retry:string[]=[];
  const actions=new Map<string,()=>void>();
  const updates:Record<string,string>[]=[];
  let form:React.ReactElement|null=null;
  const aliases:Record<string,unknown>={
   react:{...React,use:()=>({orgId:scenario.route??'active-route'}),...scenario.react},'next/link':()=>null,'next/navigation':{useSearchParams:()=>scenario.search??new URLSearchParams()},
   '@tanstack/react-query':{useQueryClient:()=>({invalidateQueries:async()=>{}}),useQuery:(query:Query)=>{
    queries.push(query);
    const name=String(query.queryKey[0]);
    const result=name==='account-privacy'?scenario.history:name==='account-retention-policies'?scenario.policies:undefined;
    return {...result,refetch:()=>{retry.push(name);if(name==="account-privacy")return scenario.retryHistory?.();}};
   }},
   '@/components/golden/GoldenPage':{GoldenBlock:block,GoldenFilterBlock:block,GoldenFormSection:block},
   '@/components/golden/GoldenTable':{GoldenTable:({rows,onSelect}:{rows:{id:string}[];onSelect:(row:{id:string})=>void})=>{
    for(const row of rows)actions.set(row.id,()=>onSelect(row));
    return React.createElement('p',null,rows.map(row=>row.id).join(' '));
   }},
   '@/components/p6/P6Primitives':{
    P6PageShell:({composition,children}:React.PropsWithChildren<{composition:Record<string,React.ReactNode>}>)=>React.createElement('main',null,...Object.values(composition),children),
    P6PageHeader:block,P6CoverageNotice:block,P6EntityCard:block,P6CardGrid:block,P6EmptyState:block,P6KpiGrid:block,P6KpiCard:({label,value}:{label:string;value:string})=>React.createElement('p',{'data-kpi':label},value),P6SemanticBadge:block,P6PropertyGrid:block,
    P6Drawer:({children}:React.PropsWithChildren)=>{if(React.isValidElement(children)&&children.type==='form')form=children;return React.createElement('section',null,children);},
    P6Button:({children,onClick,disabled}:React.PropsWithChildren<{onClick?:()=>void;disabled?:boolean}>)=>{
     const label=React.Children.toArray(children).filter(child=>typeof child==='string').join('');
     if(label&&onClick&&!disabled)actions.set(label,onClick);
     return React.createElement('button',null,children);
    },
   },
   '@/components/p6/P6FormFooter':{P6FormFooter:()=>null},
   '@/components/p6/useP6DirtyGuard':{useP6CanonicalDirtyGuard:()=>({})},
   '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>)=>[defaults,(update:Record<string,string>)=>updates.push(update)]},
   '@/components/profile/AccountSectionTabs':()=>null,'@/components/ui/PageHelp':()=>null,
   '@/lib/AuthContext':{useAuth:()=>({rawUser:{id:scenario.user??'user-a'},organization:{id:scenario.organization??'tenant-a',slug:scenario.organization?'foreign-route':'active-route'},
    memberships:scenario.canSubmit?[{organization_id:scenario.organization??'tenant-a',status:'active',starts_at:'2000-01-01T00:00:00Z'}]:[],isLoadingAuth:scenario.loading??false})},
   '@/lib/p6-ui/formatters':formatters,'@/lib/p6-ui/shellCopy':{useShellLanguage:()=>scenario.language??'EN'},
   '@/lib/profile/privacyRequest':privacyRequest,'@/lib/profile/privacyRequestDetail':privacyDetail,'@/lib/supabase/client':{createClient:()=>client},
   './accountPrivacyCopy':{getAccountPrivacyCopy},
  };
  const exported={} as {default:(props:{params:Promise<{orgId:string}>})=>React.ReactElement};
  new Function('require','exports',script.outputText)((id:string)=>aliases[id]??(id.startsWith('@/')?{}:fallback(id)),exported);
  const workspace=exported.default({params:Promise.resolve({orgId:scenario.route??'active-route'})});
  const html=renderToStaticMarkup(workspace);
  return {html,queries,retry,actions,updates,workspaceKey:workspace.key,form:form as React.ReactElement|null};
 }
 return {render,history,policies,checkedFilters,rejectHistory:()=>{rejectHistory=true;},rejectRetention:()=>{rejectRetention=true;},
  setDetailRead:(reading:(signal:AbortSignal)=>Promise<unknown>)=>{detailRead=reading;},setSubmitRequest:(submit:(payload:unknown)=>Promise<unknown>)=>{submitRequest=submit;},readCounts:()=>({rpcCalls,historyReads})};
}

test('retention policies load and recover independently from the signed-in tenant history',async()=>{
 const {render,history,policies,checkedFilters,rejectHistory,rejectRetention,readCounts}=mountPrivacyFixture();
 const failedHistory=render({history:{isError:true},policies:{isSuccess:true,data:policies}});
 assert.match(failedHistory.html,/History unavailable/);
 assert.match(failedHistory.html,/Synthetic retention rule/);
 const [historyQuery,policyQuery]=failedHistory.queries;
 assert.deepEqual(historyQuery.queryKey,['account-privacy','tenant-a','user-a']);
 assert.deepEqual(policyQuery.queryKey,['account-retention-policies','tenant-a','user-a']);
 assert.ok(historyQuery.enabled&&policyQuery.enabled);
 const signal=new AbortController().signal;
 rejectHistory();
 await assert.rejects(historyQuery.queryFn({signal}),/PRIVACY_HISTORY_UNAVAILABLE/);
 assert.equal(readCounts().rpcCalls,0);
 assert.deepEqual(checkedFilters,[['organization_id','tenant-a'],['user_id','user-a']]);
 assert.deepEqual(await policyQuery.queryFn({signal}),policies);
 rejectRetention();
 await assert.rejects(policyQuery.queryFn({signal}),/PRIVACY_RETENTION_UNAVAILABLE/);
 assert.equal(readCounts().historyReads,1);
 const failedPolicies=render({history:{isSuccess:true,data:history},policies:{isError:true,data:policies},language:'FR'});
 assert.match(failedPolicies.html,/record-1/);
 assert.match(failedPolicies.html,/Politiques de conservation indisponibles/);
 assert.doesNotMatch(failedPolicies.html,/Synthetic retention rule/);
 const retry=failedPolicies.actions.get('Relire les politiques');
 assert.ok(retry);
 retry();
 assert.deepEqual(failedPolicies.retry,['account-retention-policies']);
 const foreign=render({organization:'tenant-b',history:{isSuccess:true,data:history},policies:{isSuccess:true,data:policies}});
 assert.doesNotMatch(foreign.html,/record-1|Synthetic retention rule/);
 assert.equal(foreign.queries[0].enabled,false);
 assert.equal(foreign.queries[1].enabled,false);
 const stale=render({history:{isSuccess:true,isPlaceholderData:true,data:history},policies:{isSuccess:true,isPlaceholderData:true,data:policies}});
 assert.doesNotMatch(stale.html,/record-1|Synthetic retention rule/);
 assert.match(stale.html,/Reading retention policies/);
});

test('privacy counters distinguish the complete history, a true zero and an unavailable history',()=>{
 const {render,history}=mountPrivacyFixture();
 const rows=[...history,...['in_review','approved','completed','rejected','cancelled'].map((status,index)=>({...history[0],id:String(index),status}))];
 const complete=render({history:{isSuccess:true,data:rows}}).html;
 assert.match(complete,/<p data-kpi="Requests">6<\/p>/);
 assert.match(complete,/<p data-kpi="In progress">3<\/p>/);
 assert.match(complete,/<p data-kpi="Completed">1<\/p>/);
 assert.match(complete,/<p data-kpi="Rejected or cancelled">2<\/p>/);
 const empty=render({history:{isSuccess:true,data:[]},language:'FR'}).html;
 assert.match(empty,/<p data-kpi="Demandes">0<\/p>/);
 assert.match(empty,/<p data-kpi="Refusées ou annulées">0<\/p>/);
 const unavailable=render({history:{isError:true,data:rows}}).html;
 assert.match(unavailable,/History unavailable/);
 assert.doesNotMatch(unavailable,/data-kpi=|record-1/);
});

test('a delayed receipt read never replaces a newer history selection, return or unmount',async()=>{
 const {render,history,checkedFilters,setDetailRead}=mountPrivacyFixture();
 const id='6b065c1d-c3ba-4954-9c78-29888a21511d';
 const states:unknown[]=[];
 const refs:{current:unknown}[]=[];
 const effects:{dependencies:unknown[];clean:()=>void}[]=[];
 let stateIndex=0;
 let refIndex=0;
 let effectIndex=0;
 const receipt={requestId:id,tenantId:'tenant-a',userId:'user-a'};
 const page=(search?:URLSearchParams)=>{
  stateIndex=0;refIndex=0;effectIndex=0;
  return render({history:{isSuccess:true,data:history},search,react:{
   useState:(initial:unknown)=>{const i=stateIndex++;if(!(i in states))states[i]=i===4?receipt:initial;
    return [states[i],(next:unknown)=>{states[i]=typeof next==='function'?next(states[i]):next;}];},
   useRef:(current:unknown)=>{const i=refIndex++;return refs[i]??(refs[i]={current});},
   useLayoutEffect:(effect:()=>()=>void,dependencies:unknown[])=>{
    const i=effectIndex++;
    if(effects[i]&&effects[i].dependencies.every((value,index)=>value===dependencies[index]))return;
    effects[i]?.clean();effects[i]={dependencies,clean:effect()};
   },
  }});
 };
 let reads=0;
 let signal:AbortSignal|undefined;
 let respond:(value:unknown)=>void=()=>assert.fail('No pending request');
 setDetailRead(current=>{
  reads++;
  signal=current;
  return new Promise(resolve=>{respond=resolve;});
 });
 const settle=()=>new Promise<void>(resolve=>setImmediate(resolve));
 const start=page();
 const follow=start.actions.get('Track this request');
 assert.ok(follow);
 follow();follow();
 assert.equal(reads,1);
 assert.deepEqual(checkedFilters,[['organization_id','tenant-a'],['user_id','user-a'],['id',id]]);
 const choose=start.actions.get('record-1');
 assert.ok(choose);
 choose();
 assert.equal(signal?.aborted,true);
 respond({data:{id,organization_id:'tenant-a',user_id:'user-a'},error:null});
 await settle();
 assert.deepEqual(start.updates,[{privacyRequest:'record-1'}]);

 const retryPage=page(new URLSearchParams('privacyRequest=record-1'));
 retryPage.actions.get('Track this request')?.();
 respond({data:null,error:{code:'42501'}});
 await settle();
 assert.deepEqual(retryPage.updates,[]);
 const failed=page(new URLSearchParams('privacyRequest=record-1'));
 assert.match(failed.html,/The receipt is confirmed/);
 const retryFollow=failed.actions.get('Track this request');
 assert.ok(retryFollow);
 retryFollow();
 respond({data:{id,organization_id:'tenant-a',user_id:'user-a'},error:null});
 await settle();
 assert.deepEqual(failed.updates,[{privacyRequest:id}]);

 const returning=page(new URLSearchParams('privacyRequest='+id));
 returning.actions.get('Track this request')?.();
 page();
 assert.equal(signal?.aborted,true);
 respond({data:{id,organization_id:'tenant-a',user_id:'user-a'},error:null});
 await settle();
 assert.deepEqual(returning.updates,[]);
 const leaving=page();
 leaving.actions.get('Track this request')?.();
 for(const effect of effects)effect.clean();
 assert.equal(signal?.aborted,true);
 respond({data:{id,organization_id:'tenant-a',user_id:'user-a'},error:null});
 await settle();
 assert.deepEqual(leaving.updates,[]);
});

test('privacy drafts keep their confirmed scope and survive a same-scope submission failure for editing or retry',async()=>{
 const {render,setSubmitRequest}=mountPrivacyFixture();
 const refusal={data:null,error:{code:'42501'}};
 const id='6b065c1d-c3ba-4954-9c78-29888a21511d';
 const writes:unknown[]=[];
 let result:unknown=refusal;
 setSubmitRequest(async payload=>{writes.push(payload);return result;});
 const def={canSubmit:true};
 const initial=render(def);
 assert.ok(initial.workspaceKey);
 for(const scenario of [{user:'user-b'},{route:'another-organization'},{organization:'tenant-b'},{loading:true}]){
  assert.notEqual(render({...def,...scenario}).workspaceKey,initial.workspaceKey);
 }
 const phrase='Please correct my recorded contact information.';
 const states:unknown[]=['rectification','short'];
 const refs:{current:unknown}[]=[];
 function draft(){
  let stateIndex=0,refIndex=0;
  return render({...def,react:{
   useState:(value:unknown)=>{const i=stateIndex++;if(!(i in states))states[i]=value;return [states[i],(next:unknown)=>{states[i]=typeof next==='function'?next(states[i]):next;}];},
   useRef:(current:unknown)=>{const i=refIndex++;return refs[i]??(refs[i]={current});},
   useLayoutEffect:(effect:()=>void)=>effect(),
  }});
 }
 async function submitForm(){
  const view=draft();
  assert.equal(view.workspaceKey,initial.workspaceKey);
  assert.ok(view.form);
  const {onSubmit}=view.form.props as {onSubmit:(event:{preventDefault:()=>void})=>Promise<void>};
  await onSubmit({preventDefault:()=>{}});
 }
 await submitForm();
 assert.deepEqual(writes,[]);
 states[1]=phrase;
 await submitForm();
 assert.ok(draft().html.includes(getAccountPrivacyCopy('EN').denied));
 assert.ok(draft().html.includes(phrase));
 assert.deepEqual(writes,[{p_organization_id:'tenant-a',p_request_type:'rectification',p_reason:phrase}]);
 result={data:{request_id:id,status:'submitted',request_type:'rectification'},error:null};
 await submitForm();
 assert.equal(writes.length,2);
 assert.equal(draft().form,null);
 assert.match(draft().html,/recorded and audited/);
 assert.equal(render({...def,route:'foreign-route',organization:'tenant-b'}).form,null);
});

test("a submission receipt links the exact request only after a successful scoped read",()=>{
 const receipt={request_id:'6B065C1D-C3BA-4954-9C78-29888A21511D',status:'submitted',request_type:'rectification'};
 assert.equal(privacySubmissionRequestId(receipt,'rectification'),receipt.request_id.toLowerCase());
 assert.equal(privacySubmissionRequestId(receipt,'export'),null);
 const page=readFileSync('src/components/profile/AccountPrivacyPage.tsx','utf8');
 assert.match(page,/visibleReceipt=!isLoadingAuth&&receipt\?\.tenantId===tenantId&&receipt\?\.userId===rawUser\?\.id/);
 assert.match(page,/readPrivacyRequestDetail\(createClient\(\),visibleReceipt\.tenantId,visibleReceipt\.userId,visibleReceipt\.requestId,controller\.signal\)[\s\S]*?if\(controller\.signal\.aborted\|\|receiptScope\.current!==scopeKey\)return;/);
 assert.match(page,/updateScope\(\{privacyRequest:visibleReceipt\.requestId\}\)/);
 assert.equal(getAccountPrivacyCopy('EN').follow,'Track this request');
 assert.equal(getAccountPrivacyCopy('FR').follow,'Suivre cette demande');
});

test("history details restore only a request present in the signed-in account history",()=>{
  const row={id:'6b065c1d-c3ba-4954-9c78-29888a21511d',reason:'Private request text'};
  const defaults={privacyStatus:'',privacyRequest:''};
  const open=new URLSearchParams(mergeWorkspaceQuery(new URLSearchParams('privacyStatus=submitted'),defaults,{privacyRequest:row.id}));
  assert.equal(open.has('reason'),false);
  assert.equal(selectedPrivacyRequest(readWorkspaceQuery(open,defaults).privacyRequest,[row]),row);
  assert.equal(selectedPrivacyRequest(row.id.toUpperCase(),[row]),row);
  assert.equal(selectedPrivacyRequest(row.id,[]),null);
  assert.equal(selectedPrivacyRequest(row.id,[row,row]),null);
  assert.equal(selectedPrivacyRequest('malformed',[row]),null);
  const closed=new URLSearchParams(mergeWorkspaceQuery(open,defaults,{privacyRequest:''}));
  assert.equal(closed.get('privacyStatus'),'submitted');
  assert.equal(closed.has('privacyRequest'),false);
  const page=readFileSync('src/components/profile/AccountPrivacyPage.tsx','utf8');
  assert.match(page,/requestedPrivacyRequestId\(requestSelections\)/);
  assert.match(page,/tenantId&&userId&&!isLoadingAuth&&requestedId&&detail\.isSuccess&&!detail\.isFetching&&!detail\.isPlaceholderData\s*\?detail\.data:null/);
  assert.match(page,/onSelect=\{row=>selectRequest\(row\.id\)\}/);
  assert.match(page,/selected\.reason\|\|copy\.unknown/);
});

test('privacy history joins all exact same-account pages and refuses drift, duplicates or foreign rows',async()=>{
 const tenant='a5700000-0000-4000-8000-000000000001';
 const user='a5e00000-0000-4000-8000-000000000001';
 const rows=Array.from({length:501},(_,index)=>({id:'f6000000-0000-4000-8000-'+String(index+1).padStart(12,'0'),
  organization_id:tenant,user_id:user,request_type:'rectification',status:'submitted',reason:'Synthetic',
  created_at:'2026-02-01',updated_at:'2026-02-01',handled_at:null}));
 const requestedOffsets:number[]=[];
 let variant:'complete'|'drift'|'duplicate'|'foreign'|'otherAccount'|'missing'|'empty'='complete';
 const client=createClient<Database>('http://supabase.invalid','synthetic',{auth:{persistSession:false,autoRefreshToken:false},
  global:{fetch:async input=>{
   const url=new URL(String(input));
   assert.equal(url.pathname,'/rest/v1/account_privacy_requests');
   assert.equal(url.searchParams.get('organization_id'),'eq.'+tenant);
   assert.equal(url.searchParams.get('user_id'),'eq.'+user);
   assert.equal(url.searchParams.get('order'),'created_at.desc,id.asc');
   const from=Number(url.searchParams.get('offset'));
   requestedOffsets.push(from);
   if(variant==='empty')return Response.json([],{headers:{'content-range':'*/0'}});
   if(from===0)return Response.json(rows.slice(0,500),{headers:{'content-range':'0-499/501'}});
   const last=rows[500];
   const tail=variant==='missing'?[]:[variant==='duplicate'?rows[0]:variant==='foreign'?{...last,organization_id:user}
     :variant==='otherAccount'?{...last,user_id:tenant}:last];
   return Response.json(tail,{headers:{'content-range':variant==='drift'?'500-500/502':'500-500/501'}});
  }},
 });
 const load=()=>readPrivacyRequestHistory(client,tenant,user,new AbortController().signal);
 const history=await load();
 assert.equal(history.length,501);
 assert.equal(history[500].id,rows[500].id);
 assert.deepEqual(requestedOffsets,[0,500]);
 for(const failure of ['missing','drift','duplicate','foreign','otherAccount'] as const){
  variant=failure;
  await assert.rejects(load(),/^Error: PRIVACY_HISTORY_UNAVAILABLE$/);
 }
 variant='empty';
 assert.deepEqual(await load(),[]);
});

test("a request outside the loaded register opens by exact account and tenant after reload",async()=>{
 const id='6b065c1d-c3ba-4954-9c78-29888a21511d';
 const tenant='a5700000-0000-4000-8000-000000000001';
 const user='a5e00000-0000-4000-8000-000000000001';
 const row={id,organization_id:tenant,user_id:user,request_type:'rectification',status:'submitted',reason:'Synthetic request',created_at:'2026-02-01',updated_at:'2026-02-01',handled_at:null};
 const calls:URL[]=[];
 let nextRows:unknown[]=[row];
 let failed=false;
 let refused=false;
 const signal=new AbortController().signal;
 const client=createClient<Database>('http://supabase.invalid','synthetic',{
  auth:{persistSession:false,autoRefreshToken:false},
  global:{fetch:async (input,init)=>{
   const url=new URL(String(input));
   calls.push(url);
   assert.equal(init?.signal,signal);
   if(refused)return Response.json({code:'42501',message:'refused'},{status:403});
   if(failed)return Response.json({code:'PGRST000',message:'backend detail'},{status:500});
   return Response.json(nextRows);
  }},
 });
 const load=(orgId=tenant,userId=user,requestId=id)=>readPrivacyRequestDetail(client,orgId,userId,requestId,signal);
 const reload=new URLSearchParams('privacyStatus=submitted&privacyRequest='+id.toUpperCase());
 assert.equal(requestedPrivacyRequestId(reload.getAll('privacyRequest')),id);
 assert.equal(requestedPrivacyRequestId([id,id]),null);
 assert.equal(requestedPrivacyRequestId(['invalid']),null);
 assert.equal(selectedPrivacyRequest(id,[]),null);
 assert.deepEqual(await load(),row);
 assert.equal(calls[0].pathname,'/rest/v1/account_privacy_requests');
 for(const [key,value] of [['organization_id',tenant],['user_id',user],['id',id]])assert.equal(calls[0].searchParams.get(key),'eq.'+value);
 assert.equal(calls[0].searchParams.has('limit'),false);
 assert.notDeepEqual(privacyRequestDetailKey(tenant,user,id),privacyRequestDetailKey(tenant,'other',id));
 assert.notDeepEqual(privacyRequestDetailKey(tenant,user,id),privacyRequestDetailKey('other',user,id));
 assert.equal(await load(tenant,user,'invalid'),null);
 assert.equal(calls.length,1);
 nextRows=[];
 assert.equal(await load(),null);
 for(const mismatched of [{id:tenant},{organization_id:user},{user_id:tenant}]){
  nextRows=[{...row,...mismatched}];
  assert.equal(await load(),null);
 }
 refused=true;
 assert.equal(await load(),null);
 refused=false;
 failed=true;
 await assert.rejects(load(),/^Error: PRIVACY_DETAIL_UNAVAILABLE$/);
});

test('Profile reopens an older exact privacy request with a fresh read and no private reason',async()=>{
 const id='6b065c1d-c3ba-4954-9c78-29888a21511d',tenant='a5700000-0000-4000-8000-000000000001',user='a5e00000-0000-4000-8000-000000000001';
 const summary={id,organization_id:tenant,request_type:'rectification',status:'completed',created_at:'2026-02-01'};
 let result={...summary,user_id:user,reason:'Synthetic private reason that is not in the Profile view'};
 const client=createClient<Database>('http://supabase.invalid','synthetic',{auth:{persistSession:false,autoRefreshToken:false},
  global:{fetch:async input=>{
   const url=new URL(String(input));
   assert.equal(url.searchParams.get('select'),'id,organization_id,user_id,request_type,status,created_at');
   for(const [key,value] of [['user_id',user],['organization_id',tenant],['id',id]])assert.equal(url.searchParams.get(key),'eq.'+value);
   return Response.json([result]);
  }},
 });
 const load=()=>readPrivacyRequestSummary(client,tenant,user,id,new AbortController().signal);
 assert.deepEqual(await load(),summary);
 result={...result,user_id:tenant};
 assert.equal(await load(),null);
 result={...result,user_id:user,organization_id:user};
 assert.equal(await load(),null);
 const source=readFileSync('src/components/profile/ProfilePrivacyHistory.tsx','utf8');
 const script=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true},reportDiagnostics:true});
 assert.equal(script.diagnostics?.length,0);
 const fallback=createRequire(import.meta.url);
 const link=new URL(privacyProfileReturnHref(['profile'],id,tenant)!,'https://example.invalid');
 const model={privacy:[],unavailable:['Demandes de confidentialité'],organizations:[{id:tenant,name:'Synthetic organization',status:'active'}]};
 const section=({title,children}:React.PropsWithChildren<{title:string}>)=>React.createElement('section',null,title,children);
 const render=(params:URLSearchParams,query:{data?:typeof summary|null;isSuccess?:boolean;isFetching?:boolean},language='EN')=>{
  let enabled:unknown;
  const deps:Record<string,unknown>={
   'next/navigation':{useSearchParams:()=>params},
   'next/link':({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children),
   '@tanstack/react-query':{useQuery:(config:{enabled:boolean})=>{enabled=config.enabled;return query;}},
   '@/components/golden/GoldenPage':{GoldenBlock:section,goldenSecondaryButtonClassName:''},
   '@/components/p6/P6DataTable':{P6DataTable:()=>null},
   '@/components/p6/P6Primitives':{P6CoverageNotice:section,P6Drawer:section,P6SemanticBadge:({label}:{label:string})=>React.createElement('span',null,label),P6Button:section},
   '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:()=>[{},()=>{}]},
   '@/lib/AuthContext':{useAuth:()=>({rawUser:{id:user},memberships:[],isLoadingAuth:false})},
   '@/lib/p6-ui/formatters':formatters,'@/lib/profile/privacyRequest':privacyRequest,'@/lib/profile/privacyRequestDetail':privacyDetail,
   '@/lib/supabase/client':{createClient:()=>client},'./accountPrivacyCopy':{getAccountPrivacyCopy},
  };
  const exports={} as {ProfilePrivacyHistory:React.ComponentType<{model:typeof model;language:string}>};
  new Function('require','exports',script.outputText)((name:string)=>deps[name]??fallback(name),exports);
  const html=renderToStaticMarkup(React.createElement(exports.ProfilePrivacyHistory,{model,language}));
  return {enabled,html};
 };
 const reopened=render(link.searchParams,{isSuccess:true,data:summary});
 assert.equal(reopened.enabled,true);
 assert.match(reopened.html,/History unavailable[\s\S]+Request details[\s\S]+Completed[\s\S]+Open in the organization/);
 assert.doesNotMatch(reopened.html,/Synthetic private reason/);
 const refreshing=render(link.searchParams,{isSuccess:true,isFetching:true,data:summary},'FR');
 assert.match(refreshing.html,/Lecture de la demande/);
 assert.doesNotMatch(refreshing.html,/Détail de la demande|Ouvrir dans l’organisation/);
 const ambiguous=new URLSearchParams(link.searchParams);
 ambiguous.append('profile_privacy_organization',tenant);
 const rejected=render(ambiguous,{isSuccess:true,data:summary});
 assert.equal(rejected.enabled,false);
 assert.match(rejected.html,/Request unavailable/);
 assert.doesNotMatch(rejected.html,/Request details|Open in the organization/);
});

test('the Profile-wide history distinguishes read failures and restores the selected request without changing filters',()=>{
 const id='6b065c1d-c3ba-4954-9c78-29888a21511d';
 const defaults={profile_privacy_request:''};
 const initial=new URLSearchParams('profile_section=privacy&table.profile-privacy.search=submitted');
 const loaded=new URLSearchParams(mergeWorkspaceQuery(initial,defaults,{profile_privacy_request:id}));
 const row={id,request_type:'rectification',status:'submitted'};
 const selection=loaded.getAll('profile_privacy_request');
 assert.deepEqual(selection,[id]);
 assert.equal(selectedPrivacyRequest(selection[0],[row]),row);
 assert.equal(selectedPrivacyRequest(selection[0],[]),null);
 const closed=new URLSearchParams(mergeWorkspaceQuery(loaded,defaults,{profile_privacy_request:''}));
 assert.equal(closed.has('profile_privacy_request'),false);
 assert.equal(closed.get('profile_section'),'privacy');
 assert.equal(closed.get('table.profile-privacy.search'),'submitted');
 const workspace=readFileSync('src/components/profile/ProfileWorkspace.tsx','utf8');
 const history=readFileSync('src/components/profile/ProfilePrivacyHistory.tsx','utf8');
 assert.match(workspace,/section==='privacy'&&<ProfilePrivacyHistory model=\{model\} language=\{language\}/);
 assert.match(history,/selectedPrivacyRequest\(id,model\.privacy\)\):null/);
 assert.match(history,/model\.unavailable\.includes\('Demandes de confidentialité'\)\?<P6CoverageNotice/);
 assert.match(history,/formatP6DateTime\(value,\{locale,fallback:copy\.unknown\}\)/);
 assert.match(history,/model\.organizations\.find\(row=>row\.id===selected\.organization_id\)/);
 assert.match(history,/organization\?\.status==='active'\?organizationPrivacyFromProfileHref\(organization\.id,selected\.id\)/);
 assert.match(getAccountPrivacyCopy('FR').profile.coverage,/50 demandes les plus récentes/);
 assert.match(getAccountPrivacyCopy('EN').profile.coverage,/50 most recent requests/);
});

test('a first privacy request can be prepared from Profile only in a loaded organization with an active membership',()=>{
 const a={id:'a1111111-1111-4111-8111-111111111111',name:'A'};
 const b={id:'b1111111-1111-4111-8111-111111111111',name:'B'};
 const c={id:'c1111111-1111-4111-8111-111111111111',name:'C'};
 const now=Date.parse('2026-11-14');
 const active={status:'active',starts_at:'2026-11-01'};
 assert.deepEqual(profilePrivacyOrganizations([a,b],[{...active,organization_id:a.id},{...active,organization_id:b.id,ends_at:'2026-11-14'},{...active,organization_id:c.id}],now),[a]);
 assert.deepEqual(profilePrivacyOrganizations([a],[],now),[]);
 assert.equal(organizationPrivacyFromProfileHref('../other'),null);
 assert.equal(organizationPrivacyFromProfileHref(a.id),`/${a.id}/account/privacy?privacyOrigin=profile#privacy-rights`);
 assert.equal(organizationPrivacyFromProfileHref(a.id,b.id),`/${a.id}/account/privacy?privacyOrigin=profile&privacyRequest=${b.id}`);
 assert.equal(privacyProfileReturnHref(['profile']),'/profile?profile_section=privacy');
 assert.equal(privacyProfileReturnHref(['profile'],b.id.toUpperCase()),`/profile?profile_section=privacy&profile_privacy_request=${b.id}`);
 const exactReturn=privacyProfileReturnHref(['profile'],b.id,a.id);
 assert.equal(exactReturn,`/profile?profile_section=privacy&profile_privacy_request=${b.id}&profile_privacy_organization=${a.id}`);
 const closed=new URLSearchParams(mergeWorkspaceQuery(new URLSearchParams(exactReturn?.split('?')[1]),
  {profile_privacy_request:'',profile_privacy_organization:''},{profile_privacy_request:'',profile_privacy_organization:''}));
 assert.equal(closed.toString(),'profile_section=privacy');
 assert.equal(privacyProfileReturnHref(['profile'],'foreign'),'/profile?profile_section=privacy');
 assert.equal(privacyProfileReturnHref(['profile','profile']),null);
 assert.equal(privacyProfileReturnHref(['https://external.invalid']),null);
 const profile=readFileSync('src/components/profile/ProfilePrivacyHistory.tsx','utf8');
 const account=readFileSync('src/components/profile/AccountPrivacyPage.tsx','utf8');
 assert.match(profile,/profilePrivacyOrganizations\(model\.organizations,memberships\)/);
 assert.match(profile,/organizationPrivacyFromProfileHref\(tenant\.id\)/);
 assert.match(account,/id="privacy-rights"/);
 assert.match(account,/privacyProfileReturnHref\(searchParams\.getAll\('privacyOrigin'\),selected\?\.id,selected\?\.organization_id\)/);
 assert.match(account,/profileReturnHref&&<Link prefetch=\{false\}/);
 assert.match(account,/useP6CanonicalDirtyGuard\(Boolean\(requestType && reason\), pending\)/);
 assert.equal(getAccountPrivacyCopy('EN').profile.back,'Back to profile privacy');
 assert.equal(getAccountPrivacyCopy('FR').profile.prepare,'Préparer une demande');
});


test("a lost submission receipt supports only a scoped history read and never invents an audited receipt", async () => {
  const {render,setSubmitRequest}=mountPrivacyFixture();
  const tenant="tenant-a", user="user-a";
  const before="6b065c1d-c3ba-4954-9c78-29888a21511d", match="46065c1d-c3ba-4954-9c78-29888a21511d";
  const reason="Please correct the recorded contact details.";
  const row={id:before,organization_id:tenant,user_id:user,request_type:"rectification",reason,
    status:"submitted",created_at:"2026-11-15T08:00:00Z",updated_at:"2026-11-15T08:00:00Z",handled_at:null};
  const matching={...row,id:match};
  let writes=0, reads=0;
  let refreshed:unknown=[row,{...matching,organization_id:"tenant-b"}];
  setSubmitRequest(async payload=>{
    assert.deepEqual(payload,{p_organization_id:tenant,p_request_type:"rectification",p_reason:reason});
    writes++;
    throw Error("Synthetic connection failure after dispatch");
  });
  const states:unknown[]=["rectification",reason], refs:{current:unknown}[]=[];
  function page(){
    let si=0, ri=0;
    return render({canSubmit:true,history:{isSuccess:true,data:[row]},retryHistory:async()=>{
      reads++;
      return {isSuccess:true,data:refreshed};
    },react:{
      useState:(value:unknown)=>{const i=si++;if(!(i in states))states[i]=value;return [states[i],(next:unknown)=>{states[i]=typeof next==="function"?next(states[i]):next;}];},
      useRef:(current:unknown)=>{const i=ri++;return refs[i]??(refs[i]={current});},
      useLayoutEffect:(effect:()=>void)=>effect(),
    }});
  }
  async function submit(){
    const view=page();
    assert.ok(view.form);
    await (view.form.props as {onSubmit:(event:{preventDefault:()=>void})=>Promise<void>}).onSubmit({preventDefault:()=>{}});
  }
  const copy=getAccountPrivacyCopy("EN");
  await submit();
  assert.equal(writes,1);
  assert.match(page().html,/submission could not be confirmed/i);
  assert.equal(page().actions.has(copy.checkSubmission),true);
  await submit();
  assert.equal(writes,1);
  const absent=page();
  await absent.actions.get(copy.checkSubmission)?.();
  assert.equal(reads,1);
  assert.deepEqual(absent.updates,[]);
  assert.match(page().html,/remains unconfirmed/i);

  refreshed=[row,matching];
  const present=page();
  await present.actions.get(copy.checkSubmission)?.();
  assert.deepEqual(present.updates,[{privacyRequest:match}]);
  assert.equal(page().form,null);
  assert.doesNotMatch(page().html,/recorded and audited/i);
  assert.equal(writes,1);
  assert.equal(reads,2);
});

test("submission identification requires a unique new scoped candidate and a known baseline", () => {
  const base={tenantId:"tenant",userId:"user",requestType:"erasure" as const,reason:"Synthetic erasure request"};
  const recalled="6b065c1d-c3ba-4954-9c78-29888a21511d", actual="46065c1d-c3ba-4954-9c78-29888a21511d";
  const row={id:actual, organization_id:"tenant",user_id:"user",request_type:"erasure",reason:base.reason};
  const attempt={...base,priorIds:new Set([recalled])};
  assert.equal(privacyRequest.privacySubmissionCandidate(attempt,[{...row,id:recalled},row]),actual);
  assert.equal(privacyRequest.privacySubmissionCandidate({...attempt,priorIds:null},[row]),null);
  assert.equal(privacyRequest.privacySubmissionCandidate(attempt,[row,{...row,id:"86065c1d-c3ba-4954-9c78-29888a21511d"}]),null);
  assert.equal(privacyRequest.privacySubmissionCandidate(attempt,[{...row,organization_id:"another"},{...row,user_id:"another"},{...row,reason:"different"}]),null);
});
