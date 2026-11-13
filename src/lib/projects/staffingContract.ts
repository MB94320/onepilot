export const staffingFields = ['id','updatedAt','taskId','employeeId','needId','startDate','endDate','plannedHours','allocationPercent','reason'] as const;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type StaffingInput = {id:string;updatedAt?:string;taskId:string;employeeId:string;needId:string;startDate:string;endDate:string;plannedHours:number;allocationPercent:number;reason:string};
export function validStaffingInput(value:unknown): value is StaffingInput {
 if(!value || typeof value!=='object' || Array.isArray(value))return false;
 const row=value as Record<string,unknown>;
 const date=(v:unknown)=>typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
 return Object.keys(row).every(key=>(staffingFields as readonly string[]).includes(key)) && ['id','taskId','employeeId'].every(key=>uuid.test(String(row[key])))
  && (row.needId==='' || uuid.test(String(row.needId))) && date(row.startDate) && date(row.endDate) && String(row.endDate)>=String(row.startDate)
  && typeof row.plannedHours==='number' && Number.isFinite(row.plannedHours) && row.plannedHours>0 && row.plannedHours<=100000
  && typeof row.allocationPercent==='number' && Number.isFinite(row.allocationPercent) && row.allocationPercent>0 && row.allocationPercent<=2
  && typeof row.reason==='string' && Boolean(row.reason.trim()) && row.reason.length<=2000
  && (row.updatedAt===undefined || typeof row.updatedAt==='string' && Number.isFinite(Date.parse(row.updatedAt)));
}
export const staffingSafeColumns='id,task_id,employee_id,staffing_need_id,assignment_status,start_date,end_date,planned_hours,allocation_percent,assignment_reason,updated_at';
