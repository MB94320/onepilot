/** Update adapter for the existing Resource/Contract RPC. An identity edit is
 * not authority to resubmit derived/defaulted contract values or annotations. */
const contractFields=['contractTypeId','workScheduleId','contractStartDate','contractEndDate','contractEmploymentStatus','workingTimeType','activityRatePercent','probationStartDate','probationEndDate','probationDurationMonths','probationRenewable','noticeDurationMonths','contractStatus','contractComments','weeklyPattern','compensation','leaveAcquisitionStartMonth','paidLeaveAnnualEntitlement','rttEmployerAnnualEntitlement','rttEmployeeAnnualEntitlement','leaveProrataOnArrival','leaveProrataOnDeparture','leaveCarryoverAllowed','maximumLeaveCarryover'] as const;
type ContractForm=Partial<Record<typeof contractFields[number],unknown>>;
const legacyContractKeys=new Set(['contract_type_id','work_schedule_id','contract_start_date','contract_end_date','contract_status','activity_rate','weekly_hours','daily_working_hours','compensation_mode','annual_gross_salary','employer_charge_profile_id','employer_charge_rate','external_daily_rate','external_hourly_rate','external_overhead_rate']);
export function resourceContractFormChanged(current:ContractForm,original:ContractForm){
 return contractFields.some(key=>JSON.stringify(current[key])!==JSON.stringify(original[key]));
}
export function resourceContractEditPayload(changes:Record<string,unknown>,contractPatch:Record<string,unknown>,contractChanged:boolean){
 if(!contractChanged)return {changes:Object.fromEntries(Object.entries(changes).filter(([key])=>!legacyContractKeys.has(key))),contractPatch:{}};
 const {status,contract_status,contract_employment_status,work_time_type,...patch}=contractPatch;
 const contractStatus=typeof status==='string'?status:typeof contract_status==='string'?contract_status:null;
 // The RPC processes lifecycle status on its flat contract command.
 // The typed patch persists compensation currency and the remaining contract fields.
 return {
  changes:contractStatus?{...changes,contract_status:contractStatus}:changes,
  contractPatch:{
   ...(typeof contract_employment_status==='string'?{employment_status:contract_employment_status}:{}),
   ...(typeof work_time_type==='string'?{working_time_type:work_time_type}:{}),
   ...patch,
  },
 };
}
export function resourceContractTypeChanged(selectedId:string,storedId:string|null|undefined){return !!selectedId&&selectedId!==(storedId??'');}
