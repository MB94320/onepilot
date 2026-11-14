import {commercialForecast} from './commercialForecast.ts';
import {commerceOpportunityHref} from './commerceContinuity.ts';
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

export function pulseCommerceReadFailure(status:number) {
 return status===401?'COMMERCE_AUTH':status===403?'COMMERCE_FORBIDDEN':'COMMERCE_UNAVAILABLE';
}

/** This is a source excerpt. Suppress aggregate amounts when the source or measures are incomplete. */
export function pulseCommerceSource(value:unknown,organizationId:string,orgId:string) {
 if(!isRecord(value)||!organizationId||value.organizationId!==organizationId||!Array.isArray(value.rows)
  ||typeof value.count!=='number'||!Number.isSafeInteger(value.count)||value.count<value.rows.length
  ||typeof value.truncated!=='boolean'||!value.rows.every(opportunity))return null;
 const links=new Map<string,string>();
 const ids=new Set<string>();
 for(const row of value.rows){
  const href=commerceOpportunityHref(orgId,row.id);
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
 return {
  openCount:open.length,
  truncated,
  outsideEur,
  amountIncomplete,
  weighted:!truncated&&!amountIncomplete&&eurRows.length?forecast.weighted:null,
  entries:open.slice(0,sourcePreviewSize).flatMap(row=>{
   const href=links.get(row.id);
   return href?[{id:row.id,title:row.title,href,target:row.target_date}]:[];
  }),
 };
}
