/** Presentation of governed catalogue versions. Never updates a contract or grants access. */
export function applicablePublicCatalog<T extends {plan_id:string;plan_version_id:string;version?:number;pricing_status?:string}>(rows:readonly T[]):T[]{
 const groups=new Map<string,T[]>();
 for(const row of rows){const group=groups.get(row.plan_id)??[];group.push(row);groups.set(row.plan_id,group);}
 const result:T[]=[];
 for(const group of groups.values()){
  if(group.some(row=>row.pricing_status!==undefined)){
   const approved=group.filter(row=>row.pricing_status==='ACTIVE');
   if(approved.length!==1)throw Error('PUBLIC_CATALOG_CONFIGURATION_REQUIRED');
   result.push(approved[0]);
  }else{
   // Old RPC has no governed pricing status. Multiple versions cannot safely
   // be resolved with .find(), a maximum version, price, or subscribed plan.
   if(group.length!==1)throw Error('PUBLIC_CATALOG_CONFIGURATION_REQUIRED');
   result.push(group[0]);
  }
 }
 return result;
}

export function currentCommercialOffers<T extends {plan_code:string;version:number;pricing:{price_kind:string;status:string}}>(rows:readonly T[],state:'PREPARED'|'LIVE'):T[]{
 const selected=new Map<string,T>();
 for(const row of rows){
  const eligible=state==='LIVE'?row.pricing.status==='ACTIVE':row.pricing.price_kind==='LAUNCH'&&row.pricing.status!=='RETIRED';
  if(!eligible)continue;
  const previous=selected.get(row.plan_code);
  if(previous&&row.version===previous.version)throw Error('PUBLIC_CATALOG_CONFIGURATION_REQUIRED');
  if(!previous||row.version>previous.version)selected.set(row.plan_code,row);
 }
 return [...selected.values()];
}
