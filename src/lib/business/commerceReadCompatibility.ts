type ReadError={code?:string;message:string};
type ReadResult<T>={data:T[]|null;error:ReadError|null;count:number|null};
export const commerceCockpitColumns='id,title,stage,commercial_outcome,status,third_party_id,estimated_revenue,estimated_cost,currency,probability_percent,target_date,created_at' as const;
export const commerceForecastColumns='id,code,title,stage,commercial_outcome,status,third_party_id,estimated_revenue,currency,probability_percent,target_date,created_at' as const;
export const legacyCommerceCockpitColumns=commerceCockpitColumns.replace(',commercial_outcome','');
/** Same caller owns tenant, status, ordering, cap and exact count in both reads.
 * Never retry authorization/network/required-column errors. Legacy outcomes are
 * interpreted by the existing commercialOutcome engine, never fabricated here. */
export async function readCompatibleCommerceCockpit<T>(request:(columns:string)=>PromiseLike<ReadResult<T>>,currentColumns:string=commerceCockpitColumns){
 const current=await request(currentColumns),error=current.error;
 if(!error||!['42703','PGRST204'].includes(error.code??'')||!/\bcommercial_outcome\b/.test(error.message)||!/column|schema cache/i.test(error.message))return {...current,readModel:'current' as const};
 return {...await request(currentColumns.split(',').filter(column=>column!=='commercial_outcome').join(',')),readModel:'legacy' as const};
}


/** Classify the actual result rather than assuming the server used our requested page size. */
export function commerceReadCoverage(result:{data:readonly unknown[]|null;error:unknown;count:number|null}) {
 const {data,error,count}=result;
 if(error||!data||count===null||!Number.isSafeInteger(count)||count<data.length)return 'unavailable';
 return count===data.length?'complete':'partial';
}
