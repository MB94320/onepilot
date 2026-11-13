import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceReferenceValues,resourceReferenceFields} from '../../src/lib/hr/resourceReferences.ts';
test('reference form uses declared source fields only; blank numbers stay null and zero is explicit',()=>{
 const values=resourceReferenceValues('hr_jobs',{code:'QA',name:'QA Job',default_experience_years:'0',description:'',user_id:'FORBIDDEN',organization_id:'FORBIDDEN'},true);
 assert.deepEqual(values,{code:'QA',name:'QA Job',description:null,default_experience_years:0});
 assert.equal(resourceReferenceValues('hr_jobs',{default_experience_years:''},false).default_experience_years,null);
 assert.equal(resourceReferenceValues('hr_employer_charge_profiles',{charge_rate:'0,45'},false).charge_rate,0.45);
});
test('ad-hoc calendars/weekly patterns never supply implicit country, weekday, or 35h defaults',()=>{
 assert.throws(()=>resourceReferenceValues('hr_work_schedules',{code:'QA',name:'QA'},true));
 const explicit={code:'QA',name:'QA',schedule_type:'custom',working_days_per_week:'3',monday_hours:'4',tuesday_hours:'4',wednesday_hours:'4',thursday_hours:'0',friday_hours:'0',saturday_hours:'0',sunday_hours:'0',weekly_hours:'12'};
 const values=resourceReferenceValues('hr_work_schedules',explicit,true);assert.equal(values.weekly_hours,12);assert.equal(values.saturday_hours,0);
 assert.throws(()=>resourceReferenceValues('hr_holiday_calendars',{code:'QA',name:'QA Calendar'},true));
 const calendar=resourceReferenceValues('hr_holiday_calendars',{code:'QA',name:'QA Calendar',country_code:'ZZ'},true);assert.equal(calendar.country_code,'ZZ');
 const job=resourceReferenceValues('hr_jobs',{code:'QA',name:'QA Job',display_order:''},true);assert.equal(Object.hasOwn(job,'display_order'),false);
});
test('reference validation rejects invalid foreign keys, numeric ranges, dates and noncanonical choices',()=>{
 for(const [table,values] of [['hr_jobs',{job_family_id:'wrong'}],['hr_work_schedules',{monday_hours:'25'}],['hr_contract_types',{employment_category:'invented'}],['hr_holidays',{holiday_date:'2026-02-31'}],['hr_employer_charge_profiles',{charge_rate:'6'}],['profiles',{name:'wrong'}]] as const)assert.throws(()=>resourceReferenceValues(table,values,false));
 assert.equal(Object.keys(resourceReferenceFields).length,11);
});

test('site form sends the persisted address columns and leaves a blank timezone to the database on create',()=>{
 const site=resourceReferenceValues('hr_sites',{code:'QA',name:'Site QA',address_line_1:'Adresse QA',address_line_2:'Suite QA',timezone:''},true);
 assert.equal(site.address_line_1,'Adresse QA');
 assert.equal(site.address_line_2,'Suite QA');
 assert.equal(Object.hasOwn(site,'timezone'),false);
 assert.throws(()=>resourceReferenceValues('hr_sites',{code:'QA',name:'Site QA',timezone:''},false),/Fuseau horaire/);
});
