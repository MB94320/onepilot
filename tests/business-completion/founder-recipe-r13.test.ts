import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commercialForecast } from '../../src/lib/business/commercialForecast.ts';
import { financeReceivable, financeReceivableAlertMatches } from '../../src/lib/business/financePeriods.ts';
import { executiveDashboard, type ExecutivePeriod, type ExecutiveProject } from '../../src/lib/pilotage/executiveDashboard.ts';
import { executiveObjectives, type ExecutiveObjective } from '../../src/lib/pilotage/executiveSignals.ts';
import { aggregateP6RegionMeasures, aggregateP6WorldMeasures } from '../../src/lib/p6-ui/worldGeography.ts';

test('isolated recipe connects a won opportunity, a distinct project, collections and a measured objective', () => {
 const won = {
  id:'qa-opportunity', title:'QA opportunity', stage:'won', status:'active', third_party_id:'qa-company', currency:'EUR',
  estimated_revenue:1500, probability_percent:100, target_date:'2026-09-20', created_at:'2026-08-01',
 };
 const open = {...won, id:'qa-next-opportunity', stage:'proposal', estimated_revenue:2000, probability_percent:50};
 const company = {id:'qa-company',legal_name:'QA company',roles:['customer'],address:{country_code:'FR',region:'11'},status:'active'};
 const project: ExecutiveProject = {id:'ee130000-0000-4000-8000-000000000001',code:'R13-QA-AST-01',name:'QA project',status:'active',currency:'EUR',project_manager_name:null};
 const period: ExecutivePeriod = {project_id:project.id,period_start:'2026-10-01',production_amount:1200,actual_cost:800,
  invoiced_amount:1000,collected_amount:400,invoice_due_date:'2026-10-25'};
 const objective: ExecutiveObjective = {
  id:'qa-objective', code:'QA-MARGIN', title:'Project margin', status:'in_progress', owner_name:null, target_date:'2026-12-01',
  source_entity_id:project.id,source_module:'project',baseline_value:100,current_value:null,target_value:500,improvement_direction:'increase',unit:'EUR',
 };
 const forecast = commercialForecast([won,open],[company]);
 assert.equal(forecast.metrics.won,1);
 assert.equal(forecast.weighted,1000);
 const map = forecast.metrics.geography.map(row=>({country:row.country,region:row.region,value:row.amount,count:row.count}));
 const france = aggregateP6WorldMeasures(map).countries.find(row=>row.alpha3==='FRA');
 const regions = aggregateP6RegionMeasures(map,'FRA',[{code:'11',name:'Île-de-France'}]);
 assert.equal(france?.value,2000);
 assert.equal(regions.mappedMeasure?.value,france?.value);

 const finance = financeReceivable(period);
 assert.equal(finance.outstanding,600);
 assert.equal(financeReceivableAlertMatches(finance,'overdue','2026-11-13'),true);
 const dashboard = executiveDashboard({state:'complete',rows:[project]},{state:'complete',rows:[period]},
  {projectId:project.id,year:'2026',valid:true});
 assert.equal(dashboard.margin,400);
 const reading = executiveObjectives([objective],[{
  id:'qa-measurement',objective_id:objective.id,measured_on:'2026-10-31',measured_value:dashboard.margin,
 }],project.id,'2026','2026-11-13')[0];
 assert.equal(reading.current,400);
 assert.equal(reading.gap,-100);
 assert.equal(reading.progress,75);
 assert.equal(executiveObjectives([objective],[], 'ee130000-0000-4000-8000-000000000002','2026','2026-11-13').length,0);
});
