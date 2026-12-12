import {commerceRecordId} from './commerceContinuity.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import type {AvvStaffingForecast} from './avvStaffingForecast.ts';

function workDate(value:unknown){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01'||value>'9999-12-31')return null;
 const date=new Date(value+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?value:null;
}

export type DatedAvvStaffingNeed={id:string;start:string;end:string;weightedHours:number};

export function datedAvvStaffingNeed(need:unknown,weightedHours:unknown):DatedAvvStaffingNeed|null{
 if(!need||typeof need!=='object'||Array.isArray(need))return null;
 const row=need as Record<string,unknown>;
 const id=commerceRecordId(row.id),start=workDate(row.planned_start_date),end=workDate(row.planned_end_date);
 const measured=p6MeasuredNumber(weightedHours);
 if(!id||!start||!end||start>end||measured===null||measured<0)return null;
 return {id,start,end,weightedHours:measured};
}

export function exactDatedAvvStaffingNeed(needs:unknown,forecast:AvvStaffingForecast,needId:string){
 if(forecast.status!=='ready'||!Array.isArray(needs))return null;
 const source=needs.filter(row=>row&&commerceRecordId(row.id)===needId);
 const weights=forecast.rows.filter(row=>row.id===needId);
 if(source.length!==1||weights.length!==1)return null;
 return datedAvvStaffingNeed(source[0],weights[0].weightedHours);
}

export function avvStaffingNeedHref(orgId:string,opportunity:string,need:DatedAvvStaffingNeed){
 const id=commerceRecordId(opportunity);
 if(!id)return null;
 const query=new URLSearchParams({charge_view:'overview',charge_period:'custom',charge_from:need.start,charge_to:need.end,
  charge_avv:id,charge_avv_need:need.id});
 return `/${encodeURIComponent(orgId)}/rh/charge?${query}`;
}
