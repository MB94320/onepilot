/** Optional operational contract references, never a legal accrual engine. */
export type ResourceLeaveReferences={leaveAcquisitionStartMonth:string;paidLeaveAnnualEntitlement:string;rttEmployerAnnualEntitlement:string;rttEmployeeAnnualEntitlement:string;maximumLeaveCarryover:string;leaveProrataOnArrival:boolean|null;leaveProrataOnDeparture:boolean|null;leaveCarryoverAllowed:boolean|null};
export function resourceLeaveFormValues(row:Record<string,unknown>|null):ResourceLeaveReferences{
 const text=(value:unknown)=>{
  if(typeof value!=='number'&&typeof value!=='string'||typeof value==='string'&&!value.trim())return '';
  return Number.isFinite(Number(value))&&Number(value)>=0?String(value).trim():'';
 };
 const boolean=(value:unknown)=>typeof value==='boolean'?value:null;
 const month=row?.leave_acquisition_start_month;
 return {leaveAcquisitionStartMonth:Number.isInteger(month)&&Number(month)>=1&&Number(month)<=12?String(month):'',paidLeaveAnnualEntitlement:text(row?.paid_leave_annual_entitlement),rttEmployerAnnualEntitlement:text(row?.rtt_employer_annual_entitlement??row?.rtt_annual_entitlement),rttEmployeeAnnualEntitlement:text(row?.rtt_employee_annual_entitlement),maximumLeaveCarryover:text(row?.maximum_leave_carryover),leaveProrataOnArrival:boolean(row?.leave_prorata_on_arrival),leaveProrataOnDeparture:boolean(row?.leave_prorata_on_departure),leaveCarryoverAllowed:boolean(row?.leave_carryover_allowed)};
}
