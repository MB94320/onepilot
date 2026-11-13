import {riskScore,riskCriticalityEntry,operationalStatusIsTerminal} from '../business/taxonomies.ts';
import {dateDay} from '../business/calendar.ts';

/** Same 4x4 taxonomy; absent residual observations never become zero/green.
 * No sum of ordinal scores or assertion of treatment effectiveness is inferred.
 */
export function riskResidualDistribution(rows:readonly Record<string,unknown>[]){
 const active=rows.filter(row=>!row.archived_at);
 const measured=active.filter(row=>riskScore(row.residual_probability,row.residual_impact)!==null).length;
 if(!measured)return {measured,total:active.length,data:[]};
 const buckets=new Map<string,number>();
 for(const row of active){const label=riskCriticalityEntry(riskScore(row.residual_probability,row.residual_impact)).label;buckets.set(label,(buckets.get(label)??0)+1);}
 return {measured,total:active.length,data:[...buckets].map(([label,value])=>({label,value}))};
}

/** Existing scheduled review date, not a fabricated treatment due date. */
export function riskReviewDistribution(rows:readonly Record<string,unknown>[],asOf:string){
 dateDay(asOf);
 const active=rows.filter(row=>!row.archived_at&&!operationalStatusIsTerminal(row.status));
 const buckets=new Map<string,number>();let measured=0;
 for(const row of active){
  let review:string|null=null;
  if(typeof row.review_date==='string'){try{dateDay(row.review_date);review=row.review_date;measured++;}catch{/* Invalid observation stays unavailable. */}}
  const label=review===null?'Revue non planifiée':review<asOf?'Revue en retard':review===asOf?'Revue aujourd’hui':'Revue à venir';
  buckets.set(label,(buckets.get(label)??0)+1);
 }
 return {measured,total:active.length,data:measured?[...buckets].map(([label,value])=>({label,value})):[]};
}
