import {resourceTimeIsSubmitted,type TimeValidationEntry} from './resourceTime.ts';

export const timeAlertKinds=['submitted','draft','missing-cost'] as const;
export type TimeAlertKind=typeof timeAlertKinds[number];

export function timeAlertKind(value:string):TimeAlertKind|null {
 return timeAlertKinds.find(kind=>kind===value)??null;
}

export function resourceTimeAlertEntry<T extends {id:string;organization_id:string}>(
 rows:readonly T[],values:readonly string[],organizationId:string,
):T|null {
 if(values.length!==1||!values[0])return null;
 const matches=rows.filter(row=>row.id===values[0]);
 return matches.length===1&&matches[0].organization_id===organizationId?matches[0]:null;
}

/** The active draft/refused status filter cannot follow a row into the submitted queue. */
export function submittedTimeAlertSelection(id:string,status:string){
 return {timeAlert:'submitted',timeAlertEntry:id,...(status==='all'?{}:{status:'submitted'})};
}

export function resourceTimeAlerts<T extends TimeValidationEntry&{cost_currency?:string|null}>(entries:readonly T[],hours:(row:T)=>number,rate:(row:T)=>number){
 const active=entries.filter(row=>!row.archived_at&&row.status!=='archived'&&!row.is_availability_row);
 const worked=active.filter(row=>hours(row)>0);
 return {
  active,
  worked,
  rows:{
   submitted:active.filter(resourceTimeIsSubmitted),
   draft:active.filter(row=>row.validation_manager_status==='draft'||row.validation_manager_status==='rejected'||(row.validation_manager_status==null&&row.status==='draft')),
   'missing-cost':worked.filter(row=>!Number.isFinite(rate(row))||!row.cost_currency?.trim()),
  },
 };
}
