type ReadError={code?:string;message:string};
type ReadResult<T>={data:T[]|null;error:ReadError|null;count:number|null};
export const commerceCockpitColumns='id,code,title,stage,commercial_outcome,outcome_recorded_at,status,third_party_id,contact_id,estimated_revenue,estimated_cost,currency,probability_percent,target_date,created_at' as const;
export const commerceForecastColumns='id,code,title,stage,commercial_outcome,status,third_party_id,estimated_revenue,currency,probability_percent,target_date,created_at' as const;
export const legacyCommerceCockpitColumns=commerceCockpitColumns.replace(',commercial_outcome,outcome_recorded_at','');
/** Same caller owns tenant, status, ordering, cap and exact count in both reads.
 * Never retry authorization/network/required-column errors. Legacy outcomes are
 * interpreted by the existing commercialOutcome engine, never fabricated here. */
export async function readCompatibleCommerceCockpit<T>(request:(columns:string)=>PromiseLike<ReadResult<T>>,currentColumns:string=commerceCockpitColumns){
 let columns=currentColumns.split(',');
 let readModel:'current'|'legacy'='current';
 for(;;){
  const result=await request(columns.join(',')),error=result.error;
  if(!error||!['42703','PGRST204'].includes(error.code??'')||!/column|schema cache/i.test(error.message))return {...result,readModel};
  const missing=columns.find(column=>['commercial_outcome','outcome_recorded_at','contact_id'].includes(column)&&new RegExp(`\\b${column}\\b`).test(error.message));
  if(!missing)return {...result,readModel};
  if(missing==='commercial_outcome')readModel='legacy';
  columns=columns.filter(column=>column!==missing&&(missing!=='commercial_outcome'||column!=='outcome_recorded_at'));
 }
}


/** Classify the actual result rather than assuming the server used our requested page size. */
export function commerceReadCoverage(result:{data:readonly unknown[]|null;error:unknown;count:number|null}) {
 const {data,error,count}=result;
 if(error||!data||count===null||!Number.isSafeInteger(count)||count<data.length)return 'unavailable';
 return count===data.length?'complete':'partial';
}
