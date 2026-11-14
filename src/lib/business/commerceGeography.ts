import {aggregateP6RegionMeasures,p6RegionResolver,resolveP6Country,type P6MapScope,type P6RegionBoundary} from '../p6-ui/worldGeography.ts';

export function commerceOpportunitiesInMapScope<T extends {country:string;region:string}>(rows:readonly T[],scope:P6MapScope,boundaries:readonly P6RegionBoundary[]){
 const country=scope.level==='country'||scope.level==='region'?scope.alpha3:null;
 if(!country)return [];
 const resolveRegion=p6RegionResolver(country,boundaries);
 return rows.filter(row=>resolveP6Country(row.country)?.alpha3===country
   &&(scope.level!=='region'||resolveRegion(row.region)===scope.regionCode));
}
export type RegionalBoundary = {code:string;name:string;path:string};
export type GeographicMeasure = {country:string;region:string;count:number;amount:number|null;knownAmount?:number};
/** Match explicit country + stored region, never a company name or an inferred city. */
export function regionalPipeline(measures:readonly GeographicMeasure[],boundaries:readonly RegionalBoundary[]){
 const result=aggregateP6RegionMeasures(measures.map(m=>({country:m.country,region:m.region,count:m.count,value:m.amount})), 'FRA', boundaries);
 return {...result,regions:result.regions.map(r=>({...boundaries.find(b=>b.code===r.code)!,measure:r.measure?{count:r.measure.count,amount:r.measure.value}:null}))};
}
