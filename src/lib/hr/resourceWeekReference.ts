export const resourceWeekDays=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'] as const;
export type ResourceWeekDay=(typeof resourceWeekDays)[number];
export type ResourceWeekReference={sourceScheduleId:string;dailyHours:Record<ResourceWeekDay,number>};
type Schedule={id:string;schedule_type?:string|null;monday_hours?:number|null;tuesday_hours?:number|null;wednesday_hours?:number|null;thursday_hours?:number|null;friday_hours?:number|null;saturday_hours?:number|null;sunday_hours?:number|null};
/** Snapshot the existing reference profile's daily volumes. No fabricated
 * morning/afternoon split, locale, working week, 35h or seven-hour divisor. */
export function resourceWeekReference(schedule:Schedule):ResourceWeekReference|null{
 if(!['weekly_hours','custom'].includes(schedule.schedule_type??''))return null;
 const values=resourceWeekDays.map(day=>schedule[`${day}_hours`]);
 if(values.some(hours=>typeof hours!=='number'||!Number.isFinite(hours)||hours<0||hours>24)||!values.some(hours=>(hours??0)>0))return null;
 return {sourceScheduleId:schedule.id,dailyHours:Object.fromEntries(resourceWeekDays.map((day,index)=>[day,values[index]])) as Record<ResourceWeekDay,number>};
}
