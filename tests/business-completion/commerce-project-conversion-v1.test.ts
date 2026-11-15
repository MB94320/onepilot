import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as conversion from '../../src/lib/business/commerceProjectConversion.ts';

const org='demo-commerce';
const opportunity='11111111-1111-4111-8111-111111111111';
const project='22222222-2222-4222-8222-222222222222';
const sameOpportunityOtherProject='33333333-3333-4333-8333-333333333333';
const otherOpportunity='44444444-4444-4444-8444-444444444444';
const receipt={id:project,number:'PRJ-42',sourceOpportunityId:opportunity};

test('the transfer receipt and fresh readback validate different identities before confirming a project',async()=>{
 const valid=conversion.commerceProjectConversionReceipt(receipt,opportunity);
 assert.deepEqual(valid,{id:project,number:'PRJ-42',alreadyCreated:false});
 assert.deepEqual(conversion.commerceProjectConversionReceipt({id:project,number:'PRJ-42',alreadyCreated:true},opportunity),
  {id:project,number:'PRJ-42',alreadyCreated:true});
 for(const value of [{...receipt,id:'/projects/unexpected'},{...receipt,number:' '},{...receipt,sourceOpportunityId:otherOpportunity},
  {...receipt,sourceOpportunityId:undefined},{...receipt,alreadyCreated:'true'},null])assert.equal(conversion.commerceProjectConversionReceipt(value,opportunity),null);
 const signal=new AbortController().signal;
 const verified=await conversion.readCommerceConversionProject(org,opportunity,valid,signal,async(input,init)=>{
  assert.equal(input,`/api/organizations/${org}/business?module=commerce&opportunityDetail=${opportunity}`);
  assert.deepEqual(init,{cache:'no-store',credentials:'same-origin',signal});
  return Response.json({id:opportunity,linkedProjectId:project});
 });
 assert.equal(verified,project);
 for(const result of [Response.json({id:otherOpportunity,linkedProjectId:project}),Response.json({id:opportunity,linkedProjectId:sameOpportunityOtherProject}),
  Response.json({id:opportunity,linkedProjectId:null}),new Response(null,{status:403})]){
  assert.equal(await conversion.readCommerceConversionProject(org,opportunity,valid,signal,async()=>result),null);
 }
 const controller=new AbortController();
 await assert.rejects(conversion.readCommerceConversionProject(org,opportunity,valid,controller.signal,async()=>{
  controller.abort();return Response.json({id:opportunity,linkedProjectId:project});
 }),{name:'AbortError'});
});

const source=readFileSync('src/components/commerce/CommerceProjectConversion.tsx','utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const fallback=createRequire(import.meta.url);
type Form={valid:boolean;disabledReason?:string;onSave:()=>Promise<void>;onCancel:()=>void;submitLabel:string};

function mountedConversion(ports:{language?:'FR'|'EN';submit:(reason:string)=>Promise<unknown>;request:typeof fetch;canSubmit?:boolean;canReadProject?:boolean}){
 const state:unknown[]=[];
 const refs:{current:unknown}[]=[];
 const memos:{value:unknown;deps:readonly unknown[]}[]=[];
 const effects:{cleanup?:()=>void;deps:readonly unknown[]}[]=[];
 const same=(left:readonly unknown[],right:readonly unknown[])=>left.length===right.length&&left.every((value,index)=>Object.is(value,right[index]));
 let stateIndex=0,refIndex=0,memoIndex=0,effectIndex=0;
 let form:Form|undefined;
 let writeReason:((value:string)=>void)|undefined;
 let readAgain:(()=>void)|undefined;
 let retrySame:(()=>Promise<void>)|undefined;
 let pendingRead:Promise<string|null>|undefined;
 let closes=0;
 const wrapper=({children,title,action}:React.PropsWithChildren<{title?:string;action?:React.ReactNode}>)=>React.createElement('section',null,title,children,action);
 const dependencies:Record<string,unknown>={
  react:{...React,useState:(initial:unknown)=>{
   const index=stateIndex++;
   if(!(index in state))state[index]=initial;
   return [state[index],(value:unknown)=>{state[index]=value;}];
  },useRef:(initial:unknown)=>{
   const index=refIndex++;
   return refs[index]??(refs[index]={current:initial});
  },useMemo:(factory:()=>unknown,deps:readonly unknown[])=>{
   const index=memoIndex++;
   if(!memos[index]||!same(memos[index].deps,deps))memos[index]={value:factory(),deps};
   return memos[index].value;
  },useLayoutEffect:(effect:()=>void|(()=>void),deps:readonly unknown[])=>{
   const index=effectIndex++;
   if(effects[index]&&same(effects[index].deps,deps))return;
   effects[index]?.cleanup?.();
   const cleanup=effect();
   effects[index]={deps,cleanup:cleanup||undefined};
  }},
  'next/link':{default:({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
  '@/components/golden/GoldenPage':{},
  '@/components/p6/P6Primitives':{P6Drawer:wrapper,P6CoverageNotice:wrapper,P6Button:({children,onClick,disabled}:React.PropsWithChildren<{onClick:()=>Promise<void>;disabled?:boolean}>)=>{
   if(children==='Read the linked project again'||children==='Relire le projet lié')readAgain=onClick;
   if(children==='Retry the same request'||children==='Relancer la même demande')retrySame=onClick;
   return React.createElement('button',{disabled},children);
  }},
  '@/components/p6/P6BusinessForm':{P6BusinessForm:({children,...props}:React.PropsWithChildren<Form>)=>{form=props;return React.createElement('form',null,children);}},
  '@/components/p6/P6ReasonField':{P6ReasonField:({onChange}:{onChange:(value:string)=>void})=>{writeReason=onChange;return React.createElement('textarea');}},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>ports.language??'EN'},
  '@/lib/business/commerceProjectConversion':{...conversion,readCommerceConversionProject:(orgId:string,target:string,result:conversion.CommerceProjectConversionReceipt|null,signal:AbortSignal)=>{
   pendingRead=conversion.readCommerceConversionProject(orgId,target,result,signal,ports.request);return pendingRead;
  }},
 };
 const exported={} as {CommerceProjectConversion:React.ComponentType<Record<string,unknown>>};
 new Function('require','exports',compiled)((key:string)=>dependencies[key]??fallback(key),exported);
 function render(){
  stateIndex=0;refIndex=0;memoIndex=0;effectIndex=0;form=undefined;readAgain=undefined;retrySame=undefined;
  return renderToStaticMarkup(React.createElement(exported.CommerceProjectConversion,{orgId:org,opportunityId:opportunity,title:'Exact presales',
   canSubmit:ports.canSubmit??true,canReadProject:ports.canReadProject??true,onSubmit:ports.submit,onClose:()=>{closes++;}}));
 }
 return {render,get form(){return form;},get writeReason(){return writeReason;},get readAgain(){return readAgain;},get retrySame(){return retrySame;},get pendingRead(){return pendingRead;},get closes(){return closes;}};
}

test('the mounted form validates its audit reason, submits the selected opportunity once, and only confirms a freshly linked project',async()=>{
 const submitted:string[]=[];
 let allowRead=false;
 const view=mountedConversion({submit:async reason=>{submitted.push(reason);return receipt;},request:async()=>allowRead?Response.json({id:opportunity,linkedProjectId:project}):new Response(null,{status:503})});
 assert.match(view.render(),/accepted quote and valid presales and handover reviews/);
 assert.equal(view.form?.submitLabel,'Confirm handover');
 assert.equal(view.form?.valid,false);
 view.writeReason?.(' '.repeat(14));
 view.render();
 await assert.rejects(view.form!.onSave(),/valid reason/);
 assert.deepEqual(submitted,[]);
 view.writeReason?.(' Confirm reviewed order and transfer decision ');
 view.render();
 const submit=view.form!.onSave;
 await Promise.all([submit(),submit()]);
 assert.deepEqual(submitted,['Confirm reviewed order and transfer decision']);
 assert.match(view.render(),/handover result could not be confirmed/);
 assert.equal(view.form,undefined);
 assert.doesNotMatch(view.render(),/PRJ-42|Open the project|Retry the same request/);
 allowRead=true;
 view.readAgain?.();
 await view.pendingRead;
 await Promise.resolve();
 const html=view.render();
 assert.match(html,/Project created and link confirmed · PRJ-42/);
 assert.match(html,new RegExp(`href="/${org}/projects/${project}"`));
 assert.equal(submitted.length,1);
 const workspace=readFileSync('src/components/p6/P6BusinessWorkspace.tsx','utf8');
 assert.match(workspace,/m\?\.rows.some\(row=>row\.id===conversion\.id&&row\.canConvert===true\)/);
 assert.match(workspace,/onSubmit=\{why=>command\('CONVERT_OPPORTUNITY',conversion.id,\{\},why\)\}/);
});

test('an uncertain handover can retry the identical workspace command and confirm only a freshly accessible project',async()=>{
 const workspace=readFileSync('src/components/p6/P6BusinessWorkspace.tsx','utf8');
 const body=workspace.slice(workspace.indexOf(' async function command('),workspace.indexOf(' const requestedType='));
 const commandCode=ts.transpileModule(body,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const attempts:Record<string,unknown>[]=[];
 const applied=new Map<unknown,unknown>();
 let loseResponse=true;
 const localPost=async(url:string,request:RequestInit)=>{
  assert.equal(url,`/api/organizations/${org}/business`);
  assert.equal(request.method,'POST');
  const payload=JSON.parse(String(request.body));
  attempts.push(payload);
  if(!applied.has(payload.requestId))applied.set(payload.requestId,receipt);
  if(loseResponse){loseResponse=false;throw Error('Lost response');}
  return Response.json({ok:true,result:applied.get(payload.requestId)});
 };
 const command=new Function('intents','url','fetch','query','crypto',`${commandCode}\nreturn command;`)(
  {current:new Map()},`/api/organizations/${org}/business`,localPost,{refetch:async()=>{}},crypto,
 ) as (operation:string,id:string,payload:object,reason:string)=>Promise<unknown>;
 let reads=0;
 const ports={language:'EN' as const,canSubmit:true,canReadProject:true,
  submit:(why:string)=>command('CONVERT_OPPORTUNITY',opportunity,{},why),
  request:async()=>{reads++;return attempts.length<2?new Response(null,{status:503}):Response.json({id:opportunity,linkedProjectId:project});}};
 const view=mountedConversion(ports);
 view.render();view.writeReason?.(' Transfer the reviewed order ');view.render();
 await view.form!.onSave();
 assert.equal(applied.size,1);
 assert.match(view.render(),/Retry the same request/);
 assert.doesNotMatch(view.render(),/Open the project|PRJ-42/);
 const staleRetry=view.retrySame;
 assert.ok(staleRetry);
 ports.canSubmit=false;
 assert.doesNotMatch(view.render(),/Retry the same request/);
 await staleRetry();
 assert.equal(attempts.length,1);
 ports.canSubmit=true;
 ports.canReadProject=false;
 assert.doesNotMatch(view.render(),/Retry the same request/);
 ports.canReadProject=true;
 assert.doesNotMatch(view.render(),/Retry the same request/);
 view.readAgain?.();
 await view.pendingRead;
 await Promise.resolve();
 view.render();
 const retry=view.retrySame;
 assert.ok(retry);
 await Promise.all([retry(),retry()]);
 assert.deepEqual(attempts,[attempts[0],attempts[0]]);
 assert.equal(attempts[0].targetId,opportunity);
 assert.deepEqual(attempts[0].payload,{});
 assert.equal(attempts[0].reason,'Transfer the reviewed order');
 assert.equal(typeof attempts[0].requestId,'string');
 assert.equal(applied.size,1);
 assert.equal(reads,3);
 assert.match(view.render(),/Project created and link confirmed · PRJ-42/);
 assert.match(view.render(),new RegExp(`href="/${org}/projects/${project}"`));
 assert.equal(view.retrySame,undefined);
});

test('revoking Project READ discards a pending verification and renewed access requires a fresh read',async()=>{
 const delayed=Promise.withResolvers<Response>();
 let readSignal:AbortSignal|undefined;
 let reads=0;
 const ports={canReadProject:true,submit:async()=>receipt,request:async(_url:RequestInfo|URL,init?:RequestInit)=>{
  if(++reads===1){readSignal=init?.signal??undefined;return delayed.promise;}
  return Response.json({id:opportunity,linkedProjectId:project});
 }};
 const view=mountedConversion(ports);
 view.render();view.writeReason?.('Retain exact source');view.render();
 const sending=view.form!.onSave();
 await Promise.resolve();
 assert.ok(readSignal);
 ports.canReadProject=false;
 assert.doesNotMatch(view.render(),/Open the project/);
 assert.equal(readSignal.aborted,true);
 ports.canReadProject=true;
 assert.doesNotMatch(view.render(),/Open the project/);
 delayed.resolve(Response.json({id:opportunity,linkedProjectId:project}));
 await sending;
 assert.doesNotMatch(view.render(),/Open the project|PRJ-42/);
 view.readAgain?.();
 await view.pendingRead;
 await Promise.resolve();
 assert.match(view.render(),/Project created and link confirmed · PRJ-42/);
});

test('a refused retry reports the actual gate and allows only further verification',async()=>{
 let sends=0;
 const view=mountedConversion({language:'FR',submit:async()=>{
  if(++sends===1)throw Error('Transport inconnu');
  throw Object.assign(Error('Server refused replay'),{code:'IDEMPOTENCY_CONFLICT'});
 },request:async()=>new Response(null,{status:503})});
 view.render();view.writeReason?.('Motif conservé');view.render();
 await view.form!.onSave();
 assert.match(view.render(),/Relancer la même demande/);
 assert.ok(view.retrySame);
 await view.retrySame();
 assert.match(view.render(),/La demande a déjà été utilisée avec un autre contenu/);
 assert.match(view.render(),/Relire le projet lié/);
 assert.equal(view.retrySame,undefined);
 assert.doesNotMatch(view.render(),/Ouvrir le projet/);
 assert.equal(sends,2);
});

test('a current server handover refusal retains editing, and no project link is shown after permission loss or a divergent read',async()=>{
 const calls:string[]=[];
 const denied=mountedConversion({language:'FR',submit:async()=>{calls.push('write');throw Object.assign(Error('server'),{code:'HANDOVER_NOT_READY'});},
  request:async()=>{calls.push('read');throw Error('unexpected');}});
 denied.render();
 denied.writeReason?.('Motif utilisateur');
 denied.render();
 await assert.rejects(denied.form!.onSave(),/Vérifiez le GO de la revue de commande/);
 assert.deepEqual(calls,['write']);
 assert.match(denied.render(),/Créer le projet issu de l’avant-vente/);
 denied.form?.onCancel();
 assert.equal(denied.closes,1);
 const stale=mountedConversion({canSubmit:false,submit:async()=>assert.fail('no write'),request:async()=>assert.fail('no read')});
 stale.render();stale.writeReason?.('Valid reason');stale.render();
 assert.match(stale.form?.disabledReason??'',/permission is no longer confirmed/);
 await assert.rejects(stale.form!.onSave(),/permission is no longer confirmed/);
 const mismatch=mountedConversion({submit:async()=>receipt,request:async()=>Response.json({id:opportunity,linkedProjectId:sameOpportunityOtherProject})});
 mismatch.render();mismatch.writeReason?.('Valid reason');mismatch.render();await mismatch.form!.onSave();
 assert.doesNotMatch(mismatch.render(),/Open the project|PRJ-42/);
 const noReader=mountedConversion({submit:async()=>receipt,canReadProject:false,request:async()=>assert.fail('no read')});
 noReader.render();noReader.writeReason?.('Valid reason');noReader.render();await noReader.form!.onSave();
 assert.doesNotMatch(noReader.render(),/<button>Read the linked project again|Open the project/);
});
