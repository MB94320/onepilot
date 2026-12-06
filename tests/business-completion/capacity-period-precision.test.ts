import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resourceComparableWorkload} from '../../src/lib/hr/resourceComparableWorkload.ts';
import {resourceWeekDays} from '../../src/lib/hr/resourceWeekReference.ts';
import type {ResourceAssignment,ResourceSources} from '../../src/lib/projects/resourceWorkloadEngine.ts';

test('canonical Resource capacity aggregates raw periods, not independently rounded display values',()=>{
 const source=readFileSync(new URL('../../src/app/[orgId]/(protected)/rh/charge/page.tsx',import.meta.url),'utf8');
 const aggregation=source.slice(source.indexOf('const workloadData = useMemo<WorkloadPoint[]>'),source.indexOf('const totals = useMemo('));
 assert.match(aggregation,/const comparableWorkloadData=useMemo\([\s\S]+?resourceComparableWorkload\(/);
 assert.match(aggregation,/const totalAssignedByPeriod=comparableWorkloadData\.map\(point=>point\.hours\.totals\.assigned\)/);
 assert.match(aggregation,/totalAssignedByPeriod\.reduce<number>/);
 assert.match(aggregation,/capacityHours:sums\.capacity\?\?NaN/);
 assert.doesNotMatch(aggregation,/plannedHours:\s*Math\.round/);
 assert.doesNotMatch(aggregation,/capacityHours:\s*Math\.round/);

 const people=[{id:'resource-a'}];
 const sources:ResourceSources={
  contracts:[{id:'contract-a',employee_id:people[0].id,status:'active',is_primary:true,start_date:'2027-01-01',end_date:'2027-12-31',weekly_hours:35,activity_rate:1,working_time_type:'full_time',work_schedule_id:'schedule-a',weekly_work_pattern:{days:Object.fromEntries(resourceWeekDays.map((day,index)=>[day,{morningHours:index<5?'3.5':'0',afternoonHours:index<5?'3.5':'0'}])),fullTimeReference:{sourceScheduleId:'schedule-a',dailyHours:Object.fromEntries(resourceWeekDays.map((day,index)=>[day,index<5?7:0]))}}}],
  absences:[],schedules:[],calendars:[{id:'calendar',site_id:null,country_code:null,is_default:true,is_active:true}],holidays:[],
 };
 const periods=[['2027-01-18','2027-01-24'],['2027-01-25','2027-01-31'],['2027-02-01','2027-02-07'],['2027-02-08','2027-02-14'],['2027-02-15','2027-02-21'],['2027-02-22','2027-02-28']];
 const base={employee_id:people[0].id,project_id:'project-a',assignment_status:'planned',start_date:periods[0][0],end_date:periods[5][1]};
 // Reproduce the 210 + 190 hour split with another 400 hours booked separately.
 const assignments:ResourceAssignment[]=[{...base,planned_hours:210},{...base,planned_hours:190},...periods.slice(0,4).map(([start_date,end_date])=>({...base,start_date,end_date,planned_hours:100}))];
 const measured=periods.map(([from,to])=>resourceComparableWorkload({people,from,to,sources,assignments,entries:[]}).hours);
 assert.ok(measured.every(period=>period.comparablePopulation===1&&period.totals.assigned!==null));
 assert.ok(Math.abs(measured.reduce((sum,period)=>sum+period.totals.assigned!,0)-800)<1e-9);
 assert.equal(measured.reduce((sum,period)=>sum+period.capacity!,0),210);
 assert.equal(Math.round(measured.reduce((sum,period)=>sum+Math.round(period.totals.assigned!*10),0))/10,800.2);
});

test('staffing prefers the authorized canonical workspace over the NEXA demo projection',()=>{
 const source=readFileSync(new URL('../../src/app/[orgId]/(protected)/rh/charge/page.tsx',import.meta.url),'utf8');
 const query=source.slice(source.indexOf('queryKey: ["staffing-capacity"'),source.indexOf('const capacityContextReady'));
 assert.match(query,/queryFn: \(\) => loadStaffingData\(/);
 assert.match(query,/enabled: Boolean\(orgId\)&&resourceCapabilities\.canRead/);
 assert.doesNotMatch(query,/nexaFounderScope|demoProjection/);
 const recovery=source.slice(source.indexOf('if (error || !data || projectionIncomplete)'),source.indexOf('header: <P6PageHeader title={staffingTitle}'));
 assert.match(recovery,/showScopedDemoCapacity=error&&!data&&nexaFounderScope\(/);
 assert.match(recovery,/orgId===tenant.active\?\.id\|\|orgId===tenant.active\?\.slug/);
 assert.match(recovery,/showScopedDemoCapacity&&<NexaCapacityWorkspace[^>]+embedded/);
});
