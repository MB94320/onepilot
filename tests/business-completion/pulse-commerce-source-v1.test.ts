import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as commerce from '../../src/lib/business/assistantCommerceSource.ts';
import * as preparationContext from '../../src/lib/business/assistantPreparationContext.ts';
import * as topics from '../../src/lib/business/assistantTopics.ts';
import * as projectFacts from '../../src/lib/business/assistantProjectFacts.ts';
import * as references from '../../src/lib/business/documentReferences.ts';
import * as search from '../../src/lib/business/assistantDocumentSearch.ts';
import * as audit from '../../src/lib/business/assistantAuditSource.ts';
import * as versionNavigation from '../../src/lib/business/documentVersionPulseNavigation.ts';
import * as documentCopy from '../../src/components/p6/p6CommercialDocumentsCopy.ts';
import * as formats from '../../src/lib/p6-ui/formatters.ts';
import {readWorkspaceQuery,mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {pulseCommerceOpportunitySelection,pulseCommerceRead,pulseCommerceReadFailure,pulseCommerceSource} from '../../src/lib/business/assistantCommerceSource.ts';
import {ambiguousPulseParameters,pulseWorkspaceDefaults} from '../../src/lib/business/assistantPreparationContext.ts';
import {commerceOpportunityReturn} from '../../src/lib/business/commerceContinuity.ts';
import {assistantSelection} from '../../src/lib/business/assistantTopics.ts';

const organizationId='asteria-id',org='asteria';
const id=(suffix:number)=>'00000000-0000-4000-8000-'+String(suffix).padStart(12,'0');
const opportunity=(suffix:number,fields:Record<string,unknown>={})=>({
 id:id(suffix),title:'Dossier '+suffix,stage:'proposal',status:'ACTIVE',currency:'EUR',third_party_id:null,
 estimated_revenue:1000,probability_percent:25,target_date:'2026-10-16',created_at:'2026-08-01',...fields,
});
const read=(rows:unknown[],overrides:Record<string,unknown>={})=>pulseCommerceSource({
 organizationId,rows,count:rows.length,truncated:false,...overrides,
},organizationId,org);

test('pipeline and forecast use the aggregate reader while sales review requires an exact authorized context',()=>{
 const modules=['documents','commerce'];
 for(const name of ['pipeline','forecast']){
  const {intent}=assistantSelection('commerce',name,org,modules);
  assert.equal(pulseCommerceRead({canReadPulse:true,modules,read:intent?.read,requested:'open'}),true);
 }
 assert.equal(pulseCommerceRead({canReadPulse:true,modules,read:'commerce',requested:''}),false);
 assert.equal(pulseCommerceRead({canReadPulse:false,modules,read:'commerce',requested:'open'}),false);
 assert.equal(pulseCommerceRead({canReadPulse:true,modules:['documents'],read:'commerce',requested:'open'}),false);
 assert.equal(pulseCommerceRead({canReadPulse:true,modules,read:'project',requested:'open'}),false);
 const review=assistantSelection('commerce','commercial-review',org,modules).intent;
 const dossier={canReadPulse:true,modules,read:review?.read,requested:'open',opportunity:id(1)};
 assert.equal(pulseCommerceRead(dossier),false);
 assert.equal(commerce.pulseCommerceDossierId(dossier),id(1));
 for(const invalid of [{...dossier,opportunity:'not-an-id'},{...dossier,requested:''},{...dossier,canReadPulse:false}]){
  assert.equal(commerce.pulseCommerceDossierId(invalid),null);
 }
 assert.equal(pulseWorkspaceDefaults.assistant_commerce_read,'');
 assert.deepEqual(ambiguousPulseParameters(new URLSearchParams('assistant_commerce_read=open&assistant_commerce_read=closed')),['assistant_commerce_read']);
});

test('weighted EUR figures retain zero and exact opportunity routes without combining currencies',()=>{
 const result=read([
  opportunity(1),opportunity(2,{probability_percent:0}),opportunity(3,{currency:'USD'}),
  opportunity(4,{status:'CANCELLED'}),opportunity(5,{commercial_outcome:'won'}),opportunity(6,{stage:'perdu'}),
 ]);
 assert.ok(result);
 assert.equal(result.weighted,250);
 assert.equal(result.openCount,3);
 assert.equal(result.outsideEur,1);
 assert.equal(result.entries[0].href,'/asteria/commerce/workflow?opportunityId='+id(1)+'&sourcePulseIntent=pipeline');
 assert.equal(result.entries[0].target,'2026-10-16');
 assert.equal(read([opportunity(1,{estimated_revenue:0})])?.weighted,0);
 assert.equal(read([opportunity(1,{currency:'USD'})])?.weighted,null);
});

test('incomplete coverage keeps accessible rows but suppresses a consolidated value',()=>{
 for(const result of [
  read([opportunity(1)],{count:550}),
  read([opportunity(1)],{truncated:true}),
  read([opportunity(1),opportunity(2,{estimated_revenue:null})]),
  read([opportunity(1),opportunity(2,{probability_percent:101})]),
  read([opportunity(1),opportunity(2,{currency:null})]),
 ]){
  assert.ok(result);
  assert.equal(result.weighted,null);
  assert.equal(result.entries[0].id,id(1));
  assert.ok(result.truncated||result.amountIncomplete);
 }
 assert.deepEqual(read([]),{openCount:0,forecast:null,truncated:false,outsideEur:0,amountIncomplete:false,weighted:null,entries:[]});
 assert.equal(read([],{count:12})?.truncated,true);
 const preview=read(Array.from({length:10},(_,index)=>opportunity(index+1)));
 assert.equal(preview?.openCount,10);
 assert.equal(preview?.entries.length,6);
});

test('rejects foreign, invalid and duplicate records without resolving another fallback opportunity',()=>{
 assert.equal(read([opportunity(1)],{organizationId:'nexa'}),null);
 assert.equal(read([opportunity(1)],{count:0}),null);
 assert.equal(read([opportunity(1,{id:'https://example.invalid/'})]),null);
 assert.equal(read([opportunity(1),opportunity(1)]),null);
 assert.equal(read([opportunity(1,{stage:null})]),null);
 assert.equal(pulseCommerceReadFailure(401),'COMMERCE_AUTH');
 assert.equal(pulseCommerceReadFailure(403),'COMMERCE_FORBIDDEN');
 assert.equal(pulseCommerceReadFailure(500),'COMMERCE_UNAVAILABLE');
});

test('mounted commerce reader gets a fresh governed response and has localized distinct states',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/documents/automatisations/page.tsx','utf8');
 const workspace=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(route,/P6DocumentAutomationWorkspace/);
 assert.match(workspace,/<P6AssistantPreparation/);
 assert.match(page,/queryKey:\['assistant-commerce-source',tenant\?\.id,intent\?\.id,requestedOpportunity\],enabled:commerceOpen/);
 assert.match(page,/commerce\/reporting',\{\s*cache:'no-store',credentials:'same-origin',signal/);
 assert.match(page,/pulseCommerceSource\(await response\.json\(\),tenant\?\.id\?\?'',orgId,intent\?\.id==='forecast',requestedOpportunity\)/);
 assert.match(page,/commerce\.isSuccess&&!commerce\.isFetching&&!commerce\.isPlaceholderData/);
 for(const label of ['Lire les sources Commerce','Read Sales sources','Opportunités ouvertes dans l’extrait','Open opportunities in the excerpt','Aucune opportunité ouverte','No open opportunities','La lecture des sources Commerce n’est pas autorisée','You do not have permission to read Sales sources']){
  assert.ok(page.includes(label),label);
 }
});

test('forecast intent separates exact months and unavailable measurements without changing pipeline totals',()=>{
 const rows=[
  opportunity(1),opportunity(2,{estimated_revenue:0,target_date:'2026-11-08'}),
  opportunity(3,{probability_percent:null,target_date:'2026-12-01'}),
  opportunity(4,{target_date:null}),opportunity(5,{target_date:'2026-02-30'}),
  opportunity(6,{currency:'USD',target_date:'2026-09-01'}),
 ];
 const payload={organizationId,rows,count:rows.length,truncated:false};
 const result=pulseCommerceSource(payload,organizationId,org,true);
 assert.equal(result?.forecast?.undated,2);
 const source=new URL(result!.entries[0].href,'http://localhost:3014');
 const expected={href:'/asteria/documents/automatisations?assistant_domain=commerce&assistant_intent=forecast&assistant_commerce_read=open&assistant_commerce_opportunity='+id(1),source:'pulse'};
 assert.deepEqual(commerceOpportunityReturn(org,source.searchParams),expected);
 source.searchParams.append('sourcePulseIntent','pipeline');
 assert.equal(commerceOpportunityReturn(org,source.searchParams),null);
 assert.deepEqual(result?.forecast?.months,[
  {month:'2026-10',weighted:250,href:'/asteria/commerce/previsions?forecastMonth=2026-10'},
  {month:'2026-11',weighted:0,href:'/asteria/commerce/previsions?forecastMonth=2026-11'},
  {month:'2026-12',weighted:null,href:'/asteria/commerce/previsions?forecastMonth=2026-12'},
 ]);
 assert.equal(pulseCommerceSource({...payload,truncated:true},organizationId,org,true)?.forecast?.months[0].weighted,null);
 assert.equal(pulseCommerceSource(payload,organizationId,org)?.forecast,null);
});

test('the exact opportunity returns from the Commerce drawer after F5 and survives a changed preview order',()=>{
 const rows=Array.from({length:9},(_,index)=>opportunity(index+1));
 const original=read([rows[8],...rows.slice(0,8)]);
 assert.ok(original);
 const detail=new URL(original.entries[0].href,'https://test.invalid');
 const origin=commerceOpportunityReturn(org,detail.searchParams);
 assert.equal(origin?.source,'pulse');
 assert.ok(origin?.href);
 const reloaded=new URL(new URL(origin.href,'https://test.invalid').href);
 assert.equal(reloaded.pathname,'/asteria/documents/automatisations');
 const selected=reloaded.searchParams.get('assistant_commerce_opportunity')??'';
 assert.equal(selected,id(9));
 const payload={organizationId,rows,count:rows.length,truncated:false};
 const changed=pulseCommerceSource(payload,organizationId,org,false,selected);
 assert.ok(changed);
 assert.equal(changed.entries.length,7);
 assert.equal(changed.entries[0].id,selected);
 assert.equal(changed.openCount,9);
 assert.deepEqual(pulseCommerceOpportunitySelection(changed,selected),{state:'confirmed',entry:changed.entries[0]});
 const closed=pulseCommerceSource({...payload,rows:[...rows.slice(0,8),{...rows[8],commercial_outcome:'won'}]},organizationId,org,false,selected);
 assert.ok(closed);
 assert.deepEqual(pulseCommerceOpportunitySelection(closed,selected),{state:'missing'});
 const restricted=pulseCommerceSource({...payload,rows:rows.slice(0,8),truncated:true},organizationId,org,false,selected);
 assert.ok(restricted);
 assert.deepEqual(pulseCommerceOpportunitySelection(restricted,selected),{state:'partial'});
 assert.deepEqual(pulseCommerceOpportunitySelection(restricted,'../other'),{state:'invalid'});
 assert.deepEqual(ambiguousPulseParameters(new URLSearchParams(`assistant_commerce_opportunity=${id(9)}&assistant_commerce_opportunity=${id(8)}`)),['assistant_commerce_opportunity']);
 detail.searchParams.append('opportunityId',id(7));
 assert.equal(commerceOpportunityReturn(org,detail.searchParams),null);
 const drawer=readFileSync('src/components/commerce/CommerceOpportunityDrawer.tsx','utf8');
 assert.match(drawer,/pulseAvailable=Boolean\(data&&active.*allowedModules.includes\('documents'\)/);
 assert.match(drawer,/requestedOrigin\?\.source==='pulse'&&!pulseAvailable\?null:requestedOrigin/);
});

test('Pulse opens the exact guarded AVV dossier from a selected opportunity and keeps quote and order reads distinct',async()=>{
 const record=id(9);
 const view=read([opportunity(9)]);
 assert.ok(view);
 const sourceRows=[
  {id:id(51),type:'quote',reference:'DEV-51',title:'Exact quote',status:'APPROVED',master:'private-reference'},
  {id:id(52),type:'order',reference:'CMD-52',title:'Exact order',status:'ACCEPTED'},
 ];
 const commercialSource={tenant:organizationId,opportunity:record,documents:sourceRows};
 const dossierPayload={opportunity:{id:record,reference:'OPP-09',title:'Review opportunity'},commercialSource};
 const expectedRequest=`/api/organizations/${org}/business?module=commerce&avvOpportunity=${record}&avvDocuments=1`;
 const requests:{path:string;init?:RequestInit}[]=[];
 const fetcher:typeof fetch=async(path,init)=>{
  requests.push({path:String(path),init});
  assert.equal(String(path),expectedRequest);
  return Response.json(dossierPayload);
 };
 const code=ts.transpileModule(readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
 }).outputText;
 const fallback=createRequire(import.meta.url);
 const link=({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children);
 const section=({children,title,action}:React.PropsWithChildren<{title?:string;action?:React.ReactNode}>)=>
  React.createElement('section',{'aria-label':title},children,action);
 type Dossier=Awaited<ReturnType<typeof commerce.readPulseCommerceDossier>>;
 type QueryResult={isSuccess?:boolean;isError?:boolean;isFetching?:boolean;isFetchedAfterMount?:boolean;data?:Dossier;error?:Error};
 type Query={queryKey:unknown[];enabled?:boolean;queryFn:(context:{signal:AbortSignal})=>Promise<unknown>};
 function render(params:URLSearchParams,language='EN',result:QueryResult={},flags:{foreign?:boolean;denyCommerce?:boolean}={}){
  const patches:Record<string,string>[]=[];
  const buttons=new Map<string,()=>void>();
  const links:string[]=[];
  let request:Query|undefined;
  const deps:Record<string,unknown>={
   'next/link':{default:(props:Parameters<typeof link>[0])=>{links.push(props.href);return link(props);}},
   'next/navigation':{useSearchParams:()=>params},
   '@tanstack/react-query':{useQuery:(query:Query)=>{
    if(query.queryKey[0]==='assistant-commerce-dossier'){request=query;return result;}
    if(query.queryKey[0]==='assistant-commerce-source')return {isSuccess:true,data:view};
    return {};
   },useMutation:()=>assert.fail('Reading an AVV dossier must not trigger inference or a mutation')},
   '@/components/p6/P6Primitives':{
    P6Button:({children,onClick}:React.PropsWithChildren<{onClick?:()=>void}>)=>{
     if(typeof children==='string'&&onClick)buttons.set(children,onClick);
     return React.createElement('button',{type:'button'},children);
    },P6CoverageNotice:section,P6PropertyGrid:()=>null,
   },
   '@/components/hr/HrReferenceUi':{HrSectionCard:section},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>)=>[readWorkspaceQuery(params,defaults),(patch:Record<string,string>)=>patches.push(patch)]},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:organizationId,slug:flags.foreign?'foreign':org},allowedModules:flags.denyCommerce?['documents']:['documents','commerce']})},
   '@/lib/business/assistantPreparationContext':preparationContext,'@/lib/business/assistantTopics':topics,
   '@/lib/business/assistantProjectFacts':projectFacts,'@/lib/business/documentReferences':references,
   '@/lib/business/assistantDocumentSearch':search,'@/lib/business/assistantAuditSource':audit,
   '@/lib/business/documentVersionPulseNavigation':versionNavigation,'@/lib/p6-ui/formatters':formats,
   '@/lib/business/assistantCommerceSource':{...commerce,readPulseCommerceDossier:(company:string,tenant:string,id:string,signal:AbortSignal)=>
    commerce.readPulseCommerceDossier(company,tenant,id,signal,fetcher)},
   '@/components/p6/p6CommercialDocumentsCopy':documentCopy,
  };
  const exports={} as {P6AssistantPreparation:React.ComponentType<{orgId:string}>};
  new Function('require','exports',code)((name:string)=>deps[name]??(name.startsWith('@/')?{}:fallback(name)),exports);
  const html=renderToStaticMarkup(React.createElement(exports.P6AssistantPreparation,{orgId:org}));
  return {html,request,patches,buttons,links};
 }
 const initialParams=new URLSearchParams('assistant_domain=commerce&assistant_intent=pipeline&assistant_commerce_read=open');
 const initial=render(initialParams);
 assert.equal(initial.request?.enabled,false);
 const inspect=initial.buttons.get('Prepare a review of this opportunity');
 assert.ok(inspect);
 inspect();
 assert.deepEqual(initial.patches,[{assistant_intent:'commercial-review',assistant_commerce_read:'open',assistant_commerce_opportunity:record}]);
 const reviewParams=new URLSearchParams(mergeWorkspaceQuery(initialParams,pulseWorkspaceDefaults,initial.patches[0]));
 const loading=render(reviewParams,'FR');
 assert.equal(loading.request?.enabled,true);
 assert.deepEqual(loading.request?.queryKey,['assistant-commerce-dossier',organizationId,org,record]);
 const signal=new AbortController().signal;
 assert.ok(loading.request);
 const dossier=await loading.request.queryFn({signal}) as Dossier;
 assert.deepEqual(requests,[{path:expectedRequest,init:{cache:'no-store',credentials:'same-origin',signal}}]);
 const fresh={isSuccess:true,isFetchedAfterMount:true,data:dossier};
 {
  const resolved=render(reviewParams,'EN',fresh);
  assert.match(resolved.html,/OPP-09 · Review opportunity/);
  assert.match(resolved.html,/Quote · DEV-51 · Exact quote.*Approved/);
  assert.match(resolved.html,/Order · CMD-52 · Exact order.*Accepted/);
  assert.ok(resolved.links.includes(`/${org}/commerce/workflow?avvOpportunityId=${record}`));
  assert.ok(resolved.links.some(href=>new URL(href,'https://test.invalid').searchParams.get('costingQuoteId')===id(51)));
  assert.ok(resolved.links.some(href=>new URL(href,'https://test.invalid').searchParams.get('orderSheetId')===id(52)));
  assert.doesNotMatch(resolved.html,/private-reference/);
  const back=resolved.buttons.get('Back to the pipeline');
  assert.ok(back);
  back();
  assert.deepEqual(resolved.patches,[{assistant_intent:'pipeline',assistant_commerce_read:'open',assistant_commerce_opportunity:record}]);
 }
 const fr=render(reviewParams,'FR',fresh);
 assert.match(fr.html,/Devis · DEV-51 · Exact quote.*Approuvé/);
 for(const stale of [{...fresh,isFetching:true},{...fresh,isFetchedAfterMount:false}]){
  assert.doesNotMatch(render(reviewParams,'EN',stale).html,/OPP-09|DEV-51|CMD-52/);
 }
 const denied=render(reviewParams,'FR',{isError:true,error:Error('COMMERCE_FORBIDDEN'),data:dossier});
 assert.match(denied.html,/La lecture des sources Commerce n’est pas autorisée/);
 assert.doesNotMatch(denied.html,/OPP-09|DEV-51|CMD-52/);
 for(const flags of [{foreign:true},{denyCommerce:true}]){
  const inaccessible=render(reviewParams,'EN',fresh,flags);
  assert.equal(inaccessible.request?.enabled,false);
  assert.doesNotMatch(inaccessible.html,/OPP-09|DEV-51|CMD-52/);
 }
 const duplicate=new URLSearchParams(reviewParams);
 duplicate.append('assistant_commerce_opportunity',id(99));
 assert.equal(render(duplicate).request?.enabled,false);
 const unavailable=render(reviewParams,'FR',{...fresh,data:{...dossier,documents:null}});
 assert.match(unavailable.html,/La liste des devis et commandes n’a pas pu être confirmée/);
 assert.doesNotMatch(unavailable.html,/Aucun devis ni commande accessible/);
 assert.match(render(reviewParams,'EN',{...fresh,data:{...dossier,documents:[]}}).html,/No accessible quote or order is linked/);
 const excerpt=render(reviewParams,'EN',{...fresh,data:{...dossier,documents:Array.from({length:11},(_,index)=>({
  ...dossier.documents![0],id:id(100+index),reference:'Excerpt '+(index+1),
 }))}});
 assert.match(excerpt.html,/Showing 10 of 11 records/);
 assert.doesNotMatch(excerpt.html,/Excerpt 11/);
 await assert.rejects(commerce.readPulseCommerceDossier(org,organizationId,record,signal,async()=>new Response(null,{status:403})),/COMMERCE_FORBIDDEN/);
 for(const damaged of [{...dossierPayload,opportunity:{...dossierPayload.opportunity,id:id(2)}},
  {...dossierPayload,commercialSource:{...commercialSource,tenant:'foreign'}},
  {...dossierPayload,commercialSource:{...commercialSource,documents:[sourceRows[0],sourceRows[0]]}}]){
  await assert.rejects(commerce.readPulseCommerceDossier(org,organizationId,record,signal,async()=>Response.json(damaged)),/COMMERCE_UNAVAILABLE/);
 }
 const aborted=new AbortController();
 await assert.rejects(commerce.readPulseCommerceDossier(org,organizationId,record,aborted.signal,async()=>{
  aborted.abort();return Response.json(dossierPayload);
 }),{name:'AbortError'});
});
