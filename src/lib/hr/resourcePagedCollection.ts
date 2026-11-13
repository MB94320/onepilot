export type ResourcePage<T>={data:T[]|null;count:number|null;error:unknown};
/** Complete bounded reads for canonical projections. Stable ordering belongs
 * to the caller. Page caps, count drift and duplicate identities fail closed.
 * No partial page is silently promoted into a staffing/KPI total. */
export async function resourcePagedCollection<T>(read:(from:number,to:number)=>PromiseLike<ResourcePage<T>>,identity:(row:T)=>string,pageSize=500,maxRows=10000):Promise<T[]>{
 if(!Number.isInteger(pageSize)||pageSize<1||pageSize>1000||!Number.isInteger(maxRows)||maxRows<pageSize)throw Error('Périmètre de lecture invalide.');
 const first=await read(0,pageSize-1),total=first.count;
 if(first.error||!Array.isArray(first.data)||total===null||!Number.isInteger(total)||total<0||total>maxRows)throw new Error('Le périmètre complet n’est pas accessible. Réduisez les filtres ou réessayez.',{cause:first.error});
 const offsets=Array.from({length:Math.max(0,Math.ceil(total/pageSize)-1)},(_,i)=>(i+1)*pageSize),pages=[first];
 // At most four parallel requests; this is collection paging, not one query
 // per employee/project. Each request uses the same normal RLS-bound client.
 for(let index=0;index<offsets.length;index+=4)pages.push(...await Promise.all(offsets.slice(index,index+4).map(from=>read(from,Math.min(from+pageSize,total)-1))));
 for(let index=0;index<pages.length;index++){
  const page=pages[index],expected=Math.max(0,Math.min(pageSize,total-index*pageSize));
  if(page.error||page.count!==total||!Array.isArray(page.data)||page.data.length!==expected)throw new Error('Le périmètre a changé ou une page est incomplète. Rechargez avant de calculer les indicateurs.',{cause:page.error});
 }
 const rows=pages.flatMap(page=>page.data!),ids=rows.map(identity);
 if(ids.some(id=>!id)||new Set(ids).size!==rows.length)throw Error('Les références du périmètre ont changé. Rechargez avant de calculer les indicateurs.');
 return rows;
}
