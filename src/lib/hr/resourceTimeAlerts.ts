import {resourceTimeIsSubmitted,type TimeValidationEntry} from './resourceTime.ts';

export const timeAlertKinds=['submitted','draft','missing-cost'] as const;
export type TimeAlertKind=typeof timeAlertKinds[number];

export function timeAlertKind(value:string):TimeAlertKind|null {
 return timeAlertKinds.find(kind=>kind===value)??null;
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
