import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as register from '../../src/lib/finance/billingDocumentRegister.ts';
import * as receipts from '../../src/lib/finance/billingBlAcceptance.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {billingDocumentUnits} from '../../src/lib/finance/billingDocumentDraft.ts';

const id='10000000-0000-0000-0000-000000000091';
const actor='10000000-0000-0000-0000-000000000011';
const tenant='10000000-0000-0000-0000-000000000001';
const reference='BL-2026-001';
const receipt={id,version:3};
const issueKey=['finance-billing-issue',actor,tenant,'bl',id,3];
const componentPath='src/components/finance/FinanceBillingIssueAction.tsx';
const compiled=ts.transpileModule(readFileSync(componentPath,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
}).outputText;
type IssueComponent=typeof import('../../src/components/finance/FinanceBillingIssueAction').default;
type MutationOptions={
 mutationKey:unknown[];retry:boolean;onMutate:()=>Promise<void>;mutationFn:()=>Promise<string>;
 onSuccess:(value:string)=>Promise<void>;onSettled:(value?:string,error?:unknown)=>Promise<void>;
};

function mount(mode:'ok'|'wrong-version'|'network'|'status-unavailable'='ok',kind:'bl'|'bdf'='bl') {
 const trace:unknown[][]=[];
 const buttons=new Map<React.ReactNode,()=>Promise<void>>();
 let settled:Promise<void>|undefined;
 let mutationOptions:MutationOptions|undefined;
 const queryClient={
  cancelQueries:async(args:unknown)=>{trace.push(['cancel',args]);},
  invalidateQueries:async(args:unknown)=>{trace.push(['invalidate',args]);},
  setQueryData:(key:unknown,value:unknown)=>{trace.push(['issued',key,value]);},
 };
 const rpc=async(name:string,args:unknown)=>{
  trace.push(['rpc',name,args]);
  if(mode==='network') throw new Error('network');
  return {data:{...receipt,version:mode==='wrong-version'?2:receipt.version,reference:kind==='bl'?reference:'BFA-2026-001'},error:null};
 };
 let stateHook=0;
 const loaded:Record<string,unknown>={
  react:{useRef:()=>({current:false}),useState:(value:unknown)=>[
   stateHook++===0?true:kind==='bdf'&&typeof value==='object'&&value!==null?{0:{blReference:reference,blLineNumber:1}}:value,()=>{},
  ]},
  '@tanstack/react-query':{
   useQueryClient:()=>queryClient,
   useMutation:(options:MutationOptions)=>{
    mutationOptions=options;
    return {isPending:false,isError:false,mutateAsync:()=>{
     const run=async()=>{
      await options.onMutate();
      try {
       const result=await options.mutationFn();
       await options.onSuccess(result);
       await options.onSettled(result);
      } catch(error) {
       await options.onSettled(undefined,error);
       throw error;
      }
     };
     settled=run();
     return settled;
    }};
   },
  },
  '@/components/p6/P6Primitives':{P6Button:({children,onClick,disabled}:{
   children:React.ReactNode;onClick:()=>Promise<void>;disabled?:boolean;
  })=>{
   if(!disabled) buttons.set(children,onClick);
   return React.createElement('button',{disabled},children);
  }},
  '@/lib/AuthContext':{useAuth:()=>({rawUser:{id:actor}})},
  '@/lib/finance/billingBlAcceptance':receipts,
  '@/lib/finance/billingDocumentRegister':register,
  '@/lib/supabase/client':{createClient:()=>({rpc})},
 };
 const fallback=createRequire(import.meta.url);
 const exported:{default?:IssueComponent}={};
 new Function('require','exports',compiled)((name:string)=>loaded[name]??(name.startsWith('.')||name.startsWith('@/')?{}:fallback(name)),exported);
 assert.ok(exported.default);
 const status={data:mode==='status-unavailable'?null:{canIssue:true,reference:null},isError:false,
  isFetching:false,isIssuing:false,refetch:()=>{trace.push(['read']);},
 } as Parameters<IssueComponent>[0]['status'];
 const html=renderToStaticMarkup(React.createElement(exported.default,{organizationId:tenant,receipt,language:'FR',kind,disabled:false,currency:'EUR',
  lines:kind==='bdf'?[{description:'Ligne allouée',unit:'unit',quantity:'1',unitPriceExcludingTax:'10'}]:[],status}));
 return {html,trace,buttons,mutation:()=>mutationOptions,settled:()=>settled};
}

test('ignores a synchronous double confirmation and shares the validated immutable receipt with the draft',async()=>{
 const state=mount();
 const confirm=state.buttons.get('Confirmer l’émission');
 assert.ok(confirm);
 confirm();confirm();
 await state.settled();
 assert.equal(state.mutation()?.retry,false);
 assert.deepEqual(state.mutation()?.mutationKey,issueKey);
 assert.deepEqual(state.trace,[
  ['cancel',{queryKey:issueKey,exact:true}],
  ['rpc','p6one_billing_document_issue_bl',{p_tenant:tenant,p_id:id,p_expected_version:3}],
  ['cancel',{queryKey:issueKey,exact:true}],
  ['issued',issueKey,{canIssue:false,reference}],
  ['invalidate',{queryKey:['finance-billing-register',actor,tenant,'bl']}],
 ]);
});

test('confirms the BdF allocation once and refreshes the accepted BL balance separately',async()=>{
 const state=mount('ok','bdf');
 const confirm=state.buttons.get('Confirmer l’émission');
 assert.ok(confirm);
 confirm();
 await state.settled();
 const bdfKey=['finance-billing-issue',actor,tenant,'bdf',id,3];
 assert.deepEqual(state.trace,[
  ['cancel',{queryKey:bdfKey,exact:true}],
  ['rpc','p6one_billing_document_issue_bdf',{p_tenant:tenant,p_id:id,p_expected_version:3,p_allocations:[{blReference:reference,blLineNumber:1}]}],
  ['cancel',{queryKey:bdfKey,exact:true}],
  ['issued',bdfKey,{canIssue:false,reference:'BFA-2026-001'}],
  ['invalidate',{queryKey:['finance-billing-register',actor,tenant,'bdf']}],
  ['invalidate',{queryKey:['finance-bl-availability',actor,tenant]}],
 ]);
});

test('reconciles an ambiguous transport or invalid receipt through the exact read without caching issuance',async()=>{
 for(const mode of ['network','wrong-version'] as const){
  const state=mount(mode);
  state.buttons.get('Confirmer l’émission')?.();
  await assert.rejects(async()=>await state.settled());
  assert.equal(state.trace.filter(([action])=>action==='rpc').length,1);
  assert.deepEqual(state.trace.slice(-2),[
   ['invalidate',{queryKey:issueKey,exact:true}],
   ['invalidate',{queryKey:['finance-billing-register',actor,tenant,'bl']}],
  ]);
  assert.ok(!state.trace.some(([action])=>action==='issued'));
 }
});

test('offers status re-read only when the issuance state is unavailable and locks the shared editor during issuance',()=>{
 const state=mount('status-unavailable');
 assert.match(state.html,/statut de l’émission est indisponible/);
 assert.equal(state.buttons.has('Confirmer l’émission'),false);
 state.buttons.get('Relire le statut d’émission')?.();
 assert.deepEqual(state.trace,[['read']]);
 const form=readFileSync('src/components/finance/FinanceBillingDraftForm.tsx','utf8');
 assert.match(form,/const locked = issued \|\| issueStatus\.isIssuing;/);
 assert.match(form,/if \(locked \|\| saving\.current/);
 assert.match(form,/<fieldset disabled=\{busy \|\| locked\}/);
});

const availabilityPath='src/components/finance/FinanceBillingBlReceipt.tsx';
const availabilitySource=ts.transpileModule(readFileSync(availabilityPath,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
}).outputText;
type LookupComponent=typeof import('../../src/components/finance/FinanceBillingBlReceipt').FinanceBillingBlAvailabilityLookup;
type Row=ReturnType<typeof receipts.readBillingBlAvailability> & {state:'accepted'};
const accepted=receipts.readBillingBlAvailability({
 reference,state:'accepted',currency:'EUR',acceptedOn:'2026-12-01',
 lines:[
  {lineNumber:1,unit:'day',remainingQuantity:'2.000000',remainingCents:10000},
  {lineNumber:2,unit:'hour',remainingQuantity:'1',remainingCents:200},
  {lineNumber:3,unit:'day',remainingQuantity:'0.000000',remainingCents:0},
 ],
},reference);

function renderAvailability(data:ReturnType<typeof receipts.readBillingBlAvailability>|null,currency='EUR') {
 const chosen:receipts.BillingBdfAllocation[]=[];
 const buttons:(()=>void)[]=[];
 const dependencies:Record<string,unknown>={
  react:{useState:()=>[reference,()=>{}]},
  '@tanstack/react-query':{useQuery:()=>({data,isFetching:false,isPending:false,isError:false})},
  '@/lib/AuthContext':{useAuth:()=>({rawUser:{id:actor}})},
  '@/components/p6/P6Primitives':{P6Button:({children,onClick,disabled,disabledReason}:{
   children:React.ReactNode;onClick:()=>void;disabled?:boolean;disabledReason?:string;
  })=>{
    if(!disabled&&children==='Choisir cette ligne') buttons.push(onClick);
    return React.createElement('button',{disabled,title:disabledReason},children);
  }},
  '@/components/p6/P6DataTable':{P6DataTable:({rows,actions}:{
   rows:Row['lines'];actions:(row:Row['lines'][number])=>React.ReactNode;
  })=>React.createElement('div',null,rows.map(row=>React.createElement('div',{key:row.lineNumber},actions(row))))},
  '@/lib/finance/billingBlAcceptance':receipts,
  '@/lib/finance/billingDraftPdf':{},
  '@/lib/finance/billingDocumentDraft':{billingDocumentUnits},
  '@/lib/p6-ui/formatters':formatters,
  '@/lib/supabase/client':{createClient:()=>assert.fail('Render must never send a live request')},
 };
 const fallback=createRequire(import.meta.url);
 const exported:{FinanceBillingBlAvailabilityLookup?:LookupComponent}={};
 new Function('require','exports',availabilitySource)((name:string)=>
  dependencies[name]??(name.startsWith('.')||name.startsWith('@/')||name.startsWith('next/')?{}:fallback(name)),exported);
 assert.ok(exported.FinanceBillingBlAvailabilityLookup);
 const html=renderToStaticMarkup(React.createElement(exported.FinanceBillingBlAvailabilityLookup,{
  organizationId:tenant,language:'FR',allocation:{currency,unit:'day',onSelect:allocation=>chosen.push(allocation)},
 }));
 return {html,buttons,chosen};
}

test('allocates only a chosen compatible line from the accepted balance and blocks when the RPC is unavailable',()=>{
 const view=renderAvailability(accepted);
 assert.equal(view.buttons.length,1);
 view.buttons[0]();
 assert.deepEqual(view.chosen,[{blReference:reference,blLineNumber:1}]);
 assert.match(view.html,/Unité différente/);
 assert.match(view.html,/Quantité restante épuisée/);
 const foreignCurrency=renderAvailability(accepted,'USD');
 assert.equal(foreignCurrency.buttons.length,0);
 assert.match(foreignCurrency.html,/Devise différente/);
 const unavailable=renderAvailability(null);
 assert.equal(unavailable.buttons.length,0);
 assert.match(unavailable.html,/indisponible sur cet environnement/);
 const pending=renderAvailability({state:'awaiting_acceptance'});
 assert.equal(pending.buttons.length,0);
 assert.match(pending.html,/Attente d’une preuve d’acceptation/);
});
