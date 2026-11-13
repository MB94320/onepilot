import { aggregateP6RegionMeasures } from '../p6-ui/worldGeography.ts';
export type RegionalBoundary = {code:string;name:string;path:string};
export type GeographicMeasure = {country:string;region:string;count:number;amount:number|null;knownAmount?:number};
/** Match explicit country + stored region, never a company name or an inferred city. */
export function regionalPipeline(measures:readonly GeographicMeasure[],boundaries:readonly RegionalBoundary[]){
 const result=aggregateP6RegionMeasures(measures.map(m=>({country:m.country,region:m.region,count:m.count,value:m.amount})), 'FRA', boundaries);
 return {...result,regions:result.regions.map(r=>({...boundaries.find(b=>b.code===r.code)!,measure:r.measure?{count:r.measure.count,amount:r.measure.value}:null}))};
}
