import assert from 'node:assert/strict';
import test from 'node:test';
import {QueryClient,QueryObserver} from '@tanstack/react-query';
import {refreshStaffingReadModels} from '../../src/lib/hr/resourceStaffing.ts';
import {resourceWorkforce} from '../../src/lib/hr/resourceWorkforce.ts';
import type {ResourceAssignment} from '../../src/lib/projects/resourceWorkloadEngine.ts';

test('a confirmed assignment refreshes active RH and project read models only in its own scope',async()=>{
 const client=new QueryClient({defaultOptions:{queries:{retry:false,staleTime:Infinity}}});
 const tenant='organization-id', slug='organization', project='project-id';
 const rows:ResourceAssignment[]=[];
 const person={id:'resource',is_active:true,employment_status:'active'};
 const sources={
  contracts:[{employee_id:person.id,start_date:'2027-01-01',status:'active',work_schedule_id:'schedule'}],
  schedules:[{id:'schedule',monday_hours:8,tuesday_hours:8,wednesday_hours:8,thursday_hours:8,friday_hours:8,saturday_hours:0,sunday_hours:0}],
  calendars:[{id:'calendar',site_id:null,country_code:null,is_default:true,is_active:true}],holidays:[],absences:[],
 };
 const measure=()=>resourceWorkforce(person,'2027-03-01','2027-03-05',sources,rows,[]).mobilisable;
 const rh=['resource-decision-capacity',slug,'2027-03-01','2027-03-05'];
 const chart=['project-resource-projection',tenant,project,tenant];
 const aggregate=['project-staffing-capacity-totals',tenant,project,'2027-03-01','2027-03-05'];
 const foreign=['project-staffing-capacity-totals','other-tenant',project];
 const unrelated=['project-resource-projection',tenant,'other-project'];
 const charge=['staffing-capacity',slug,'2027-03-01','2027-03-05'];
 const register=['project-staffing',slug,project];
 const cases=[rh,chart,aggregate,foreign,unrelated,charge,register];
 const stops=cases.map(queryKey=>{
  client.setQueryData(queryKey,40);
  return new QueryObserver(client,{queryKey,queryFn:measure}).subscribe(()=>{});
 });
 try{
  rows.push({employee_id:person.id,project_id:project,start_date:'2027-03-01',end_date:'2027-03-05',assignment_status:'confirmed',planned_hours:16});
  await refreshStaffingReadModels(client,[tenant,slug],project,'resources');
  assert.deepEqual(cases.map(key=>client.getQueryData(key)),[24,24,24,40,40,40,24]);
  rows[0]={...rows[0],planned_hours:24};
  await refreshStaffingReadModels(client,[tenant,slug],project,'project');
  assert.deepEqual(cases.map(key=>client.getQueryData(key)),[16,16,16,40,40,16,24]);
 }finally{
  stops.forEach(stop=>stop());
  client.clear();
 }
});
