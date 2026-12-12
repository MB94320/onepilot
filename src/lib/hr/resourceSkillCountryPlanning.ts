import {resolveP6Country,type P6GeographicMeasure,type P6MapScope} from '../p6-ui/worldGeography.ts';

export const resourceProfessionalCountryMinimumGroup=5;
export type ResourceProfessionalSite={id:string;site:{country_code:string|null}|null};

export function resourceProfessionalCountryPopulation(people:readonly {id:string}[],sites:readonly ResourceProfessionalSite[]){
 const population=new Set(people.map(person=>person.id));
 const countryByPerson=new Map<string,string>();
 for(const record of sites){
  const country=resolveP6Country(record.site?.country_code)?.alpha3;
  if(country&&population.has(record.id))countryByPerson.set(record.id,country);
 }
 return countryByPerson;
}

/** Link only a country actually disclosed in the same skills-map snapshot. */
export function resourcePublishedCountryPlanningScope(scope:P6MapScope,measures:readonly P6GeographicMeasure[],countryByPerson:ReadonlyMap<string,string>){
 if(scope.level!=='country')return null;
 const country=resolveP6Country(scope.alpha3);
 if(!country||country.alpha3!==scope.alpha3||country.continent!==scope.continent)return null;
 const published=measures.filter(row=>row.country===country.alpha3&&!row.region);
 if(published.length!==1)return null;
 const [measure]=published;
 if(measure.value===null||!Number.isSafeInteger(measure.value)||!Number.isSafeInteger(measure.count)||
  measure.value<resourceProfessionalCountryMinimumGroup||
  measure.count-measure.value<resourceProfessionalCountryMinimumGroup)return null;
 const employeeIds=[...countryByPerson].filter(([,alpha3])=>alpha3===country.alpha3).map(([id])=>id).sort();
 return employeeIds.length===measure.count?{country,employeeIds}:null;
}

export type ResourceCountryPlanningAssignment={id:string;employee_id:string};

/** Publish only a sufficiently large planned cohort and complement. */
export function resourceCountryPlanningAggregate(employeeIds:readonly string[],assignments:readonly ResourceCountryPlanningAssignment[]){
 const population=new Set(employeeIds);
 const recorded=new Set<string>();
 const contributors=new Set<string>();
 if(population.size!==employeeIds.length)return null;
 for(const assignment of assignments){
  if(!assignment.id||recorded.has(assignment.id)||!population.has(assignment.employee_id))return null;
  recorded.add(assignment.id);
  contributors.add(assignment.employee_id);
 }
 if(contributors.size<resourceProfessionalCountryMinimumGroup||
  population.size-contributors.size<resourceProfessionalCountryMinimumGroup)return null;
 return {peopleAssigned:contributors.size,assignments:recorded.size};
}
