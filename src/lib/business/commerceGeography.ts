import {aggregateP6RegionMeasures,p6RegionResolver,resolveP6Country,type P6MapScope,type P6RegionBoundary} from '../p6-ui/worldGeography.ts';

export type CommerceMapAssignment = 'assigned' | 'unassigned';

export function commerceMapAssignment(value: unknown): CommerceMapAssignment | '' {
 return value === 'assigned' || value === 'unassigned' ? value : '';
}

export function commerceOpportunitiesInMapScope<T extends {country:string;region:string}>(
 rows: readonly T[], scope: P6MapScope, boundaries: readonly P6RegionBoundary[], assignment: CommerceMapAssignment | '' = '',
) {
 if (scope.level !== 'country' && scope.level !== 'region') return [];
 const resolveRegion = p6RegionResolver(scope.alpha3, boundaries);
 return rows.filter(row => {
  if (resolveP6Country(row.country)?.alpha3 !== scope.alpha3) return false;
  const region = resolveRegion(row.region);
  if (scope.level === 'region') return region === scope.regionCode;
  if (!boundaries.length || !assignment) return true;
  return assignment === 'assigned' ? region !== null : region === null;
 });
}
export type RegionalBoundary = {code:string;name:string;path:string};
export type GeographicMeasure = {country:string;region:string;count:number;amount:number|null;knownAmount?:number};
/** Match explicit country + stored region, never a company name or an inferred city. */
export function regionalPipeline(measures:readonly GeographicMeasure[],boundaries:readonly RegionalBoundary[]){
 const result=aggregateP6RegionMeasures(measures.map(m=>({country:m.country,region:m.region,count:m.count,value:m.amount})), 'FRA', boundaries);
 return {...result,regions:result.regions.map(r=>({...boundaries.find(b=>b.code===r.code)!,measure:r.measure?{count:r.measure.count,amount:r.measure.value}:null}))};
}
