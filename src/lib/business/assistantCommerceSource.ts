import {commercialForecast} from './commercialForecast.ts';
import {commerceAvvHref,commercePulseOpportunityHref,commerceRecordId} from './commerceContinuity.ts';
import {avvCommercialDocumentHref,avvCommercialDocumentsSource} from './avvCommercialDocuments.ts';
import {commercialOutcome,type CommercialOpportunityMetric} from './commerceMetrics.ts';

const sourcePreviewSize=6;

function isRecord(value:unknown):value is Record<string,unknown> {
 return Boolean(value&&typeof value==='object'&&!Array.isArray(value));
}

function opportunity(value:unknown):value is CommercialOpportunityMetric {
 return isRecord(value)&&typeof value.id==='string'&&typeof value.title==='string'&&Boolean(value.title.trim())
  &&typeof value.stage==='string'&&typeof value.status==='string'&&typeof value.created_at==='string'
  &&(value.commercial_outcome===undefined||value.commercial_outcome===null||typeof value.commercial_outcome==='string')
  &&(value.target_date===null||typeof value.target_date==='string');
}

export function pulseCommerceRead(input:{canReadPulse:boolean;modules:readonly string[];read?:string;requested:string}) {
 return input.canReadPulse&&input.modules.includes('commerce')&&input.read==='commerce'&&input.requested==='open';
}

export function pulseCommerceDossierId(input:{canReadPulse:boolean;modules:readonly string[];read?:string;requested:string;opportunity:string}) {
 return input.canReadPulse&&input.modules.includes('commerce')&&input.read==='commerce-review'&&input.requested==='open'
  ?commerceRecordId(input.opportunity):null;
}

function pulseCommerceDossierSource(value:unknown,organizationId:string,orgId:string,opportunityId:string) {
 if(!isRecord(value)||!isRecord(value.opportunity)||value.opportunity.id!==opportunityId
  ||typeof value.opportunity.reference!=='string'||typeof value.opportunity.title!=='string'
  ||!value.opportunity.title.trim()||!Object.hasOwn(value,'commercialSource'))return null;
 const avvHref=commerceAvvHref(orgId,opportunityId);
 if(!avvHref)return null;
 const documents=value.commercialSource===null?null:avvCommercialDocumentsSource(value.commercialSource,organizationId,opportunityId);
 if(value.commercialSource!==null&&!documents)return null;
 return {
  reference:value.opportunity.reference,title:value.opportunity.title,avvHref,
  documents:documents?.flatMap(document=>{
   const href=avvCommercialDocumentHref(orgId,document);
   return href?[{...document,href}]:[];
  })??null,
 };
}

export async function readPulseCommerceDossier(orgId:string,organizationId:string,opportunityId:string,signal:AbortSignal,fetcher:typeof fetch=fetch) {
 if(!orgId||!organizationId||commerceRecordId(opportunityId)!==opportunityId)throw Error('COMMERCE_UNAVAILABLE');
 const query=new URLSearchParams({module:'commerce',avvOpportunity:opportunityId,avvDocuments:'1'});
 const response=await fetcher(`/api/organizations/${encodeURIComponent(orgId)}/business?${query}`,{cache:'no-store',credentials:'same-origin',signal});
 if(!response.ok)throw Error(pulseCommerceReadFailure(response.status===404?403:response.status));
 const dossier=pulseCommerceDossierSource(await response.json(),organizationId,orgId,opportunityId);
 signal.throwIfAborted();
 if(!dossier)throw Error('COMMERCE_UNAVAILABLE');
 return dossier;
}

export function pulseCommerceReadFailure(status:number) {
 return status===401?'COMMERCE_AUTH':status===403?'COMMERCE_FORBIDDEN':'COMMERCE_UNAVAILABLE';
}

/** This is a source excerpt. Suppress aggregate amounts when the source or measures are incomplete. */
export function pulseCommerceSource(value:unknown,organizationId:string,orgId:string,withForecast=false,requestedOpportunity='') {
 if(!isRecord(value)||!organizationId||value.organizationId!==organizationId||!Array.isArray(value.rows)
  ||typeof value.count!=='number'||!Number.isSafeInteger(value.count)||value.count<value.rows.length
  ||typeof value.truncated!=='boolean'||!value.rows.every(opportunity))return null;
 const links=new Map<string,string>();
 const ids=new Set<string>();
 for(const row of value.rows){
  const href=commercePulseOpportunityHref(orgId,row.id,withForecast?'forecast':'pipeline');
  if(!href||ids.has(href))return null;
  ids.add(href);
  links.set(row.id,href);
 }

 const open=value.rows.filter(row=>!['archived','cancelled'].includes(row.status.toLowerCase())&&commercialOutcome(row)===null);
 const eurRows=open.filter(row=>row.currency==='EUR');
 const forecast=commercialForecast(eurRows,[]);
 const truncated=value.truncated||value.count!==value.rows.length;
 const unknownCurrency=open.filter(row=>typeof row.currency!=='string'||!(/^[A-Z]{3}$/.test(row.currency))).length;
 const outsideEur=open.length-eurRows.length-unknownCurrency;
 const amountIncomplete=unknownCurrency>0||forecast.hasMissingAmounts;
 const preview=open.slice(0,sourcePreviewSize);
 const requestedId=commerceRecordId(requestedOpportunity);
 const selected=requestedId?open.find(row=>commerceRecordId(row.id)===requestedId):undefined;
 if(selected&&!preview.includes(selected))preview.unshift(selected);
 return {
  openCount:open.length,
  forecast:withForecast?pulseCommerceForecast(eurRows,orgId,truncated):null,
  truncated,
  outsideEur,
  amountIncomplete,
  weighted:!truncated&&!amountIncomplete&&eurRows.length?forecast.weighted:null,
  entries:preview.flatMap(row=>{
   const href=links.get(row.id);
   return href?[{id:row.id,title:row.title,href,target:row.target_date}]:[];
  }),
 };
}

export function pulseCommerceOpportunitySelection(source:NonNullable<ReturnType<typeof pulseCommerceSource>>,requested:string){
 if(!requested)return {state:'none'} as const;
 const id=commerceRecordId(requested);
 if(!id)return {state:'invalid'} as const;
 const entry=source.entries.find(row=>commerceRecordId(row.id)===id);
 if(entry)return {state:'confirmed',entry} as const;
 return {state:source.truncated?'partial':'missing'} as const;
}

/** A month links to the same date scope in the canonical Commerce forecast.
 * Preserve months from an authorized excerpt and report a value only when its coverage is complete.
 */
export function pulseCommerceForecast(rows: readonly CommercialOpportunityMetric[], orgId: string, truncated: boolean) {
 const scope = commercialForecast(rows.filter(row => row.currency === 'EUR'), []);
 const incompleteMonths = new Set(scope.rows.filter(row => row.target_date && row.weighted === null)
   .map(row => row.target_date!.slice(0, 7)));
 return {
  undated: scope.rows.filter(row => !row.target_date).length,
  months: scope.forecast.map(period => ({
   month: period.month,
   weighted: truncated || incompleteMonths.has(period.month) ? null : period.weighted,
   href: '/' + encodeURIComponent(orgId) + '/commerce/previsions?' + new URLSearchParams({forecastMonth: period.month}),
  })),
 };
}
