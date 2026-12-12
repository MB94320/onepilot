import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
 resourceCountryPlanningAggregate,resourceProfessionalCountryPopulation,resourcePublishedCountryPlanningScope,
} from '../../src/lib/hr/resourceSkillCountryPlanning.ts';

const people=Array.from({length:10},(_,index)=>({id:`employee-${index}`}));
const france={level:'country',continent:'Europe',alpha3:'FRA'} as const;
const measure={country:'FRA',count:10,value:5};
const sites=people.map(person=>({id:person.id,site:{country_code:'FR'}}));
const population=resourceProfessionalCountryPopulation(people,[
 ...sites,{id:'not-visible',site:{country_code:'FR'}},
]);

test('Skills planning follows the exact published workplace-country cohort',()=>{
 const scope=resourcePublishedCountryPlanningScope(france,[measure],population);
 assert.ok(scope);
 assert.equal(scope.country.alpha3,'FRA');
 assert.deepEqual(scope.employeeIds,people.map(person=>person.id));
 assert.equal(population.has('not-visible'),false);
 const noSite=resourceProfessionalCountryPopulation([{id:'without-site'},{id:'invalid-site'}],[
  {id:'without-site',site:null},{id:'invalid-site',site:{country_code:'undisclosed'}},
 ]);
 assert.equal(noSite.size,0);
});

test('Skills planning rejects regions, suppressed countries and inconsistent map snapshots',()=>{
 assert.equal(resourcePublishedCountryPlanningScope({level:'world'},[measure],population),null);
 assert.equal(resourcePublishedCountryPlanningScope({...france,level:'region',regionCode:'FR-IDF',regionName:'Île-de-France'},[measure],population),null);
 assert.equal(resourcePublishedCountryPlanningScope({...france,continent:'Asia'},[measure],population),null);
 assert.equal(resourcePublishedCountryPlanningScope(france,[],population),null);
 assert.equal(resourcePublishedCountryPlanningScope(france,[measure,measure],population),null);
 assert.equal(resourcePublishedCountryPlanningScope(france,[{...measure,count:9,value:5}],population),null);
 assert.equal(resourcePublishedCountryPlanningScope(france,[{...measure,count:11}],population),null);
 assert.equal(resourcePublishedCountryPlanningScope(france,[{...measure,value:NaN}],population),null);
});

test('Country planning totals contain no identities and require safe contributors and complement',()=>{
 const ids=people.map(person=>person.id);
 const assignments=ids.slice(0,5).map((id,index)=>({id:`assignment-${index}`,employee_id:id}));
 assert.deepEqual(resourceCountryPlanningAggregate(ids,assignments),{peopleAssigned:5,assignments:5});
 assert.deepEqual(resourceCountryPlanningAggregate(ids,[...assignments,{id:'additional',employee_id:ids[0]}]),{peopleAssigned:5,assignments:6});
 assert.equal(resourceCountryPlanningAggregate(ids,assignments.slice(0,4)),null);
 assert.equal(resourceCountryPlanningAggregate(ids,[...assignments,{id:'additional',employee_id:ids[5]}]),null);
 assert.equal(resourceCountryPlanningAggregate(ids,[...assignments,assignments[0]]),null);
 assert.equal(resourceCountryPlanningAggregate(ids,[...assignments,{id:'foreign',employee_id:'other-country'}]),null);
 assert.equal(resourceCountryPlanningAggregate([...ids,ids[0]],assignments),null);
});
