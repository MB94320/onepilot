import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deliveryMetricReport,deliveryMetricSeries} from '../../src/lib/projects/deliveryMetricSeries.ts';

const row={id:'d1',organization_id:'tenant',planned_date:'2026-10-02',actual_delivery_date:'2026-10-06',first_time_right:null};
test('missing baseline, quality observation and calendar never produce numeric KPI defaults',()=>{
 const [period]=deliveryMetricSeries([row],{asOf:'2026-10-20'});
 assert.deepEqual(period,{key:'2026-10',planned:1,delivered:1,otd:null,oqd:null,delay:null});
 assert.equal(deliveryMetricSeries([{...row,first_time_right:false}],{asOf:'2026-10-20'})[0].oqd,0);
 assert.equal(deliveryMetricSeries([{...row,first_time_right:true}],{asOf:'2026-10-20'})[0].oqd,100);
});
test('explicit frozen baseline and calendar use the canonical engine, never the replanned date',()=>{
 const [period]=deliveryMetricSeries([{...row,replanned_date:'2026-10-30',first_time_right:true}],{asOf:'2026-10-20',baselineDue:new Map([['d1','2026-10-02']]),calendar:{id:'cal',tenantId:'tenant',timezone:'Europe/Paris',countryCode:'FR',weekendDays:[0,6],holidays:[],version:1}});
 assert.equal(period.otd,0);assert.equal(period.oqd,100);assert.equal(period.delay,2);
});
test('delivered cohort follows actual month and excludes future records from actual counts',()=>{
 const periods=deliveryMetricSeries([{...row,planned_date:'2026-09-30',first_time_right:true},{...row,id:'d2',planned_date:'2026-11-01',actual_delivery_date:'2026-11-03'}],{asOf:'2026-10-20'});
 assert.equal(periods[0].delivered,0);assert.equal(periods[0].oqd,null);
 assert.equal(periods[1].delivered,1);assert.equal(periods[1].oqd,100);
 assert.equal(periods[2].delivered,0);assert.equal(periods[2].otd,null);
});
test('OQD keeps the delivered cohort and ignores first-pass observations dated after measurement',()=>{
 const later={...row,first_time_right:true,first_time_right_date:'2026-10-21'};
 const early={...row,id:'d2',actual_delivery_date:'2026-10-05',first_time_right:false,first_time_right_date:'2026-10-05'};
 const before=deliveryMetricReport([later,early],{asOf:'2026-10-20'});
 assert.equal(before.series[0].delivered,2);
 assert.equal(before.series[0].oqd,null);
 assert.equal(before.summary?.OQD.value,null);
 assert.equal(before.summary?.OQD.sourceCount,2);
 assert.deepEqual(before.references[0].firstPass,{assessmentDate:'2026-10-21',state:'afterMeasurement',value:null});
 assert.deepEqual(before.references[1].firstPass,{assessmentDate:'2026-10-05',state:'rework',value:false});
 const onDate=deliveryMetricReport([later,early],{asOf:'2026-10-21'});
 assert.equal(onDate.series[0].oqd,50);
 assert.equal(onDate.summary?.OQD.value,50);
 assert.equal(onDate.references[0].firstPass.state,'passed');
 assert.equal(onDate.series[0].otd,null);
 assert.equal(onDate.series[0].delay,null);
 const futureRework={...later,first_time_right:false};
 assert.equal(deliveryMetricReport([futureRework],{asOf:'2026-10-20'}).summary?.OQD.value,null);
 assert.equal(deliveryMetricReport([futureRework],{asOf:'2026-10-21'}).summary?.OQD.value,0);
});

test('OQD distinguishes explicit legacy outcomes, invalid dates, client acceptance and undelivered records',()=>{
 const cases=[
  {record:{...row,first_time_right:true,first_time_right_date:null},state:'passed',value:100,count:1},
  {record:{...row,first_time_right:false,first_time_right_date:'2026-02-30'},state:'invalidAssessmentDate',value:null,count:1},
  {record:{...row,acceptance_decision:'accepted',accepted_date:'2026-10-07',first_time_right_date:'2026-10-07'},state:'unassessed',value:null,count:1},
  {record:{...row,first_time_right:true,actual_delivery_date:'2026-10-21'},state:'notDelivered',value:null,count:0},
 ];
 for(const {record,state,value,count} of cases){
  const result=deliveryMetricReport([record],{asOf:'2026-10-20'});
  assert.equal(result.summary?.OQD.value,value);
  assert.equal(result.summary?.OQD.sourceCount,count);
  assert.equal(result.references[0].firstPass.state,state);
 }
});

test('tenant, identity and archived-source guards preserve a single authorized cohort',()=>{
 assert.throws(()=>deliveryMetricSeries([row,{...row,id:'d2',organization_id:'other'}],{asOf:'2026-10-20'}),/TENANT_DENIED/);
 assert.throws(()=>deliveryMetricSeries([row,row],{asOf:'2026-10-20'}),/VALIDATION_ERROR/);
 assert.throws(()=>deliveryMetricSeries([{...row,id:null}],{asOf:'2026-10-20'}),/VALIDATION_ERROR/);
 assert.deepEqual(deliveryMetricSeries([{...row,archived_at:'2026-10-10'}],{asOf:'2026-10-20'}),[]);
});
test('Quality and Project do not retain parallel delivery formulas or infer first-pass quality from acceptance',()=>{
 for(const path of ['src/components/platform/OperationalModulePage.tsx','src/components/projects/ProjectAnalyticsPanel.tsx']){
  const source=readFileSync(path,'utf8');assert.match(source,/deliveryMetricReport\(/);
  assert.doesNotMatch(source,/current\.oqd =|value\.firstTimeGood \/ value\.delivered|current\.otd =/);
 }
});
