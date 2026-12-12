import {test} from 'node:test';
import assert from 'node:assert/strict';
import {avvStaffingForecast} from '../../src/lib/business/avvStaffingForecast.ts';
import {commercialForecast} from '../../src/lib/business/commercialForecast.ts';
import type {AvvCommercialDocument} from '../../src/lib/business/avvCommercialDocuments.ts';

const opportunityId='10000000-0000-4000-8000-000000000001';
const projectId='20000000-0000-4000-8000-000000000001';
const need={id:'30000000-0000-4000-8000-000000000001',project_id:null,planned_hours:24,minimum_people:3};
const another={id:'30000000-0000-4000-8000-000000000002',project_id:null,planned_hours:'16.50',minimum_people:2};
const opportunity={id:opportunityId,title:'Opportunité synthétique',stage:'qualification',status:'ACTIVE',
 commercial_outcome:null,probability_percent:50,target_date:'2027-01-15',third_party_id:null,
 estimated_revenue:2000,currency:'EUR',created_at:'2026-12-01'};
const input={opportunityId,opportunity,needs:[need,another],linkedProjectId:null,documents:[]};
const order:AvvCommercialDocument={id:'40000000-0000-4000-8000-000000000001',type:'order',reference:'ORDER-QA-001',
 title:'Commande synthétique',status:'PENDING'};

test('AVV applies the commercial probability independently to each recorded need volume',()=>{
 assert.deepEqual(avvStaffingForecast(input),{
  status:'ready',probability:50,rows:[{id:need.id,weightedHours:12},{id:another.id,weightedHours:8.25}],
 });
 assert.equal(commercialForecast([opportunity],[]).rows[0].probability_percent,50);
 assert.equal(commercialForecast([opportunity],[]).rows[0].weighted,1000);
 // Staffing has an hours unit. Commercial currency eligibility still belongs to the money forecast.
 const foreignCurrency={...opportunity,currency:'USD'};
 assert.equal(commercialForecast([foreignCurrency],[]).rows.length,0);
 assert.deepEqual(avvStaffingForecast({...input,opportunity:foreignCurrency}),avvStaffingForecast(input));
});

test('AVV uses real zero probabilities and keeps missing probabilities or effort unknown',()=>{
 assert.deepEqual(avvStaffingForecast({...input,opportunity:{...opportunity,probability_percent:0}}),{
  status:'ready',probability:0,rows:[{id:need.id,weightedHours:0},{id:another.id,weightedHours:0}],
 });
 assert.deepEqual(avvStaffingForecast({...input,needs:[{...need,planned_hours:null}]}),{
  status:'ready',probability:50,rows:[{id:need.id,weightedHours:null}],
 });
 assert.deepEqual(avvStaffingForecast({...input,opportunity:{...opportunity,probability_percent:null}}),{status:'missingProbability'});
 assert.deepEqual(avvStaffingForecast({...input,opportunity:{...opportunity,probability_percent:101}}),{status:'missingProbability'});
});

test('AVV withholds probability-weighted workload when the order or project may already cover it',()=>{
 assert.deepEqual(avvStaffingForecast({...input,opportunity:{...opportunity,commercial_outcome:'won'}}),{status:'closed'});
 assert.deepEqual(avvStaffingForecast({...input,opportunity:{...opportunity,stage:'perdue'}}),{status:'closed'});
 assert.deepEqual(avvStaffingForecast({...input,linkedProjectId:projectId}),{status:'transferred'});
 assert.deepEqual(avvStaffingForecast({...input,needs:[{...need,project_id:projectId}]}),{status:'transferred'});
 assert.deepEqual(avvStaffingForecast({...input,documents:[order]}),{status:'linkedOrder'});
 assert.deepEqual(avvStaffingForecast({...input,documents:[{...order,status:'CANCELLED'}]}),avvStaffingForecast(input));
 assert.deepEqual(avvStaffingForecast({...input,documents:null}),{status:'missingSource'});
});

test('AVV ignores an ambiguous source or a need without an explicit pre-project affiliation',()=>{
 assert.deepEqual(avvStaffingForecast({...input,opportunity:{...opportunity,id:projectId}}),{status:'missingSource'});
 assert.deepEqual(avvStaffingForecast({...input,needs:[need,need]}),{status:'missingSource'});
 assert.deepEqual(avvStaffingForecast({...input,needs:[{...need,project_id:undefined}]}),{status:'missingSource'});
});
