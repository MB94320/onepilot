import {commercialForecastOpportunityIsOpen} from './commercialForecast.ts';
import {commerceProbability} from './commerceMetrics.ts';
import {commerceRecordId} from './commerceContinuity.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import type {AvvCommercialDocument} from './avvCommercialDocuments.ts';

type Unavailable='missingSource'|'missingProbability'|'closed'|'transferred'|'linkedOrder';
export type AvvStaffingForecast=
 | {status:Unavailable}
 | {status:'ready';probability:number;rows:{id:string;weightedHours:number|null}[]};

function record(value:unknown):value is Record<string,unknown>{
 return value!==null&&typeof value==='object'&&!Array.isArray(value);
}

/** An AVV need is a skill-level volume with an optional work period. A target sales date does
 * not date the work, and two skills can describe the same delivery hours. */
export function avvStaffingForecast({
 opportunityId,opportunity,needs,linkedProjectId,documents,
}:{
 opportunityId:string;
 opportunity:unknown;
 needs:unknown;
 linkedProjectId:string|null;
 documents:readonly AvvCommercialDocument[]|null;
}):AvvStaffingForecast{
 if(!commerceRecordId(opportunityId)||!record(opportunity)||opportunity.id!==opportunityId||
  typeof opportunity.status!=='string'||!opportunity.status.trim()||typeof opportunity.stage!=='string'||
  !opportunity.stage.trim()||!(opportunity.commercial_outcome===null||typeof opportunity.commercial_outcome==='string')||
  !Array.isArray(needs))return {status:'missingSource'};
 if(linkedProjectId)return {status:'transferred'};
 if(!commercialForecastOpportunityIsOpen({
  status:opportunity.status,stage:opportunity.stage,commercial_outcome:opportunity.commercial_outcome,
 }))return {status:'closed'};

 const items=new Map<string,number|null>();
 for(const need of needs){
  if(!record(need))return {status:'missingSource'};
  const id=commerceRecordId(need.id);
  if(!id||items.has(id))return {status:'missingSource'};
  if(need.project_id!==null)return {status:commerceRecordId(need.project_id)?'transferred':'missingSource'};
  const hours=p6MeasuredNumber(need.planned_hours);
  items.set(id,hours!==null&&hours>0?hours:null);
 }
 if(documents===null)return {status:'missingSource'};
 // The document register does not attest order version publication.
 if(documents.some(document=>document.type==='order'&&
  !['ARCHIVED','CANCELLED','REJECTED','REVOKED','EXPIRED'].includes(document.status.trim().toUpperCase())))return {status:'linkedOrder'};

 const probability=commerceProbability(opportunity.probability_percent);
 if(probability===null)return {status:'missingProbability'};
 return {
  status:'ready',probability,
  rows:[...items].map(([id,hours])=>({id,weightedHours:hours===null?null:hours*(probability/100)})),
 };
}
