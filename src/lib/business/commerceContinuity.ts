import {EXTERNAL_ORGANIZATION_ROLES,type ExternalOrganizationRole} from '../canonical/models.ts';
import {p6CountrySearch,p6CountrySort,resolveP6Country} from '../p6-ui/worldGeography.ts';
import {dateDay} from './calendar.ts';
import {commerceMapAssignment} from './commerceGeography.ts';
import {commercialDocumentPageSize,commercialDocumentSearchLimit} from './commercialDocumentRegister.ts';
import {commercialForecastDateScope,type ForecastDateQuery} from './commercialForecast.ts';

const canonicalId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type TenantReference={id:string;slug:string|null};

export function commerceRecordId(value:unknown){
 return typeof value==='string'&&canonicalId.test(value)?value.toLowerCase():null;
}

export function commercePartyHref(orgId:string,partyId:unknown){
 const id=commerceRecordId(partyId);
 return orgId&&id?`/${encodeURIComponent(orgId)}/commerce/tiers?entityView=organizations&partyId=${id}`:null;
}

const commercePartyScopeFields={
 partyRole:120,
 'table.organizations.search':120,
 'table.organizations.view':12,
 'table.organizations.filters':2500,
 'table.organizations.sort':20,
 'table.organizations.direction':4,
 'table.party-opportunities.search':120,
 'table.party-opportunities.sort':20,
 'table.party-opportunities.direction':4,
} as const;
type PartySearch=Pick<URLSearchParams,'getAll'>;

function singlePartyContextValue(params:PartySearch,key:string){
 const values=params.getAll(key);
 return values.length===1?values[0]:null;
}

function commercePartyScope(params:PartySearch,role?:string){
 const scope=new URLSearchParams();
 for(const [key,limit] of Object.entries(commercePartyScopeFields)){
  const value=key==='partyRole'&&params.getAll(key).length===0?role:singlePartyContextValue(params,key);
  if(!value||value.length>limit||/[\u0000-\u001f\u007f]/.test(value))continue;
  if(key==='partyRole'&&value!=='all'&&!EXTERNAL_ORGANIZATION_ROLES.includes(value as ExternalOrganizationRole))continue;
  if(key==='table.organizations.view'&&value!=='table'&&value!=='cards')continue;
  if(key.endsWith('.direction')&&value!=='asc'&&value!=='desc')continue;
  scope.set(key,value);
 }
 return scope;
}

function commercePartyOrigin(params:PartySearch,opportunityId:unknown){
 const id=commerceRecordId(singlePartyContextValue(params,'sourcePartyId'));
 const opportunity=commerceRecordId(singlePartyContextValue(params,'sourcePartyOpportunity'));
 if(!id||!opportunity||opportunity!==commerceRecordId(opportunityId))return null;
 const rawScope=singlePartyContextValue(params,'sourcePartyScope');
 const scope=rawScope&&rawScope.length<=8000?commercePartyScope(new URLSearchParams(rawScope)):new URLSearchParams();
 return {id,opportunity,scope};
}

function commercePartyOriginParams(origin:NonNullable<ReturnType<typeof commercePartyOrigin>>){
 const query=new URLSearchParams({sourcePartyId:origin.id,sourcePartyOpportunity:origin.opportunity});
 const scope=origin.scope.toString();
 if(scope&&scope.length<=8000)query.set('sourcePartyScope',scope);
 return query;
}

export function commercePartyOpportunityHref(orgId:string,partyId:unknown,opportunityId:unknown,params:PartySearch,role:string){
 const href=commerceOpportunityHref(orgId,opportunityId);
 const id=commerceRecordId(partyId),opportunity=commerceRecordId(opportunityId);
 if(!href||!id||!opportunity)return null;
 return href+'&'+commercePartyOriginParams({id,opportunity,scope:commercePartyScope(params,role)});
}

export function commercePartyOpportunityReturnHref(orgId:string,opportunityId:unknown,linkedPartyId:unknown,params:PartySearch){
 const origin=commercePartyOrigin(params,opportunityId);
 if(!origin||commerceRecordId(linkedPartyId)!==origin.id)return null;
 const href=commercePartyHref(orgId,origin.id),scope=origin.scope.toString();
 return href?(scope?href+'&'+scope:href):null;
}

export type CommercePartyOpportunity={id:string;code:string;title:string};
export type CommerceOpportunityDetail = CommercePartyOpportunity & {
 description: string | null;
 linkedPartyId: string | null;
 linkedProjectId: string | null;
 estimatedRevenue: number | null;
 currency: string | null;
 probability: number | null;
 targetDate: string | null;
};

export type CommerceCockpitReturnContext={view?:unknown;search?:unknown;issue?:unknown;from?:unknown;through?:unknown;party?:unknown;geoCountry?:unknown;geoContinent?:unknown;geoCountrySearch?:unknown;geoCountrySort?:unknown;geoRegion?:unknown;geoMetric?:unknown;geoAssignment?:unknown;geoTable?:unknown};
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

const mapTableFields={search:120,filters:1000,sort:12,direction:4,page:9,density:11} as const;
export function commerceMapTableContext(search:Pick<URLSearchParams,'getAll'>,prefix='table.commerce-map-opportunities.'){
 const context=new URLSearchParams();
 for(const [key,limit] of Object.entries(mapTableFields)){
  const values=search.getAll(prefix+key);
  const value=values.length===1?values[0]:'';
  if(!value||value.length>limit||/[\u0000-\u001f\u007f]/.test(value))continue;
  if(key==='direction'&&value!=='asc'&&value!=='desc')continue;
  if(key==='page'&&!/^[1-9][0-9]{0,8}$/.test(value))continue;
  if(key==='sort'&&!['title','amount','source','region','contribution'].includes(value))continue;
  if(key==='density'&&value!=='comfortable'&&value!=='compact')continue;
  context.set(key,value);
 }
 return context;
}

export function commerceCockpitContext(context:CommerceCockpitReturnContext={}){
 const view=typeof context.view==='string'&&commerceCockpitViews.has(context.view)?context.view:'';
 const search=typeof context.search==='string'&&context.search.length<=120&&!/[\u0000-\u001f]/.test(context.search)?context.search:'';
 const issue=typeof context.issue==='string'&&commerceCockpitIssues.has(context.issue)?context.issue:'';
 const from=commerceCockpitDay(context.from),through=commerceCockpitDay(context.through);
 const party=commerceRecordId(context.party);
 const country=view==='analysis'&&typeof context.geoCountry==='string'?resolveP6Country(context.geoCountry):null;
 const geoCountry=country?.alpha3??'';
 const geoContinent=country&&context.geoContinent===country.continent?country.continent:'';
 const geoCountrySearch=geoCountry?p6CountrySearch(context.geoCountrySearch):'';
 const geoCountrySort=geoCountry&&p6CountrySort(context.geoCountrySort)==='value'?'value':'';
 const geoRegion=geoCountry&&typeof context.geoRegion==='string'&&/^[A-Za-z0-9-]{1,20}$/.test(context.geoRegion)?context.geoRegion:'';
 const geoMetric=view==='analysis'&&context.geoMetric==='opportunities'?'opportunities':'';
 const geoAssignment=geoCountry?commerceMapAssignment(context.geoAssignment):'';
 const geoTable=geoCountry&&typeof context.geoTable==='string'&&context.geoTable.length<=4000
  ?commerceMapTableContext(new URLSearchParams(context.geoTable),'').toString():'';
 return {view,search,issue,from,through,...(party?{party}:{}),...(geoCountry?{geoCountry}:{}),...(geoRegion?{geoRegion}:{}),...(geoMetric?{geoMetric}:{}),...(geoAssignment?{geoAssignment}:{}),...(geoTable?{geoTable}:{}),...(geoContinent?{geoContinent}:{}),...(geoCountrySearch?{geoCountrySearch}:{}),...(geoCountrySort?{geoCountrySort}:{})};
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
 if(context.party)query.set('cockpitParty',context.party);
 if(context.geoCountry)query.set('cockpitGeoCountry',context.geoCountry);
 if(context.geoRegion)query.set('cockpitGeoRegion',context.geoRegion);
 if(context.geoMetric)query.set('cockpitGeoMetric',context.geoMetric);
 if(context.geoAssignment)query.set('cockpitGeoAssignment',context.geoAssignment);
 if(context.geoTable)query.set('cockpitGeoTable',context.geoTable);
 if(context.geoContinent)query.set('cockpitGeoContinent',context.geoContinent);
 if(context.geoCountrySearch)query.set('cockpitGeoCountrySearch',context.geoCountrySearch);
 if(context.geoCountrySort)query.set('cockpitGeoCountrySort',context.geoCountrySort);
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
 if(safe.party)query.set('party',safe.party);
 if(safe.geoCountry)query.set('geoCountry',safe.geoCountry);
 if(safe.geoRegion)query.set('geoRegion',safe.geoRegion);
 if(safe.geoMetric)query.set('geoMetric',safe.geoMetric);
 if(safe.geoAssignment)query.set('geoAssignment',safe.geoAssignment);
 if(safe.geoTable)for(const [key,value] of new URLSearchParams(safe.geoTable))query.set('table.commerce-map-opportunities.'+key,value);
 if(safe.geoContinent)query.set('geoContinent',safe.geoContinent);
 if(safe.geoCountrySearch)query.set('geoCountrySearch',safe.geoCountrySearch);
 if(safe.geoCountrySort)query.set('geoCountrySort',safe.geoCountrySort);
 return `/${encodeURIComponent(orgId)}/commerce${query.size?`?${query.toString()}`:''}`;
}

/** Only carry geography for the exact organization that supplied the map data. */
export function commerceMapPartyHref(orgId:string,partyId:unknown,context:CommerceCockpitReturnContext){
 const id=commerceRecordId(partyId);
 const href=commercePartyHref(orgId,id);
 const scope=commerceCockpitContext(context);
 if(!id||!href||!scope.geoCountry)return href;
 const cockpit=commerceCockpitHref(orgId,scope);
 return cockpit?href+'&'+new URLSearchParams({mapParty:id,mapScope:cockpit.slice(cockpit.indexOf('?')+1)}):href;
}

export function commerceMapPartyReturnHref(orgId:string,visiblePartyId:unknown,search:PartySearch){
 const party=commerceRecordId(visiblePartyId);
 if(!party||commerceRecordId(singlePartyContextValue(search,'partyId'))!==party
    ||commerceRecordId(singlePartyContextValue(search,'mapParty'))!==party)return null;
 const raw=singlePartyContextValue(search,'mapScope');
 if(!raw||raw.length>8000)return null;
 const params=new URLSearchParams(raw);
 const value=(key:string)=>singlePartyContextValue(params,key);
 const context=commerceCockpitContext({
  view:value('view'),search:value('search'),issue:value('issue'),from:value('from'),through:value('through'),party:value('party'),
  geoCountry:value('geoCountry'),geoRegion:value('geoRegion'),geoMetric:value('geoMetric'),geoAssignment:value('geoAssignment'),
  geoContinent:value('geoContinent'),geoCountrySearch:value('geoCountrySearch'),geoCountrySort:value('geoCountrySort'),
  geoTable:commerceMapTableContext(params).toString(),
 });
 return context.geoCountry?commerceCockpitHref(orgId,context):null;
}

export function commerceOpportunityLinkedPartyHref(orgId:string,opportunityId:unknown,partyId:unknown,params:Pick<URLSearchParams,'get'|'getAll'>){
 const party=commercePartyHref(orgId,partyId);
 const opportunity=commerceRecordId(opportunityId);
 if(!party||!opportunity||commerceRecordId(singlePartyContextValue(params,'opportunityId'))!==opportunity)return party;
 const ambiguous=['View','Search','Issue','From','Through','GeoCountry','GeoRegion','GeoContinent','GeoCountrySearch','GeoCountrySort','GeoMetric','GeoAssignment','GeoTable']
  .some(key=>params.getAll('cockpit'+key).length>1);
 if(ambiguous||commerceOpportunityReturn(orgId,params)?.source!=='cockpit')return party;
 const context=cockpitOriginContext(params);
 return commerceMapPartyHref(orgId,partyId,context);
}

function forecastDateQuery(params:Pick<URLSearchParams,'get'>):ForecastDateQuery {
 return {forecastFrom:params.get('forecastFrom'),forecastTo:params.get('forecastTo'),forecastDateMode:params.get('forecastDateMode'),forecastMonth:params.get('forecastMonth')};
}

function appendForecastScope(query:URLSearchParams,search:unknown,issue:unknown,period:ForecastDateQuery){
 const context=commerceCockpitContext({search,issue});
 const scope=commercialForecastDateScope(period);
 if(context.search)query.set('forecastSearch',context.search);
 if(context.issue)query.set('forecastIssue',context.issue);
 if(scope.invalid)return;
 if(scope.from)query.set('forecastFrom',scope.from);
 if(scope.to)query.set('forecastTo',scope.to);
 if(scope.undated)query.set('forecastDateMode','undated');
 if(scope.month)query.set('forecastMonth',scope.month);
}

export function commerceForecastOpportunityHref(orgId:string,opportunityId:unknown,search:string,issue:string,period:ForecastDateQuery={}) {
 const href=commerceOpportunityHref(orgId,opportunityId);
 if(!href)return null;
 const query=new URLSearchParams({forecastOrigin:'1'});
 appendForecastScope(query,search,issue,period);
 return href+'&'+query.toString();
}

export function commerceForecastReturnHref(orgId:string,params:Pick<URLSearchParams,'get'>) {
 if(!orgId||params.get('forecastOrigin')!=='1')return null;
 const query=new URLSearchParams();
 appendForecastScope(query,params.get('forecastSearch'),params.get('forecastIssue'),forecastDateQuery(params));
 const suffix=query.toString();
 return '/'+encodeURIComponent(orgId)+'/commerce/previsions'+(suffix?'?'+suffix:'');
}

function cockpitOriginContext(params:Pick<URLSearchParams,'get'>){
 return commerceCockpitContext({view:params.get('cockpitView'),search:params.get('cockpitSearch'),issue:params.get('cockpitIssue'),from:params.get('cockpitFrom'),through:params.get('cockpitThrough'),party:params.get('cockpitParty'),geoCountry:params.get('cockpitGeoCountry'),geoRegion:params.get('cockpitGeoRegion'),geoMetric:params.get('cockpitGeoMetric'),geoAssignment:params.get('cockpitGeoAssignment'),geoTable:params.get('cockpitGeoTable'),geoContinent:params.get('cockpitGeoContinent'),geoCountrySearch:params.get('cockpitGeoCountrySearch'),geoCountrySort:params.get('cockpitGeoCountrySort')});
}

export type CommercePulseIntent = 'pipeline'|'forecast';

function commercePulseIntent(value:unknown):CommercePulseIntent|null {
 return value==='pipeline'||value==='forecast'?value:null;
}

export function commercePulseOpportunityHref(orgId:string,opportunityId:unknown,intent:CommercePulseIntent) {
 const href=commerceOpportunityHref(orgId,opportunityId);
 return href?href+'&'+new URLSearchParams({sourcePulseIntent:intent}):null;
}

function commercePulseReturnHref(orgId:string,params:Pick<URLSearchParams,'getAll'>) {
 const values=params.getAll('sourcePulseIntent');
 const intent=values.length===1?commercePulseIntent(values[0]):null;
 const records=params.getAll('opportunityId');
 const opportunity=records.length===1?commerceRecordId(records[0]):null;
 if(!orgId||!intent||!opportunity)return null;
 const query=new URLSearchParams({assistant_domain:'commerce',assistant_intent:intent,assistant_commerce_read:'open',assistant_commerce_opportunity:opportunity});
 return '/'+encodeURIComponent(orgId)+'/documents/automatisations?'+query;
}

export function commerceOpportunityReturn(orgId:string,params:Pick<URLSearchParams,'get'|'getAll'>) {
 const document=commerceDocumentReturnContext(params);
 if(orgId&&document){
  const query=new URLSearchParams({section:'documents',type:document.type,documentId:document.id});
  if(document.kind)query.set('documentKind',document.kind);
  if(document.search)query.set('documentSearch',document.search);
  if(document.offset)query.set('documentOffset',document.offset);
  return {href:`/${encodeURIComponent(orgId)}/commerce/workflow?${query}`,source:'document'} as const;
 }
 const forecast=commerceForecastReturnHref(orgId,params);
 if(forecast)return {href:forecast,source:'forecast'} as const;
 const pulse=commercePulseReturnHref(orgId,params);
 if(pulse)return {href:pulse,source:'pulse'} as const;
 const context=cockpitOriginContext(params);
 const cockpit=commerceCockpitHref(orgId,context);
 return cockpit&&(context.view||context.search||context.issue||context.from||context.through)?{href:cockpit,source:'cockpit'} as const:null;
}

function commerceDocumentReturnContext(params:Pick<URLSearchParams,'get'>){
 const id=commerceRecordId(params.get('sourceDocumentId')),type=params.get('sourceDocumentType');
 if(!id||(type!=='quote'&&type!=='order'&&type!=='contract'))return null;
 const selectedKind=params.get('sourceDocumentKind');
 const kind=selectedKind===type||type==='order'&&selectedKind==='contract'?selectedKind:'';
 const rawSearch=params.get('sourceDocumentSearch')??'';
 const search=rawSearch.length<=commercialDocumentSearchLimit&&!/[\u0000-\u001f]/.test(rawSearch)?rawSearch:'';
 const rawOffset=params.get('sourceDocumentOffset')??'',offset=Number(rawOffset);
 return {id,type,kind,search,offset:/^\d+$/.test(rawOffset)&&Number.isSafeInteger(offset)&&offset<=2_147_483_647&&offset%commercialDocumentPageSize===0&&offset>0?String(offset):''};
}

function commerceDocumentOriginParams(context:NonNullable<ReturnType<typeof commerceDocumentReturnContext>>){
 const query=new URLSearchParams({sourceDocumentId:context.id,sourceDocumentType:context.type});
 if(context.kind)query.set('sourceDocumentKind',context.kind);
 if(context.search)query.set('sourceDocumentSearch',context.search);
 if(context.offset)query.set('sourceDocumentOffset',context.offset);
 return query;
}

export function commerceDocumentOpportunityHref(orgId:string,document:{id:string;opportunity_id?:string|null;document_type:string},scope:{type:string;kind:string;search:string;offset:number}){
 const opportunityHref=commerceOpportunityHref(orgId,document.opportunity_id);
 if(!opportunityHref)return null;
 const type=scope.type==='order'&&document.document_type==='contract'?'order':document.document_type;
 const context=commerceDocumentReturnContext(new URLSearchParams({sourceDocumentId:document.id,sourceDocumentType:type,sourceDocumentKind:scope.kind,sourceDocumentSearch:scope.search,sourceDocumentOffset:String(scope.offset)}));
 return context?`${opportunityHref}&${commerceDocumentOriginParams(context)}`:null;
}

export function commerceAvvHref(orgId:string,opportunityId:unknown){
 const id=commerceRecordId(opportunityId);
 return orgId&&id?`/${encodeURIComponent(orgId)}/commerce/workflow?avvOpportunityId=${id}`:null;
}

export function commerceOpportunityAvvHref(orgId:string,opportunityId:unknown,params:Pick<URLSearchParams,'get'|'getAll'>){
 const avvHref=commerceAvvHref(orgId,opportunityId);
 if(!avvHref)return null;
 const opportunityHref=params.get('forecastOrigin')==='1'
  ?commerceForecastOpportunityHref(orgId,opportunityId,params.get('forecastSearch')??'',params.get('forecastIssue')??'',forecastDateQuery(params))
  :commerceOpportunityHref(orgId,opportunityId,cockpitOriginContext(params));
 const document=commerceDocumentReturnContext(params);
 const party=commercePartyOrigin(params,opportunityId);
 return opportunityHref?avvHref+'&'+opportunityHref.slice(opportunityHref.indexOf('?')+1)+(document?'&'+commerceDocumentOriginParams(document):'')+(party?'&'+commercePartyOriginParams(party):''):null;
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
