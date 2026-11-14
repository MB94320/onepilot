import {dateDay} from './calendar.ts';

const canonicalId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type TenantReference={id:string;slug:string|null};

export function commerceRecordId(value:unknown){
 return typeof value==='string'&&canonicalId.test(value)?value.toLowerCase():null;
}

export function commercePartyHref(orgId:string,partyId:unknown){
 const id=commerceRecordId(partyId);
 return orgId&&id?`/${encodeURIComponent(orgId)}/commerce/tiers?entityView=organizations&partyId=${id}`:null;
}

export type CommercePartyOpportunity={id:string;code:string;title:string};
export type CommerceOpportunityDetail=CommercePartyOpportunity&{description:string|null;linkedPartyId:string|null;linkedProjectId:string|null};

export type CommerceCockpitReturnContext={view?:unknown;search?:unknown;issue?:unknown;from?:unknown;through?:unknown};
const commerceCockpitViews=new Set(['summary','charts','analysis','alerts']);
const commerceCockpitIssues=new Set(['missingDate','missingClient','missingRevenue','missingProbability']);
export function commerceCockpitDay(value:unknown){
 if(typeof value!=='string')return '';
 try{dateDay(value);return value;}catch{return '';}
}

export function commerceCockpitPeriodMatches(createdAt:string,from:string,through:string){
 if(!from&&!through)return true;
 const created=commerceCockpitDay(createdAt.slice(0,10));
 return Boolean(created&&(!from||created>=from)&&(!through||created<=through));
}

export function commerceCockpitContext(context:CommerceCockpitReturnContext={}){
 const view=typeof context.view==='string'&&commerceCockpitViews.has(context.view)?context.view:'';
 const search=typeof context.search==='string'&&context.search.length<=120&&!/[\u0000-\u001f]/.test(context.search)?context.search:'';
 const issue=typeof context.issue==='string'&&commerceCockpitIssues.has(context.issue)?context.issue:'';
 const from=commerceCockpitDay(context.from),through=commerceCockpitDay(context.through);
 return {view,search,issue,from,through};
}

export function commerceOpportunityHref(orgId:string,opportunityId:unknown,returnContext:CommerceCockpitReturnContext={}){
 const id=commerceRecordId(opportunityId);
 if(!orgId||!id)return null;
 const query=new URLSearchParams({opportunityId:id});
 const context=commerceCockpitContext(returnContext);
 if(context.view)query.set('cockpitView',context.view);
 if(context.search)query.set('cockpitSearch',context.search);
 if(context.issue)query.set('cockpitIssue',context.issue);
 if(context.from)query.set('cockpitFrom',context.from);
 if(context.through)query.set('cockpitThrough',context.through);
 return `/${encodeURIComponent(orgId)}/commerce/workflow?${query.toString()}`;
}

/** Rebuild only the known cockpit query contract; never accept an arbitrary return URL. */
export function commerceCockpitHref(orgId:string,context:CommerceCockpitReturnContext={}){
 if(!orgId)return null;
 const safe=commerceCockpitContext(context),query=new URLSearchParams();
 if(safe.view)query.set('view',safe.view);
 if(safe.search)query.set('search',safe.search);
 if(safe.issue)query.set('issue',safe.issue);
 if(safe.from)query.set('from',safe.from);
 if(safe.through)query.set('through',safe.through);
 return `/${encodeURIComponent(orgId)}/commerce${query.size?`?${query.toString()}`:''}`;
}

export function commerceForecastOpportunityHref(orgId:string,opportunityId:unknown,search:string,issue:string) {
 const href=commerceOpportunityHref(orgId,opportunityId);
 if(!href)return null;
 const context=commerceCockpitContext({search,issue});
 const query=new URLSearchParams({forecastOrigin:'1'});
 if(context.search)query.set('forecastSearch',context.search);
 if(context.issue)query.set('forecastIssue',context.issue);
 return href+'&'+query.toString();
}

export function commerceForecastReturnHref(orgId:string,params:Pick<URLSearchParams,'get'>) {
 if(!orgId||params.get('forecastOrigin')!=='1')return null;
 const context=commerceCockpitContext({search:params.get('forecastSearch'),issue:params.get('forecastIssue')});
 const query=new URLSearchParams();
 if(context.search)query.set('forecastSearch',context.search);
 if(context.issue)query.set('forecastIssue',context.issue);
 const suffix=query.toString();
 return '/'+encodeURIComponent(orgId)+'/commerce/previsions'+(suffix?'?'+suffix:'');
}

function cockpitOriginContext(params:Pick<URLSearchParams,'get'>){
 return commerceCockpitContext({view:params.get('cockpitView'),search:params.get('cockpitSearch'),issue:params.get('cockpitIssue'),from:params.get('cockpitFrom'),through:params.get('cockpitThrough')});
}

export function commerceOpportunityReturn(orgId:string,params:Pick<URLSearchParams,'get'>) {
 const forecast=commerceForecastReturnHref(orgId,params);
 if(forecast)return {href:forecast,source:'forecast'} as const;
 const context=cockpitOriginContext(params);
 const cockpit=commerceCockpitHref(orgId,context);
 return cockpit&&(context.view||context.search||context.issue||context.from||context.through)?{href:cockpit,source:'cockpit'} as const:null;
}

export function commerceAvvHref(orgId:string,opportunityId:unknown){
 const id=commerceRecordId(opportunityId);
 return orgId&&id?`/${encodeURIComponent(orgId)}/commerce/workflow?avvOpportunityId=${id}`:null;
}

export function commerceOpportunityAvvHref(orgId:string,opportunityId:unknown,params:Pick<URLSearchParams,'get'>){
 const avvHref=commerceAvvHref(orgId,opportunityId);
 if(!avvHref)return null;
 const opportunityHref=params.get('forecastOrigin')==='1'
  ?commerceForecastOpportunityHref(orgId,opportunityId,params.get('forecastSearch')??'',params.get('forecastIssue')??'')
  :commerceOpportunityHref(orgId,opportunityId,cockpitOriginContext(params));
 return opportunityHref?avvHref+'&'+opportunityHref.slice(opportunityHref.indexOf('?')+1):null;
}

export function avvProjectHref(orgId:string,projectId:unknown,activeTenant:TenantReference|null,allowedModules:readonly string[]){
 if(!orgId||!activeTenant||(activeTenant.id!==orgId&&activeTenant.slug!==orgId)||!allowedModules.includes('projects')||typeof projectId!=='string'||!canonicalId.test(projectId))return null;
 return `/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId.toLowerCase())}`;
}

export function commerceOrderVersionOffset(value:unknown){
 const offset=typeof value==='string'&&/^\d+$/.test(value)?Number(value):0;
 return Number.isInteger(offset)&&offset<=2_147_483_647&&offset%10===0?offset:0;
}

export function commerceOrderQuoteHref(orgId:string,quoteId:unknown,orderId:unknown,orderVersion:unknown,orderOffset:number,costingVersion:unknown){
 const quote=commerceRecordId(quoteId),order=commerceRecordId(orderId),version=commerceRecordId(orderVersion),costing=commerceRecordId(costingVersion);
 if(!orgId||!quote||!order||!version||!costing)return null;
 const query=new URLSearchParams({section:'documents',type:'quote',costingQuoteId:quote,costingVersionId:costing,quoteOrigin:'order',sourceOrderId:order,sourceOrderVersion:version});
 const offset=commerceOrderVersionOffset(String(orderOffset));
 if(offset)query.set('sourceOrderOffset',String(offset));
 return `/${encodeURIComponent(orgId)}/commerce/workflow?${query}`;
}

export function commerceQuoteOrderReturnHref(orgId:string,params:Pick<URLSearchParams,'get'>){
 const order=commerceRecordId(params.get('sourceOrderId')),version=commerceRecordId(params.get('sourceOrderVersion'));
 if(!orgId||params.get('quoteOrigin')!=='order'||!order||!version)return null;
 const query=new URLSearchParams({section:'documents',type:'order',orderSheetId:order,orderVersionId:version});
 const offset=commerceOrderVersionOffset(params.get('sourceOrderOffset'));
 if(offset)query.set('orderVersionOffset',String(offset));
 return `/${encodeURIComponent(orgId)}/commerce/workflow?${query}`;
}

/** Resolve a known source version only from the authorized quote pages. */
export async function readCommerceCostingReference<T extends {
 quote:{id:string};versions:readonly {id:string;quote_id:string}[];versionsTotal:number;
}>(quoteId:string,requestedVersionId:string,readPage:(offset:number)=>Promise<T>,signal:AbortSignal){
 const target=commerceRecordId(requestedVersionId);
 if(!target)return null;
 let firstTotal:number|undefined;
 for(let offset=0;offset<500;offset+=10){
  signal.throwIfAborted();
  const page=await readPage(offset);
  signal.throwIfAborted();
  if(page.quote.id!==quoteId||!Number.isSafeInteger(page.versionsTotal)||page.versionsTotal<0||page.versions.some(version=>version.quote_id!==quoteId))throw Error('COSTING_SCOPE_UNAVAILABLE');
  firstTotal??=page.versionsTotal;
  if(firstTotal!==page.versionsTotal||page.versions.length!==Math.min(10,Math.max(0,page.versionsTotal-offset)))throw Error('COSTING_SCOPE_UNAVAILABLE');
  if(page.versions.some(version=>version.id===target))return page;
  if(offset+10>=page.versionsTotal)return null;
 }
 return null;
}
