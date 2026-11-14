import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as continuity from '../../src/lib/business/commerceContinuity.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {getCommerceOpportunityDrawerCopy} from '../../src/components/commerce/commerceOpportunityDrawerCopy.ts';

const {commerceCockpitHref,commerceOpportunityHref,commerceOpportunityReturn}=continuity;
const id='7464f718-ace7-4090-93f0-8a5abd97699f';
const drawer=readFileSync('src/components/commerce/CommerceOpportunityDrawer.tsx','utf8');
const cockpit=readFileSync('src/components/p6/P6CommerceCockpit.tsx','utf8');

test('opportunity drawer localizes missing description without replacing stored content',()=>{
 assert.equal(getCommerceOpportunityDrawerCopy('EN').missing,'Not provided');
 assert.equal(getCommerceOpportunityDrawerCopy('FR').missing,'Non renseigné');
 assert.match(drawer,/data\.description\?\.trim\(\)\?data\.description:copy\.missing/);
 assert.match(drawer,/>\{copy\.openOrganization\}<\/Link>/);
 assert.doesNotMatch(drawer,/Return to organization/);
});

test('cockpit opportunity links carry only validated return context and restore its filters',()=>{
 const context={view:'alerts',search:'Atlas & NEXA',issue:'missingDate'};
 const href=commerceOpportunityHref('nexa-conseil',id,context);
 assert.equal(href,`/nexa-conseil/commerce/workflow?opportunityId=${id}&cockpitView=alerts&cockpitSearch=Atlas+%26+NEXA&cockpitIssue=missingDate`);
 assert.equal(commerceCockpitHref('nexa-conseil',context),'/nexa-conseil/commerce?view=alerts&search=Atlas+%26+NEXA&issue=missingDate');
 assert.match(cockpit,/const returnContext=\{view:tab,search,issue:context\.issue,from,through\}/);
 assert.match(cockpit,/commerceOpportunityHref\(orgId,row\.id,returnContext\)/);
 assert.match(drawer,/const returnLabels=\{forecast:copy\.returnForecast,cockpit:copy\.returnCockpit,document:copy\.returnDocument,pulse:copy\.returnPulse\}/);
 assert.match(drawer,/\{returnLabels\[origin\.source\]\}/);
});

test('return contract rejects arbitrary paths, unknown views, issues and control characters',()=>{
 assert.equal(commerceCockpitHref('NEXA',{view:'https://evil.test',search:'ok\nno',issue:'admin'}),'/NEXA/commerce');
 assert.equal(commerceOpportunityHref('NEXA',id,{view:'summary',search:'client'}),`/NEXA/commerce/workflow?opportunityId=${id}&cockpitView=summary&cockpitSearch=client`);
 assert.equal(commerceOpportunityHref('NEXA','legacy-id',{view:'summary'}),null);
});

test('origin is explicit and validated without accepting arbitrary return paths',()=>{
 assert.deepEqual(commerceOpportunityReturn('nexa-conseil',new URLSearchParams('forecastOrigin=1&forecastSearch=Atlas+%26+NEXA&forecastIssue=missingDate&cockpitView=alerts')),{
  source:'forecast',href:'/nexa-conseil/commerce/previsions?forecastSearch=Atlas+%26+NEXA&forecastIssue=missingDate',
 });
 assert.deepEqual(commerceOpportunityReturn('nexa-conseil',new URLSearchParams('cockpitView=alerts&cockpitIssue=missingDate')),{
  source:'cockpit',href:'/nexa-conseil/commerce?view=alerts&issue=missingDate',
 });
 assert.equal(commerceOpportunityReturn('nexa-conseil',new URLSearchParams('returnTo=https://evil.test&cockpitView=admin')),null);
});

test('a refused exact read keeps the localized forecast return without exposing record actions',async()=>{
 const source=ts.transpileModule(drawer,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports:Record<string,unknown>={};
 type QueryOptions={queryFn:(options:{signal:AbortSignal})=>Promise<unknown>};
 let request:QueryOptions['queryFn']|undefined;
 let error:Error|null=null;
 const dependencies:Record<string,unknown>={
  'next/link':{default:({children,href}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
  'next/navigation':{useSearchParams:()=>new URLSearchParams('forecastOrigin=1&forecastSearch=Atlas&forecastIssue=missingDate')},
  '@tanstack/react-query':{useQuery:({queryFn}:QueryOptions)=>{request=queryFn;return {isError:Boolean(error),isPending:!error,error};}},
  '@/components/golden/GoldenPage':{goldenSecondaryButtonClassName:''},
  '@/components/p6/P6Primitives':{
   P6Drawer:({children}:React.PropsWithChildren)=>React.createElement('section',null,children),
   P6Button:({children}:React.PropsWithChildren)=>React.createElement('button',null,children),
   P6EmptyState:({description,action}:{description:string;action:React.ReactNode})=>React.createElement('div',null,description,action),
  },
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=> 'EN'},
  '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:'nexa-id',slug:'nexa-conseil'},allowedModules:['commerce','projects']})},
  '@/lib/business/commerceContinuity':continuity,
  '@/lib/p6-ui/formatters':formatters,
  './commerceOpportunityDrawerCopy':{getCommerceOpportunityDrawerCopy},
 };
 const require=createRequire(import.meta.url);
 new Function('require','exports','fetch',source)((name:string)=>dependencies[name]??require(name),exports,async(url:string)=>{
  assert.match(url,new RegExp('opportunityDetail='+id+'$'));
  return new Response(null,{status:403});
 });
 const render=()=>renderToStaticMarkup(React.createElement(exports.CommerceOpportunityDrawer as React.ComponentType<Record<string,unknown>>,{
  orgId:'nexa-conseil',opportunityId:id,canOpenAvv:true,onClose:()=>{},
 }));
 assert.match(render(),/Loading the opportunity/);
 assert.ok(request);
 await assert.rejects(request({signal:AbortSignal.timeout(1000)}),cause=>{
  assert.ok(cause instanceof Error);
  error=cause;
  return cause.message==='OPPORTUNITY_DETAIL_OUT_OF_SCOPE';
 });
 const html=render();
 assert.match(html,/href="\/nexa-conseil\/commerce\/previsions\?forecastSearch=Atlas&amp;forecastIssue=missingDate">Return to forecasts/);
 assert.match(html,/This opportunity is unavailable in the active organization/);
 assert.doesNotMatch(html,/Retry|Open organization|Open presales dossier|Open linked project/);
});

test('the mounted AVV launch carries a fresh exact Pulse or forecast origin through reload and return',()=>{
 const source=ts.transpileModule(drawer,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const org='nexa-conseil',fallback=createRequire(import.meta.url);
 const panel=({children,description}:React.PropsWithChildren<{description?:string}>)=>React.createElement('section',null,description,children);
 const defaults={avvOpportunityId:'',opportunityId:''};
 const fakeDetail={id,code:'OPP-84',title:'Exact opportunity',linkedPartyId:null,linkedProjectId:null};
 function mount(params:URLSearchParams,options:{language?:'FR'|'EN';denied?:boolean;old?:boolean;documents?:boolean;tenant?:string}={}){
  const exports={} as {CommerceOpportunityDrawer:React.ComponentType<{orgId:string;opportunityId:string;canOpenAvv:boolean;onClose:()=>void}>};
  const dependencies:Record<string,unknown>={
   'next/link':{default:({children,href}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
   'next/navigation':{useSearchParams:()=>params},
   '@tanstack/react-query':{useQuery:()=>options.denied?{isError:true,error:Error('OPPORTUNITY_DETAIL_OUT_OF_SCOPE'),data:fakeDetail}:
    {isSuccess:true,isFetchedAfterMount:!options.old,data:fakeDetail}},
   '@/components/golden/GoldenPage':{},'@/components/p6/P6Primitives':{P6Drawer:panel,P6EmptyState:panel,P6PropertyGrid:()=>null},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>options.language??'EN'},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:'fixture-tenant',slug:options.tenant??org},allowedModules:options.documents===false?['commerce']:['commerce','documents']})},
   '@/lib/business/commerceContinuity':continuity,'@/lib/p6-ui/formatters':formatters,'./commerceOpportunityDrawerCopy':{getCommerceOpportunityDrawerCopy},
  };
  new Function('require','exports',source)((name:string)=>dependencies[name]??fallback(name),exports);
  return renderToStaticMarkup(React.createElement(exports.CommerceOpportunityDrawer,{orgId:org,opportunityId:id,canOpenAvv:true,onClose:()=>{}}));
 }
 const pulse=new URLSearchParams({opportunityId:id,sourcePulseIntent:'forecast'});
 const launch=mount(pulse).match(/href="([^"]+)"[^>]*>Open presales dossier<\/a>/)?.[1]?.replaceAll('&amp;','&');
 assert.ok(launch);
 const reload=new URL(launch,'https://example.invalid');
 assert.equal(reload.pathname,`/${org}/commerce/workflow`);
 assert.deepEqual(readWorkspaceQuery(reload.searchParams,defaults),{avvOpportunityId:id,opportunityId:id});
 assert.equal(reload.searchParams.get('sourcePulseIntent'),'forecast');
 const back=new URLSearchParams(mergeWorkspaceQuery(reload.searchParams,defaults,{avvOpportunityId:''}));
 assert.deepEqual(readWorkspaceQuery(back,defaults),{avvOpportunityId:'',opportunityId:id});
 const restored=mount(back);
 assert.match(restored,new RegExp(`assistant_intent=forecast[^\"]+assistant_commerce_opportunity=${id}`));
 assert.match(mount(back,{language:'FR'}),/Revenir aux sources Pulse/);
 assert.doesNotMatch(mount(pulse,{documents:false}),/sourcePulseIntent=|Back to Pulse sources/);
 for(const denied of [{denied:true},{old:true},{tenant:'foreign'}])assert.doesNotMatch(mount(pulse,denied),/Open presales dossier|Back to Pulse sources/);
 assert.doesNotMatch(mount(new URLSearchParams(`${pulse}&sourcePulseIntent=pipeline`)),/sourcePulseIntent=|Back to Pulse sources/);
 assert.doesNotMatch(mount(new URLSearchParams({opportunityId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',sourcePulseIntent:'forecast'})),/sourcePulseIntent=|Back to Pulse sources/);
 const forecast=new URLSearchParams({opportunityId:id,forecastOrigin:'1',forecastSearch:'Atlas & NEXA',forecastIssue:'missingDate',forecastMonth:'2026-11'});
 assert.doesNotMatch(mount(forecast,{tenant:'foreign'}),/Return to forecasts/);
 const forecastLaunch=mount(forecast).match(/href="([^"]+)"[^>]*>Open presales dossier<\/a>/)?.[1]?.replaceAll('&amp;','&');
 assert.ok(forecastLaunch);
 const reopened=new URL(forecastLaunch,'https://example.invalid');
 assert.equal(reopened.searchParams.get('avvOpportunityId'),id);
 const forecastBack=commerceOpportunityReturn(org,new URLSearchParams(mergeWorkspaceQuery(reopened.searchParams,defaults,{avvOpportunityId:''})));
 assert.deepEqual(forecastBack,{source:'forecast',href:`/${org}/commerce/previsions?forecastSearch=Atlas+%26+NEXA&forecastIssue=missingDate&forecastMonth=2026-11`});
});
