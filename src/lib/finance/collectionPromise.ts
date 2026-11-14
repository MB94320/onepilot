import {dateDay} from '../business/calendar.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';

export type FinanceCollectionPromiseRow={
 status?:unknown;
 outstanding:unknown;
 forecastCollectionDate?:unknown;
};

export type FinanceCollectionPromiseReason='missing_date'|'invalid_date'|'date_due';

function validDay(value:unknown){
 const day=typeof value==='string'?value.trim():'';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
 try{dateDay(day);return day;}catch{return null;}
}

/** A recorded payment promise is actionable when its canonical expected
 * collection date is missing, invalid or reached. Unknown balances fail closed. */
export function financeCollectionPromiseReason(row:FinanceCollectionPromiseRow,today:string):FinanceCollectionPromiseReason|null{
 if(String(row.status??'').trim().toLowerCase()!=='promise_received')return null;
 const outstanding=p6MeasuredNumber(row.outstanding);
 if(outstanding===null||outstanding<=0||!validDay(today))return null;
 const raw=typeof row.forecastCollectionDate==='string'?row.forecastCollectionDate.trim():'';
 if(!raw)return 'missing_date';
 const expected=validDay(raw);
 if(!expected)return 'invalid_date';
 return expected<=today?'date_due':null;
}

export function financeCollectionPromiseSummary(rows:readonly FinanceCollectionPromiseRow[],today:string){
 const promises=rows.filter(row=>String(row.status??'').trim().toLowerCase()==='promise_received');
 const measured=promises.filter(row=>p6MeasuredNumber(row.outstanding)!==null).length;
 const count=promises.filter(row=>financeCollectionPromiseReason(row,today)!==null).length;
 return {count,measured,unavailable:promises.length-measured,total:promises.length};
}
