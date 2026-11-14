import {dateDay} from '../business/calendar.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {financeReceivableAlert,financeReceivableAlertMatches,type FinanceReceivableAlert} from '../business/financePeriods.ts';

export type FinanceCollectionsAlert=FinanceReceivableAlert|'followup';
export type FinanceCollectionFollowUpRow={
 outstanding:unknown;dueDate:unknown;owner:unknown;nextReminder:unknown;
};

function date(value:unknown){
 const day=typeof value==='string'?value.slice(0,10):'';
 try{dateDay(day);return day;}catch{return null;}
}

export function readFinanceCollectionsAlert(value:unknown):FinanceCollectionsAlert|null{
 return value==='followup'?'followup':financeReceivableAlert(typeof value==='string'?value:'');
}

/** An overdue measured balance needs a collections action when its accountable
 * owner or next usable reminder is missing, or when that reminder has elapsed. */
export function financeCollectionNeedsFollowUp(row:FinanceCollectionFollowUpRow,today:string){
 const outstanding=p6MeasuredNumber(row.outstanding),dueDate=date(row.dueDate),reminder=date(row.nextReminder);
 if(!date(today)||outstanding===null||outstanding<=0||!dueDate||dueDate>=today)return false;
 return !String(row.owner??'').trim()||!reminder||reminder<today;
}

export function financeCollectionsAlertMatches(row:FinanceCollectionFollowUpRow,alert:FinanceCollectionsAlert,today:string){
 return alert==='followup'?financeCollectionNeedsFollowUp(row,today)
  :financeReceivableAlertMatches({outstanding:p6MeasuredNumber(row.outstanding),dueDate:date(row.dueDate)},alert,today);
}

export function financeCollectionFollowUpSummary(rows:readonly FinanceCollectionFollowUpRow[],today:string){
 const matching=rows.filter(row=>financeCollectionNeedsFollowUp(row,today));
 return {count:matching.length,amount:matching.reduce((sum,row)=>sum+(p6MeasuredNumber(row.outstanding)??0),0)};
}
