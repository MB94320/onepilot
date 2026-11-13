import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceCapacity,type AbsenceOverview} from '../../src/lib/projects/resourceWorkloadEngine.ts';
import {projectResourceProjection} from '../../src/lib/projects/projectResourceProjection.ts';
const person={id:'resource',site_id:'site'},date='2026-11-01';
const sources={contracts:[{employee_id:'resource',status:'active',start_date:'2026-01-01',weekly_work_pattern:{days:Object.fromEntries(['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].map(name=>[name,{morningHours:1,afternoonHours:3}]))}}],schedules:[],calendars:[{id:'calendar',site_id:'site',country_code:null,is_active:true,is_default:false}],holidays:[],absences:[] as AbsenceOverview[]};
const absence:AbsenceOverview={employee_id:person.id,status:'manager_approved',hr_review_is_blocking:true,is_archived:false,absence_type_code:null,absence_type_name:null,absence_category:null,reduces_capacity:true,start_date:date,end_date:date,start_period:'morning',end_period:'morning'};
test('blocking HR decision does not reduce capacity before final approval',()=>{
 assert.equal(resourceCapacity(person,date,date,{...sources,absences:[absence]}).capacity,4);
 assert.equal(resourceCapacity(person,date,date,{...sources,absences:[{...absence,status:'approved'}]}).capacity,3);
 assert.equal(resourceCapacity(person,date,date,{...sources,absences:[{...absence,hr_review_is_blocking:false}]}).capacity,3);
});
test('archival preserves historical absence truth and unknown decision policy stays unavailable',()=>{
 assert.equal(resourceCapacity(person,date,date,{...sources,absences:[{...absence,status:'approved',is_archived:true}]}).capacity,3);
 assert.equal(resourceCapacity(person,date,date,{...sources,absences:[{...absence,status:'cancelled',is_archived:true}]}).capacity,4);
 assert.equal(resourceCapacity(person,date,date,{...sources,absences:[{...absence,hr_review_is_blocking:null}]}).capacity,null);
});
test('Project consumes the same final absence decision without another capacity master',()=>{
 const base={projectId:'project',startDate:date,endDate:date,people:[{...person,name:'Canonical resource'}],...sources,assignments:[{employee_id:person.id,project_id:'project',assignment_status:'active',start_date:date,end_date:date,planned_hours:2}],timeEntries:[]};
 assert.equal(projectResourceProjection({...base,absences:[absence]}).capacity,4);
 assert.equal(projectResourceProjection({...base,absences:[{...absence,status:'approved'}]}).capacity,3);
 assert.equal(projectResourceProjection({...base,absences:[{...absence,status:'approved'}]}).available,1);
});
