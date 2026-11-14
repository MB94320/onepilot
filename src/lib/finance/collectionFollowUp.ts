import {dateDay} from '../business/calendar.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {financeReceivableAlert,financeReceivableAlertMatches,type FinanceReceivableAlert} from '../business/financePeriods.ts';
import {financeCollectionPromiseReason} from './collectionPromise.ts';

export type FinanceCollectionsAlert=FinanceReceivableAlert|'followup'|'promise';
export type FinanceCollectionFollowUpRow={
 outstanding:unknown;dueDate:unknown;owner:unknown;nextReminder:unknown;status?:unknown;forecastCollectionDate?:unknown;
};
export type FinanceCollectionFollowUpReason='missing_owner'|'missing_reminder'|'reminder_due';

function date(value:unknown){
 const day=typeof value==='string'?value.slice(0,10):'';
 try{dateDay(day);return day;}catch{return null;}
}

export function readFinanceCollectionsAlert(value:unknown):FinanceCollectionsAlert|null{
 return value==='followup'||value==='promise'?value:financeReceivableAlert(typeof value==='string'?value:'');
}

/** Returns the first operational decision needed for an overdue measured
 * balance. Terminal collection statuses never become reminder work. */
export function financeCollectionFollowUpReason(row:FinanceCollectionFollowUpRow,today:string):FinanceCollectionFollowUpReason|null{
 const outstanding=p6MeasuredNumber(row.outstanding),dueDate=date(row.dueDate),reminder=date(row.nextReminder);
 if(!date(today)||outstanding===null||outstanding<=0||!dueDate||dueDate>=today)return null;
 const status=String(row.status??'').trim().toLowerCase();
 if(status==='collected'||status==='written_off')return null;
 if(!String(row.owner??'').trim())return 'missing_owner';
 if(!reminder)return 'missing_reminder';
 return reminder<=today?'reminder_due':null;
}

export function financeCollectionNeedsFollowUp(row:FinanceCollectionFollowUpRow,today:string){
 return financeCollectionFollowUpReason(row,today)!==null;
}

export function financeCollectionsAlertMatches(row:FinanceCollectionFollowUpRow,alert:FinanceCollectionsAlert,today:string){
 return alert==='followup'?financeCollectionNeedsFollowUp(row,today)
  :alert==='promise'?financeCollectionPromiseReason(row,today)!==null
  :financeReceivableAlertMatches({outstanding:p6MeasuredNumber(row.outstanding),dueDate:date(row.dueDate)},alert,today);
}

export function financeCollectionFollowUpSummary(rows:readonly FinanceCollectionFollowUpRow[],today:string){
 const matching=rows.filter(row=>financeCollectionNeedsFollowUp(row,today));
 return {count:matching.length,amount:matching.reduce((sum,row)=>sum+(p6MeasuredNumber(row.outstanding)??0),0)};
}
