import test from 'node:test';import assert from 'node:assert/strict';
import {resourceContractFormChanged,resourceContractEditPayload,resourceContractTypeChanged} from '../../src/lib/hr/resourceEditPatch.ts';
test('identity-only edits omit both contract paths and preserve employee fields sharing names',()=>{
 const form={contractComments:'historical',compensation:{costCurrency:'',weeklyHours:''},weeklyPattern:{days:{}}};assert.equal(resourceContractFormChanged(form,{...form}),false);
 const changes={site_free_text:'updated',employment_status:'notice_period',comments:'employee note',weekly_hours:null,external_hourly_rate:0,contract_end_date:null};
 const result=resourceContractEditPayload(changes,{comments:'unexpected generated summary',cost_currency:null},false);
 assert.deepEqual(result,{changes:{site_free_text:'updated',employment_status:'notice_period',comments:'employee note'},contractPatch:{}});assert.equal(changes.weekly_hours,null);
});
test('explicit contract edits retain the existing command including explicit null and zero',()=>{
 const original={compensation:{costCurrency:'EUR'},weeklyPattern:{days:{monday:6}},contractComments:'before'};
 for(const change of [{...original,contractComments:'after'},{...original,compensation:{costCurrency:'USD'}},{...original,weeklyPattern:{days:{monday:0}}}])assert.equal(resourceContractFormChanged(change,original),true);
 const changes={external_hourly_rate:0,contract_end_date:null},patch={cost_currency:null};assert.deepEqual(resourceContractEditPayload(changes,patch,true),{changes,contractPatch:patch});
});
test('opening a stored contract never reapplies type defaults while an explicit new type remains supported',()=>{
 assert.equal(resourceContractTypeChanged('same','same'),false);assert.equal(resourceContractTypeChanged('',null),false);assert.equal(resourceContractTypeChanged('new','same'),true);assert.equal(resourceContractTypeChanged('new',null),true);
});


test('the complete contract editor payload routes status and keeps dated terms and currency',()=>{
 const changes={activity_rate:1,weekly_hours:35,contract_start_date:'2026-01-01',contract_end_date:null};
 const allFields={
  cost_currency:'EUR',contract_type_id:null,work_schedule_id:null,start_date:'2026-01-01',end_date:null,
  employment_status:'non_cadre',working_time_type:'full_time',activity_rate:1,weekly_hours:35,annual_working_days:218,daily_working_hours:7,
  compensation_mode:'salary',annual_gross_salary:54000,employer_charge_profile_id:null,employer_charge_rate:0.42,
  external_daily_rate:null,external_hourly_rate:null,external_overhead_rate:0,
  probation_start_date:null,probation_end_date:null,probation_duration_months:null,probation_renewable:false,notice_duration_months:1,
  weekly_pattern:null,weekly_work_pattern:null,leave_acquisition_start_month:6,paid_leave_annual_entitlement:25,
  rtt_annual_entitlement:0,rtt_employer_annual_entitlement:0,rtt_employee_annual_entitlement:0,leave_prorata_on_arrival:true,
  leave_prorata_on_departure:true,leave_carryover_allowed:false,maximum_leave_carryover:0,comments:'Rythme contractuel confirmé',
 };
 assert.deepEqual(resourceContractEditPayload(changes,{...allFields,status:'active'},true),{
  changes:{...changes,contract_status:'active'},contractPatch:allFields,
 });
 assert.deepEqual(resourceContractEditPayload(changes,{contract_status:'signed',contract_employment_status:'cadre',work_time_type:'full_time'},true),{
  changes:{...changes,contract_status:'signed'},contractPatch:{employment_status:'cadre',working_time_type:'full_time'},
 });
});
