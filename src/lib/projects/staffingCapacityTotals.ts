export type StaffingCapacityTotals={
 periodStart:string;periodEnd:string;status:'complete'|'partial'|'empty';
 contractualHours:number|null;absenceHours:number|null;netHours:number|null;
 assignedHours:number|null;availableHours:number|null;undercoverageHours:number|null;
};
export type ProjectStaffingWorkload=Pick<StaffingCapacityTotals,'periodStart'|'periodEnd'|'status'|'assignedHours'|'undercoverageHours'>
 & {scope:'project_staffing'};

export function staffingCapacityPeriod(start:string,end:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end))return false;
 const from=Date.parse(start+'T00:00:00Z'),to=Date.parse(end+'T00:00:00Z');
 return Number.isFinite(from)&&Number.isFinite(to)&&start>='1900-01-01'&&end<='9999-12-31'
  &&new Date(from).toISOString().slice(0,10)===start&&new Date(to).toISOString().slice(0,10)===end
  &&to>=from&&to-from<=92*86400000;
}

export function readStaffingCapacityTotals(value:unknown,start:string,end:string):StaffingCapacityTotals|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const row=value as Record<string,unknown>;
 const fields=['contractualHours','absenceHours','netHours','assignedHours','availableHours','undercoverageHours'] as const;
 if(Object.keys(row).length!==fields.length+3||row.periodStart!==start||row.periodEnd!==end
  ||!['complete','partial','empty'].includes(String(row.status)))return null;
 for(const field of fields){
  const val=row[field];
  if(val===null&&row.status!=='complete')continue;
  if(typeof val!=='number'||!Number.isFinite(val)||(field!=='availableHours'&&val<0))return null;
 }
 return row as StaffingCapacityTotals;
}

export function readProjectStaffingWorkload(value:unknown,start:string,end:string):ProjectStaffingWorkload|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const row=value as Record<string,unknown>;
 if(Object.keys(row).length!==6||row.scope!=='project_staffing'||row.periodStart!==start||row.periodEnd!==end
  ||!['complete','partial','empty'].includes(String(row.status)))return null;
 for(const field of ['assignedHours','undercoverageHours'] as const){
  const hours=row[field];
  if(hours===null&&row.status==='partial')continue;
  if(typeof hours!=='number'||!Number.isFinite(hours)||hours<0)return null;
 }
 return row as ProjectStaffingWorkload;
}
