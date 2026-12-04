import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as continuity from '../../src/lib/business/commerceContinuity.ts';
import * as versionRead from '../../src/lib/business/orderVersionRead.ts';
import * as orders from '../../src/lib/business/orders.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import * as dateInput from '../../src/lib/p6-ui/dateInput.ts';
import * as draftOperations from '../../src/lib/business/orderVersionDraft.ts';

const org='asteria-industries';
const order='11111111-1111-4111-8111-111111111111';
const quote='22222222-2222-4222-8222-222222222222';
const costing='33333333-3333-4333-8333-333333333333';
const missing='44444444-4444-4444-8444-444444444444';
const versions=Array.from({length:21},(_,index)=>({id:`55555555-5555-4555-8555-${String(index).padStart(12,'0')}`,
 order_id:order,version:21-index,costing_version_id:costing,quote_id:quote,quote_reference:'QU-001',costing_version:3,
 lines:[],scope:`Scope ${21-index}`,commercial_terms:{},totals:{saleMinor:0,currency:'EUR'},variance:{status:'MATCH',items:[]},status:'PUBLISHED',canPublish:false}));
const oldVersion=versions[10];
const choice={id:costing,quote_id:quote,reference:'QU-001',title:'Quote',version:3,currency:'EUR'};
type RegisteredAmount={amount:number|string|null;currency?:string|null};
const recordedOrderAmount:RegisteredAmount={amount:0,currency:'EUR'};
const page=(offset:number)=>({order:{id:order,title:'Test order',reference:'ORD-001',...recordedOrderAmount},versionsTotal:versions.length,
 versions:versions.slice(offset,offset+10),quoteOptions:[] as typeof choice[],canCreate:false});

const compile=(path:string)=>ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const sheet=compile('src/components/p6/P6OrderSheet.tsx');
const copyCode=compile('src/components/p6/p6OrderSheetCopy.ts');
const fallback=createRequire(import.meta.url);

type Query={queryKey:readonly unknown[];queryFn:(input:{signal:AbortSignal})=>Promise<unknown>};
type Result={data?:Awaited<ReturnType<typeof versionRead.readOrderVersionPage<ReturnType<typeof page>>>>;isSuccess?:boolean;isFetchedAfterMount?:boolean;error?:Error;isFetching?:boolean;isPlaceholderData?:boolean;isPending?:boolean};
type OrderForm={valid:boolean;disabledReason?:string;submitLabel?:string;onSave:()=>Promise<void>};

type CostingRow={id:string;quote_id:string;lines:unknown[];scope:string;commercial_terms:object};
type QuoteResult={data?:{quote:{id:string};versions:CostingRow[]};isSuccess?:boolean;isError?:boolean;isPending?:boolean;isFetching?:boolean;isPlaceholderData?:boolean};
function mount(restored:URL,language:'EN'|'FR',result:Result,fetcher?:typeof fetch,editing?:{
 quoteResult:QuoteResult;react:object;confirm?:()=>Promise<boolean>;command:(...args:unknown[])=>Promise<{id:string}>;
 refetch?:()=>Promise<unknown>;allowCommerce?:boolean;
}){
 const callbacks:Query[]=[];
 const changes:[string,number][]=[];
 const buttons=new Map<string,{click:()=>unknown;disabled?:boolean}>();
 let form:OrderForm|null=null;
 let setPublicationReason:((value:string)=>void)|undefined;
 const jsx=(type:React.ElementType,props:{name?:string;onChange?:(event:{target:{value:string}})=>void},key?:React.Key)=>{
  const change=props.onChange;
  if(type==='input'&&props.name==='publicationReason'&&change)setPublicationReason=value=>change({target:{value}});
  return jsxRuntime.jsx(type,props,key);
 };
 const copyExports:Record<string,unknown>={};
 new Function('require','exports',copyCode)((id:string)=>id==='@/lib/business/orders'?orders:fallback(id),copyExports);
 const dependencies:Record<string,unknown>={
  'next/link':{default:({children,href}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
  react:editing?{...React,...editing.react}:React,
  'react/jsx-runtime':{...jsxRuntime,jsx},
  '@tanstack/react-query':{useQuery:(input:Query)=>{callbacks.push(input);return input.queryKey[3]==='reference-costing'?editing?.quoteResult??{}:{refetch:editing?.refetch??(()=>{}),...result};},useQueryClient:()=>({invalidateQueries:async()=>{}})},
  '@/components/golden/GoldenPage':{useGoldenDiscardChanges:()=>({request:editing?.confirm??(()=>{}),confirmation:null})},
  '@/lib/business/orders':orders,'@/lib/p6-ui/formatters':formatters,'@/lib/business/commerceContinuity':continuity,'@/lib/business/orderVersionRead':versionRead,
  '@/lib/business/orderVersionDraft':draftOperations,
  '@/lib/p6-ui/dateInput':dateInput,
  './p6OrderSheetCopy':copyExports,'./p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  './P6TenantContext':{useP6Tenant:()=>({active:{slug:org},allowedModules:editing?.allowCommerce===false?['projects']:['commerce','projects']})},
  './P6DataTable':{P6DataTable:()=>null},'./P6CommercialTerms':{P6CommercialTerms:()=>null},'./P6BusinessBadge':{P6SemanticBadge:()=>null},
  './P6Primitives':{
   P6Button:({children,disabled,onClick}:React.PropsWithChildren<{disabled?:boolean;onClick?:()=>unknown}>)=>{
    if(typeof children==='string'&&onClick)buttons.set(children,{click:onClick,disabled});
    return React.createElement('button',{disabled},children);
   },
   P6Drawer:({children,subtitle}:React.PropsWithChildren<{subtitle?:string}>)=>React.createElement('section',null,subtitle,children),
   P6EmptyState:({title,description,action}:{title:string;description:string;action:React.ReactNode})=>React.createElement('section',null,title,description,action),
   P6CoverageNotice:({children,title,action}:React.PropsWithChildren<{title:string;action:React.ReactNode}>)=>React.createElement('section',null,title,children,action),
  },
  './P6BusinessForm':{P6BusinessForm:({children,...value}:React.PropsWithChildren<OrderForm>)=>{form=value;return React.createElement('form',null,children);}},
 };
 const exported:Record<string,React.ComponentType<Record<string,unknown>>>={};
 new Function('require','exports','fetch',sheet)((id:string)=>dependencies[id]??(id.startsWith('.')||id.startsWith('@/')?{}:fallback(id)),exported,fetcher);
 const html=renderToStaticMarkup(React.createElement(exported.P6OrderSheet,{orgId:org,orderId:order,
  orderVersionId:restored.searchParams.get('orderVersionId')??'',orderVersionOffset:restored.searchParams.get('orderVersionOffset')??'',
  onOrderVersionChange:(id:string,offset:number)=>changes.push([id,offset]),onClose:()=>{},command:editing?.command??(async()=>assert.fail('read-only test')),
 }));
 return {html,query:callbacks[0],changes,buttons,form:form as OrderForm|null,
  writePublicationReason:(value:string)=>{assert.ok(setPublicationReason);setPublicationReason(value);}};
}

test('the order mounted from an older quote link recovers the exact displaced version after F5',async()=>{
 const sourceHref=continuity.commerceOrderQuoteHref(org,quote,order,oldVersion.id,0,costing);
 assert.ok(sourceHref);
 const restored=new URL(continuity.commerceQuoteOrderReturnHref(org,new URL(sourceHref,'https://onepilot.invalid').searchParams)??'','https://onepilot.invalid');
 const calls:number[]=[];
 const pending=mount(restored,'EN',{isPending:true},async(input,init)=>{
  const url=new URL(String(input),'https://onepilot.invalid');
  assert.equal(url.pathname,`/api/organizations/${org}/business`);
  assert.equal(url.searchParams.get('orderDocument'),order);
  assert.equal(url.searchParams.get('module'),'commerce');
  assert.equal(init?.cache,'no-store');
  assert.equal(init?.credentials,'same-origin');
  const offset=Number(url.searchParams.get('offset'));
  calls.push(offset);
  return Response.json(page(offset));
 });
 assert.match(pending.html,/Loading the order/);
 assert.doesNotMatch(pending.html,/ORD-001/);
 const result=await pending.query.queryFn({signal:new AbortController().signal}) as NonNullable<Result['data']>;
 assert.deepEqual(calls,[0,10]);
 assert.equal(result.offset,10);
 const mounted=mount(restored,'EN',{isSuccess:true,data:result});
 assert.match(mounted.html,/ORD-001/);
 assert.match(mounted.html,/Scope 11/);
 assert.match(mounted.html,/21 versions/);
 assert.match(mounted.html,new RegExp(`value="${oldVersion.id}" selected=""`));
 assert.match(mounted.html,/sourceOrderOffset=10/);
 assert.doesNotMatch(mounted.html,/Scope 21/);
});

test('links only an exact published order from the loaded tenant context',()=>{
 const address=new URL('https://onepilot.invalid/');
 const published=page(0);
 const response=(body=published)=>({isSuccess:true,isFetchedAfterMount:true,data:{page:body,offset:0}});
 const href=`href="/${org}/commandes-consultation/${order}"`;
 for(const [language,label] of [['EN','View latest published version'],['FR','Consulter la dernière version publiée']] as const){
  const {html}=mount(address,language,response());
  assert.equal(html.split(href).length,2);
  assert.ok(html.includes(label));
 }
 const standalone=response({...published,versions:[{...published.versions[0],quote_id:"",quote_reference:""}]});
 assert.ok(mount(address,"EN",standalone).html.includes(href));
 for(const state of [
  response({...published,order:{...published.order,id:missing}}),
  response({...published,versions:[{...published.versions[0],order_id:missing}]}),
  response({...published,versions:[{...published.versions[0],status:'DRAFT'}]}),
  {...response(),isFetchedAfterMount:false},
  {...response(),isFetching:true},
 ])assert.ok(!mount(address,'EN',state).html.includes('/commandes-consultation/'));
});

test('the order draft does not copy or save a costing after freshness or write eligibility is lost',async()=>{
 const address=new URL('https://onepilot.invalid/');
 const states:unknown[]=[true,costing,[],'Keep this draft scope',{},'Reason for an audited version'];
 const refs:{current:unknown}[]=[];
 const effects:{cleanup:()=>void;dependencies:unknown[]}[]=[];
 const commands:unknown[][]=[];
 const source:CostingRow={id:costing,quote_id:quote,lines:[],scope:'Canonical source scope',commercial_terms:{}};
 const quoteReady={isSuccess:true,data:{quote:{id:quote},versions:[source]}};
 let resolve:(answer:boolean)=>void=()=>assert.fail('Confirmation not opened');
 const selectedPage={...page(0),canCreate:true,quoteOptions:[choice]};
 function render(quoteResult:QuoteResult,lang:'EN'|'FR'='EN',canCreate=true,recorded:Partial<RegisteredAmount>={}){
  let stateIndex=0,refIndex=0,effectIndex=0;
  return mount(address,lang,{isSuccess:true,data:{page:{...selectedPage,order:{...selectedPage.order,...recorded},canCreate},offset:0}},undefined,{
   quoteResult,command:async(...args)=>{commands.push(args);return {id:oldVersion.id};},
   confirm:()=>new Promise(r=>{resolve=r;}),
   react:{useState:(initial:unknown)=>{const i=stateIndex++;if(!(i in states))states[i]=initial;
    return [states[i],(next:unknown)=>{states[i]=typeof next==='function'?next(states[i]):next;}];},
   useRef:(value:unknown)=>{const i=refIndex++;return refs[i]??(refs[i]={current:value});},
   useLayoutEffect:(effect:()=>()=>void,dependencies:unknown[])=>{
    const i=effectIndex++;
    if(effects[i]?.dependencies.every((value,index)=>value===dependencies[index]))return;
    effects[i]?.cleanup();effects[i]={cleanup:effect(),dependencies};
   }},
  });
 }
 const ready=render(quoteReady);
 assert.equal(ready.form?.valid,false);
 assert.equal(ready.buttons.get('Copy quote lines')?.disabled,false);
 ready.buttons.get('Copy quote lines')?.click();
 const revalidating=render({...quoteReady,isFetching:true});
 assert.match(revalidating.html,/Reading the selected costing/);
 assert.equal(revalidating.buttons.get('Add an order line')?.disabled,true);
 assert.equal(revalidating.form?.valid,false);
 resolve(true);
 await new Promise<void>(done=>setImmediate(done));
 assert.equal(states[3],'Keep this draft scope');
 const line={id:'line-1',lot:'Lot 1',designation:'Free deliverable',quantity:'1',unitPrice:'0.00',dueDate:'2027-01-01',deliverable:'Delivery',status:'PENDING'};
 for(const incomplete of [{...line,dueDate:''},{...line,dueDate:'2027-02-29'},{...line,deliverable:'   '}]){
  states[2]=[incomplete];
  const needsDelivery=render(quoteReady);
  assert.equal(needsDelivery.form?.valid,false);
  assert.match(needsDelivery.html,/Enter a valid due date and a deliverable for each order line/);
  const correction=needsDelivery.buttons.get('Complete line Free deliverable');
  assert.ok(correction&&!correction.disabled);
  assert.ok(needsDelivery.form);
  await assert.rejects(needsDelivery.form.onSave(),/Enter a valid due date/);
  assert.equal(commands.length,0);
 }
 assert.match(render(quoteReady,'FR').html,/Renseignez une échéance valide et un livrable/);
 const correction=render(quoteReady).buttons.get('Complete line Free deliverable');
 assert.ok(correction);
 correction.click();
 assert.deepEqual(states[6],{...line,deliverable:'   '});
 states[6]=null;
 states[2]=[line];
 const beforeRevocation=render(quoteReady);
 assert.ok(beforeRevocation.form?.valid);
 render({...quoteReady,isFetching:true});
 await assert.rejects(beforeRevocation.form.onSave(),/could not be verified/);
 assert.equal(commands.length,0);
 for(const stale of [{...quoteReady,isPlaceholderData:true},{...quoteReady,isSuccess:false,isError:true},{...quoteReady,data:{quote:{id:missing},versions:[source]}},
  {...quoteReady,data:{quote:{id:quote},versions:[source,source]}}]){
  const blocked=render(stale,'FR');
  assert.equal(blocked.form?.valid,false);
  assert.equal(blocked.buttons.get('Reprendre les lignes de l’offre')?.disabled,true);
 }
 assert.match(render({...quoteReady,isSuccess:false,isError:true},'FR').html,/Le chiffrage sélectionné ne peut pas être confirmé/);
 assert.equal(render(quoteReady,'EN',false).form?.valid,false);
 states[2]=[{...line,unitPrice:'0.30'}];
 for(const [recorded,message] of [
  [{amount:'0.29'},/The lines total exceeds the recorded amount by/],
  [{amount:'0.31'},/The lines total is below the recorded amount by/],
  [{amount:'0.304'},/The recorded order amount is unavailable or invalid/],
  [{amount:'0.30',currency:'USD'},/The costing is in EUR and the order is in USD/],
 ] as const){
  const rejected=render(quoteReady,'EN',true,recorded);
  assert.ok(rejected.form);
  assert.equal(rejected.form.valid,false);
  assert.match(rejected.html,message);
  await assert.rejects(rejected.form.onSave(),message);
 }
 const differentCurrency=render(quoteReady,'FR',true,{amount:'0.30',currency:'USD'});
 assert.match(differentCurrency.html,/Le chiffrage est en EUR, la commande en USD/);
 assert.equal(commands.length,0);
 assert.equal(render(quoteReady,'EN',true,{amount:'0.3000',currency:'EUR'}).form?.valid,true);
 const legacy=render(quoteReady,'EN',true,{amount:'0.30',currency:null});
 assert.equal(legacy.form?.valid,true);
 assert.match(legacy.html,/The recorded order amount has no declared currency/);
 assert.match(legacy.html,/Order amount · 0\.30/);
 states[2]=[line];
 const valid=render(quoteReady);
 assert.ok(valid.form?.valid);
 await valid.form.onSave();
 assert.deepEqual(commands,[['CREATE_ORDER_VERSION',order,{costingVersionId:costing,lines:[line],scope:'Keep this draft scope',commercialTerms:{}},'Reason for an audited version']]);
 assert.deepEqual(valid.changes,[[oldVersion.id,0]]);
});

test('historical and stale responses never substitute a neighbouring version',async()=>{
 const signal=new AbortController().signal;
 const resolved=await versionRead.readOrderVersionPage(order,missing,20,async(offset)=>page(offset),signal);
 const request=new URL(`https://onepilot.invalid/?orderVersionId=${missing}&orderVersionOffset=20`);
 const html=mount(request,'FR',{isSuccess:true,data:resolved}).html;
 assert.match(html,/Version de commande indisponible/);
 assert.doesNotMatch(html,/Scope 1|Ouvrir le devis/);
 assert.doesNotMatch(mount(request,'EN',{isSuccess:true,data:resolved,isFetching:true}).html,/ORD-001/);
 assert.doesNotMatch(mount(request,'EN',{isSuccess:true,data:resolved,isPlaceholderData:true}).html,/ORD-001/);
 for(const bad of [{...page(10),order:{...page(10).order,id:'other'}},{...page(10),versionsTotal:20},
  {...page(10),versions:[page(0).versions[0],...page(10).versions.slice(1)]}]){
  await assert.rejects(versionRead.readOrderVersionPage(order,oldVersion.id,0,async(offset)=>offset===0?page(0):bad,signal),/ORDER_VERSION_SOURCE_UNAVAILABLE/);
 }
 const dead=new AbortController();
 await assert.rejects(versionRead.readOrderVersionPage(order,oldVersion.id,0,async(offset)=>{dead.abort();return page(offset);},dead.signal),{name:'AbortError'});
});

test('order publication keeps the exact version and motive on refusal, then reconciles an uncertain result by read only',async()=>{
 const address=new URL('https://onepilot.invalid?orderSheetId='+order);
 const states:unknown[]=[],refs:{current:unknown}[]=[];
 const effects:{cleanup?:()=>void;dependencies:unknown[]}[]=[];
 const commands:unknown[][]=[];
 let reads=0,mode:'denied'|'uncertain'='denied';
 const draft={...versions[0],status:'DRAFT',canPublish:true};
 const source={...page(0),versions:[draft,...page(0).versions.slice(1)]};
 const fresh={isSuccess:true,isFetchedAfterMount:true,data:{page:source,offset:0}};
 function render(result:Result=fresh,language:'FR'|'EN'='EN',allowCommerce=true){
  let stateIndex=0,refIndex=0,effectIndex=0;
  return mount(address,language,result,undefined,{
   quoteResult:{},allowCommerce,refetch:async()=>{reads++;return {error:Error('read failed')};},
   command:async(...args)=>{
    commands.push(args);
    if(mode==='denied')throw Object.assign(Error('Texte interne du serveur'),{code:'STALE_ORDER_VERSION'});
    throw Error('Connection closed after submission');
   },
   react:{
    useState:(initial:unknown)=>{const index=stateIndex++;if(!(index in states))states[index]=initial;
     return [states[index],(next:unknown)=>{states[index]=typeof next==='function'?next(states[index]):next;}];},
    useRef:(initial:unknown)=>{const index=refIndex++;return refs[index]??(refs[index]={current:initial});},
    useLayoutEffect:(effect:()=>void|(()=>void),dependencies:unknown[])=>{
     const index=effectIndex++;
     if(effects[index]?.dependencies.every((value,i)=>value===dependencies[i]))return;
     effects[index]?.cleanup?.();
     effects[index]={cleanup:effect()||undefined,dependencies};
    },
   },
  });
 }
 assert.equal(render({...fresh,isFetchedAfterMount:false}).buttons.has('Publish order'),false);
 const draftView=render();
 const publish=draftView.buttons.get('Publish order');
 assert.ok(publish);
 publish.click();
 assert.deepEqual(draftView.changes,[[draft.id,0]]);
 address.searchParams.set('orderVersionId',draft.id);
 const formView=render();
 assert.equal(formView.form?.submitLabel,'Publish order V21');
 assert.equal(formView.form?.valid,false);
 formView.writePublicationReason('Reconciliation checked by approver');
 const ready=render().form;
 assert.ok(ready?.valid);
 const revoked=render(fresh,'EN',false).form;
 assert.match(revoked?.disabledReason??'',/eligible for publication/);
 await assert.rejects(ready.onSave(),/eligible for publication/);
 assert.equal(commands.length,0);
 const active=render();
 assert.ok(active.form);
 await assert.rejects(active.form.onSave(),/A newer or already published version exists/);
 assert.match(render().html,/Reconciliation checked by approver/);
 assert.equal(reads,0);
 assert.match(render(fresh,'FR').html,/Indiquez le motif de publication/);
 mode='uncertain';
 const scheduled=render().form;
 assert.ok(scheduled);
 await Promise.all([scheduled.onSave(),scheduled.onSave()]);
 assert.deepEqual(commands,[
  ['PUBLISH_ORDER_VERSION',draft.id,{},'Reconciliation checked by approver'],
  ['PUBLISH_ORDER_VERSION',draft.id,{},'Reconciliation checked by approver'],
 ]);
 assert.equal(reads,1);
 const unconfirmed=render({error:Error('Read failed')});
 assert.match(unconfirmed.html,/Publication pending verification/);
 assert.doesNotMatch(unconfirmed.html,/Publication confirmed|Order unavailable/);
 assert.equal(unconfirmed.form,null);
 const read=unconfirmed.buttons.get('Read this version again');
 assert.ok(read);
 read.click();
 assert.equal(reads,2);
 assert.equal(commands.length,2);
 const wrongVersion={...fresh,data:{page:{...source,versions:source.versions.slice(1)},offset:0}};
 assert.doesNotMatch(render(wrongVersion).html,/Publication confirmed/);
 const published={...fresh,data:{page:{...source,versions:[{...draft,status:'PUBLISHED',canPublish:false},...source.versions.slice(1)]},offset:0}};
 assert.doesNotMatch(render(published,'EN',false).html,/Publication confirmed/);
 const confirmed=render(published);
 assert.match(confirmed.html,/Publication confirmed/);
 assert.match(confirmed.html,/order review decision and project handover require separate confirmation/);
 const back=confirmed.buttons.get('Back to order');
 assert.ok(back);
 back.click();
 assert.doesNotMatch(render(published).html,/Publication confirmed|Publish order</);
});
