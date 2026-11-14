import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as continuity from '../../src/lib/business/commerceContinuity.ts';
import {getCommerceOpportunityDrawerCopy} from '../../src/components/commerce/commerceOpportunityDrawerCopy.ts';

const org='asteria-industries';
const opportunity='f5000000-0000-4000-8000-000000000001';
const party='f5000000-0000-4000-8000-000000000002';
const other='f5000000-0000-4000-8000-000000000003';
const scope={view:'analysis',search:'Projet Atlas',issue:'missingDate',from:'2026-01-01',through:'2026-10-31',
 geoCountry:'France',geoContinent:'Europe',geoRegion:'11',geoMetric:'opportunities',geoAssignment:'assigned',geoCountrySearch:'fr',geoCountrySort:'value',
 geoTable:new URLSearchParams({search:'robot',sort:'region',direction:'desc',filters:'{"title":{"text":"Ligne"}}'}).toString()};

const opportunityUrl=new URL(continuity.commerceOpportunityHref(org,opportunity,scope)??'', 'https://test.invalid');
const source=readFileSync(new URL('../../src/components/commerce/CommerceOpportunityDrawer.tsx',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;

function mount(language:'FR'|'EN',options:{tenant?:string;switching?:boolean;placeholder?:boolean;fetching?:boolean;denied?:boolean;params?:URLSearchParams;recordId?:string}={}) {
 const {tenant=org,switching,placeholder,fetching,denied,params=opportunityUrl.searchParams,recordId=opportunity}=options;
 const fallback=createRequire(import.meta.url);
 const data={id:recordId,linkedPartyId:party,linkedProjectId:null,code:'OPP-ATLAS',title:'Atlas robotics',description:'Exact row fixture'};
 let enabled: boolean|undefined;
 const dependencies:Record<string,unknown>={
  'next/link':{default:({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
  'next/navigation':{useSearchParams:()=>params},
  '@tanstack/react-query':{useQuery:(settings:{enabled?:boolean})=>{
   enabled=settings.enabled;
   return denied?{isError:true,error:new Error('OPPORTUNITY_DETAIL_OUT_OF_SCOPE')}:
    {data,isSuccess:true,isFetching:fetching,isPlaceholderData:placeholder};
  }},
  '@/components/golden/GoldenPage':{},
  '@/components/p6/P6Primitives':{
   P6Drawer:({title,children}:React.PropsWithChildren<{title:string}>)=>React.createElement('section',{'aria-label':title},children),
   P6PropertyGrid:()=>null,
   P6EmptyState:({description}:{description:string})=>React.createElement('p',null,description),
  },
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
  '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:'tester',slug:tenant},switching,allowedModules:['commerce']})},
  '@/lib/business/commerceContinuity':continuity,
  './commerceOpportunityDrawerCopy':{getCommerceOpportunityDrawerCopy},
 };
 const exports:Record<string,React.ComponentType<Record<string,unknown>>>={};
 new Function('require','exports',compiled)((id:string)=>dependencies[id]??fallback(id),exports);
 const html=renderToStaticMarkup(React.createElement(exports.CommerceOpportunityDrawer,{orgId:org,opportunityId:opportunity,canOpenAvv:false,onClose:()=>{}}));
 return {html,enabled};
}

test('the active opportunity opens its exact linked party and the party restores geographic scope after refresh',()=>{
 assert.equal(opportunityUrl.pathname,`/${org}/commerce/workflow`);
 const {html,enabled}=mount('EN');
 assert.equal(enabled,true);
 const rendered=html.match(/href="([^"]+)"[^>]*>Open organization<\/a>/)?.[1]?.replaceAll('&amp;','&');
 assert.ok(rendered);
 const partyUrl=new URL(rendered,'https://test.invalid');
 assert.equal(partyUrl.pathname,`/${org}/commerce/tiers`);
 assert.equal(partyUrl.searchParams.get('partyId'),party);
 assert.equal(partyUrl.searchParams.get('mapParty'),party);
 const returnHref=continuity.commerceMapPartyReturnHref(org,party,new URL(partyUrl.href).searchParams);
 assert.equal(returnHref,continuity.commerceCockpitHref(org,scope));
 assert.equal(continuity.commerceMapPartyReturnHref(org,other,partyUrl.searchParams),null);
 assert.match(mount('FR').html,/Ouvrir l’organisation/);
});

test('a stale or refused opportunity cannot emit source links, and an ambiguous map does not carry a return',()=>{
 const denied=mount('EN',{denied:true});
 assert.match(denied.html,/This opportunity is unavailable in the active organization/);
 for(const {html} of [denied,mount('EN',{tenant:'nexa'}),mount('EN',{switching:true}),mount('EN',{fetching:true}),mount('EN',{placeholder:true}),mount('EN',{recordId:other})]){
  assert.doesNotMatch(html,/Open organization|mapParty=|Atlas robotics/);
 }
 assert.equal(mount('EN',{tenant:'nexa'}).enabled,false);
 assert.equal(mount('EN',{switching:true}).enabled,false);
 const ambiguous=new URLSearchParams(opportunityUrl.searchParams);
 ambiguous.append('cockpitGeoCountry','USA');
 assert.equal(continuity.commerceOpportunityLinkedPartyHref(org,opportunity,party,ambiguous),continuity.commercePartyHref(org,party));
 ambiguous.delete('cockpitGeoCountry');
 assert.equal(continuity.commerceOpportunityLinkedPartyHref(org,opportunity,party,ambiguous),continuity.commercePartyHref(org,party));
 const otherOpportunity=new URLSearchParams(opportunityUrl.searchParams);
 otherOpportunity.set('opportunityId',other);
 assert.equal(continuity.commerceOpportunityLinkedPartyHref(org,opportunity,party,otherOpportunity),continuity.commercePartyHref(org,party));
 const plain=new URLSearchParams({opportunityId:opportunity});
 const validParty=continuity.commercePartyHref(org,party);
 assert.ok(validParty);
 assert.ok(mount('EN',{params:plain}).html.includes(validParty.replaceAll('&','&amp;')));
});
