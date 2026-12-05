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

export type StaffingConfirmation={action:'confirm';id:string;updatedAt:string};
export function validStaffingConfirmation(value:unknown):value is StaffingConfirmation{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const row=value as Record<string,unknown>;
 return Object.keys(row).sort().join(',')==='action,id,updatedAt'&&row.action==='confirm'&&
  typeof row.id==='string'&&uuid.test(row.id)&&typeof row.updatedAt==='string'&&Number.isFinite(Date.parse(row.updatedAt));
}

export async function projectStaffingAssignmentId(tenantId:string,projectId:string,request:Pick<StaffingInput,'id'|'updatedAt'>){
 if(request.updatedAt)return request.id.toLowerCase();
 const scope=['project-staffing-assignment',tenantId,projectId,request.id].join(':').toLowerCase();
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(scope)));
 const id=Array.from(digest.subarray(0,16),byte=>byte.toString(16).padStart(2,'0')).join('');
 return [id.slice(0,8),id.slice(8,12),id.slice(12,16),id.slice(16,20),id.slice(20)].join('-');
}
