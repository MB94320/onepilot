export type BusinessCalendar = Readonly<{
  id:string; tenantId:string; timezone:string; countryCode:string; regionCode?:string;
  weekendDays:readonly number[]; holidays:readonly string[]; workingOverrides?:readonly string[]; version:number;
}>;
/** Date-only business dates in the resolved IANA timezone. No midnight/DST arithmetic. */
export function dateDay(date:string):number {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new TypeError('Date métier invalide.');
  const timestamp=Date.parse(`${date}T00:00:00Z`);
  if(!Number.isFinite(timestamp)||new Date(timestamp).toISOString().slice(0,10)!==date)throw new TypeError('Date métier invalide.');
  return timestamp/86400000;
}
export function isBusinessDay(date:string,calendar:BusinessCalendar):boolean {
  const day=dateDay(date); new Intl.DateTimeFormat('fr',{timeZone:calendar.timezone});
  if(calendar.workingOverrides?.includes(date))return true;
  return !calendar.weekendDays.includes(new Date(day*86400000).getUTCDay())&&!calendar.holidays.includes(date);
}
/** (due, end] inclusive end; due day itself is not late. Weekend defaults are never substituted for missing holidays. */
export function businessDelay(due:string,end:string,calendar:BusinessCalendar):number {
  const first=dateDay(due),last=dateDay(end);if(last<=first)return 0;
  if(last-first>36600)throw new RangeError('Période trop longue.');
  let days=0;for(let d=first+1;d<=last;d++)if(isBusinessDay(new Date(d*86400000).toISOString().slice(0,10),calendar))days++;
  return days;
}
export function periodBounds(kind:'MTD'|'YTD'|'PTD'|'CUSTOM',asOf:string,projectStart?:string,custom?:{start:string;end:string}) {
  dateDay(asOf); const start=kind==='MTD'?`${asOf.slice(0,7)}-01`:kind==='YTD'?`${asOf.slice(0,4)}-01-01`:kind==='PTD'?projectStart:custom?.start;
  const end=kind==='CUSTOM'?custom?.end:asOf;if(!start||!end||dateDay(start)>dateDay(end))throw new TypeError('Périmètre temporel incomplet.');return {start,end};
}
