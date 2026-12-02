import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import ts from 'typescript';
import * as context from '../../src/lib/business/pulseChatContext.ts';
import * as finance from '../../src/lib/business/pulseFinanceAnswer.ts';
import * as billing from '../../src/lib/business/pulseBillingRegisterAnswer.ts';
import * as register from '../../src/lib/finance/billingDocumentRegister.ts';

const tenant='10000000-0000-0000-0000-000000000001';
const client='10000000-0000-0000-0000-000000000021';
const otherClient='10000000-0000-0000-0000-000000000022';
const project='10000000-0000-0000-0000-000000000071';
const otherProject='10000000-0000-0000-0000-000000000072';
const id='10000000-0000-0000-0000-000000000091';
const id2='10000000-0000-0000-0000-000000000092';
const id3='10000000-0000-0000-0000-000000000093';
const base={id,clientId:client,projectId:project,kind:'bl',version:1,currency:'EUR',status:'issued',
 createdAt:'2026-12-01T10:00:00Z',issuedAt:'2026-12-01T10:00:00Z',reference:'BL-2026-001',
 periodStart:'2026-11-29',periodEnd:'2026-12-03',totalCents:'10000',lines:[{lineNumber:1,totalCents:'10000'}]};
const other={...base,id:id2,clientId:otherClient,projectId:otherProject,reference:'BL-2026-002'};
const sameProjectOtherRef={...base,id:id3,reference:'BL-2026-003'};

test('distinguishes a register request from the delivery and billing analysis',()=>{
 assert.equal(billing.pulseExplicitBillingRegisterQuestion('Liste des BL et BdF'),true);
 assert.equal(billing.pulseExplicitBillingRegisterQuestion('Relier les BL et les BdF au projet'),false);
 assert.equal(billing.pulseExplicitBillingRegisterQuestion('Liste des factures'),false);
});

test('detects the requested Finance document types and retains separate register sources',()=>{
 assert.deepEqual(billing.pulseBillingRegisterKinds('Liste des bons de livraison et BdF'),['bl','bdf']);
 assert.deepEqual(billing.pulseBillingRegisterKinds('Billing requests due'),['bdf']);
 assert.deepEqual(billing.pulseBillingRegisterKinds('Quelles factures restent à payer ?'),[]);
 assert.deepEqual(billing.pulseBillingRegisterKinds('BL-2026-001 et BFA-2026-001'),['bl','bdf']);
 const page=register.readBillingRegisterPage({rows:[base,other],nextCursor:id2},'bl',2,null);
 const reply=billing.pulseBillingRegisterReply({language:'FR',organization:'ORION',tenantSlug:'orion',
  question:'Quels BL ?',reads:[{kind:'bl',result:'available',page},{kind:'bdf',result:'unavailable'}],
  project:{id:project,code:'PRJ-2026-001'},clientId:client,month:'2026-12'});
 assert.equal(reply.status,'answered');
 assert.match(reply.answer,/Première page : 2 document/);
 assert.match(reply.answer,/D’autres pages sont disponibles/);
 assert.match(reply.answer,/1 dans la sélection : 1 émis/);
 assert.match(reply.answer,/BL-2026-001/);
 assert.doesNotMatch(reply.answer,/BL-2026-002/);
 assert.match(reply.answer,/Source indisponible/);
 assert.equal(reply.links.length,1);
 const href=new URL(reply.links[0].href,'https://example.test');
 assert.equal(href.searchParams.get('finance_section'),'delivery');
 assert.equal(href.searchParams.get('finance_project'),project);
 assert.equal(href.searchParams.get('finance_month'),'2026-12');
});

test('references outside the first page are reported as absent on that page',()=>{
 const page=register.readBillingRegisterPage({rows:[base],nextCursor:null},'bl',25,null);
 const reply=billing.pulseBillingRegisterReply({language:'EN',organization:'ORION',tenantSlug:'orion',
  question:'Please check BL-2026-099',reads:[{kind:'bl',result:'available',page}]});
 assert.equal(reply.status,'insufficient');
 assert.match(reply.answer,/No matching document on this page/);
 assert.doesNotMatch(reply.answer,/BL-2026-001/);
});

type Read = typeof import('../../src/lib/server/pulseBillingRegisterSource').readPulseBillingRegister;
type SourceContext = Parameters<Read>[0];
const source=ts.transpileModule(readFileSync('src/lib/server/pulseBillingRegisterSource.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
function mount(scopedDenied=false) {
 const calls:{name:string;args:Record<string,unknown>;signal?:AbortSignal}[]=[];
 const stub={rpc:(name:string,args:Record<string,unknown>)=>{
  const call:{name:string;args:Record<string,unknown>;signal?:AbortSignal}={name,args};
  calls.push(call);
  const result=Promise.resolve(args.p_kind==='bl'
    ?{data:{rows:[base,sameProjectOtherRef],nextCursor:null},error:null}
    :{data:null,error:{code:'42501'}});
  return Object.assign(result,{abortSignal:(signal:AbortSignal)=>{call.signal=signal;return result;}});
 }};
 const dependencies:Record<string,unknown>={
  '@/lib/business/pulseChatContext':context,
  '@/lib/business/pulseFinanceAnswer':finance,
  '@/lib/business/pulseBillingRegisterAnswer':billing,
  '@/lib/finance/billingDocumentRegister':register,
  './pulseProjectChainSource':{readPulseScopedProject:async()=>scopedDenied?{kind:'denied'}:{kind:'project',project:{id:project,code:'PRJ-2026-001'}}},
 };
 const fallback=createRequire(import.meta.url);
 const exported:{readPulseBillingRegister?:Read}={};
 new Function('require','exports',source)((name:string)=>dependencies[name]??fallback(name),exported);
 assert.ok(exported.readPulseBillingRegister);
 const session={db:stub,tenant:{id:tenant,slug:'orion',name:'ORION'},allowedModules:['finance','projects'],nexaDemo:false} as unknown as Omit<SourceContext,'input'>;
 return {read:exported.readPulseBillingRegister,session,calls};
}

test('calls the canonical session RPC once per requested kind, preserving scope and partial refusal',async()=>{
 const {read,session,calls}=mount();
 const signal=new AbortController().signal;
 const result=await read({...session,input:{language:'FR',question:'Et en décembre 2026 ?',previousQuestion:'Où en est le BL-2026-001 ?',context:{project}}},['bl','bdf'],signal);
 assert.deepEqual(calls,[
  {name:'p6one_billing_document_register',args:{p_tenant:tenant,p_kind:'bl',p_after:null,p_limit:25},signal},
  {name:'p6one_billing_document_register',args:{p_tenant:tenant,p_kind:'bdf',p_after:null,p_limit:25},signal},
 ]);
 assert.equal(result.kind,'reply');
 if(result.kind==='reply'){
  assert.match(result.reply.answer,/Accès restreint/);
  assert.match(result.reply.answer,/BL-2026-001/);
  assert.doesNotMatch(result.reply.answer,/BL-2026-003/);
 }
});

test('refuses missing Finance, unauthorized project and all-restricted RPCs',async()=>{
 const {read,session,calls}=mount(true);
 const input:SourceContext['input']={language:'FR',question:'Voir les BdF',context:{}};
 assert.deepEqual(await read({...session,allowedModules:['projects'],input},['bdf']),{kind:'denied'});
 assert.deepEqual(await read({...session,input:{...input,context:{project}}},['bdf']),{kind:'denied'});
 assert.equal(calls.length,0);
 assert.deepEqual(await read({...session,input},['bdf']),{kind:'denied'});
 assert.equal(calls.length,1);
});
