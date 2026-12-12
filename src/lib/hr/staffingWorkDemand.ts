import {resourcePeriodDates} from '../projects/resourceWorkloadEngine.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {staffingRecordId} from './staffingRecordNavigation.ts';

type DayWindow = Readonly<{fromMinute:number;toMinute:number}>;

/** A recurrence is bounded by the existing need dates. Minute values are
 * civil time at the workplace; the evidence must use the same time zone. */
export type StaffingScheduledWork = Readonly<{
 kind:'activity'|'service'|'intervention';
 siteId:string;
 timeZone:string;
 recurrence:'once'|'daily'|'weekly';
 window:DayWindow;
 durationMinutes:number;
}>;

export type StaffingWorkWindowEvidence = Readonly<{
 organizationId:string;
 needId:string;
 employeeId:string;
 date:string;
 siteId:string;
 timeZone:string;
 available:DayWindow;
 inboundTravelMinutes:number|null;
 outboundTravelMinutes:number|null;
 mobility:'allowed'|'denied'|'unknown';
}>;

type Need = Readonly<{
 id:string;start_date:string;end_date:string;requested_hours:unknown;work?:StaffingScheduledWork;
}>;

export type StaffingWorkFit = Readonly<{
 kind:'activity'|'service'|'intervention';
 state:'period'|'invalid'|'unverified'|'blocked'|'verified';
 occurrences:number|null;
 travelMinutes:number|null;
}>;

function validWindow(window:DayWindow) {
 return window&&Number.isSafeInteger(window.fromMinute)&&Number.isSafeInteger(window.toMinute)&&
  window.fromMinute>=0&&window.toMinute<=1440&&window.toMinute>window.fromMinute;
}

function validTravel(value:number|null):value is number {
 return value!==null&&Number.isSafeInteger(value)&&value>=0&&value<=1440;
}

/** Convert exact itinerary minutes conservatively to the existing two-decimal
 * assignment precision. The caller must first qualify the itinerary. */
export function staffingWorkTravelHundredths(minutes:number) {
 return Math.ceil(minutes*100/60);
}

function workDates(need:Pick<Need,'start_date'|'end_date'>,work:StaffingScheduledWork) {
 if (!['activity','service','intervention'].includes(work.kind)||!staffingRecordId(work.siteId)||
     typeof work.timeZone!=='string'||!work.timeZone.trim()||!validWindow(work.window)||!Number.isSafeInteger(work.durationMinutes)||
     work.durationMinutes<=0||work.durationMinutes>work.window.toMinute-work.window.fromMinute) return null;
 try {
  new Intl.DateTimeFormat('fr',{timeZone:work.timeZone});
  const days=resourcePeriodDates(need.start_date,need.end_date);
  if(work.recurrence==='once')return days.length===1?days:null;
  if(work.recurrence==='daily')return days;
  if(work.recurrence==='weekly')return days.filter((_,index)=>index%7===0);
  return null;
 } catch {
  return null;
 }
}

function workFitsWindow(work:StaffingScheduledWork,available:DayWindow,inbound:number,outbound:number) {
 const earliest=Math.max(work.window.fromMinute,available.fromMinute+inbound);
 const latest=Math.min(work.window.toMinute,available.toMinute-outbound);
 return latest-earliest>=work.durationMinutes;
}

export type StaffingWorkHypothesis = Readonly<{
 siteId:string;
 timeZone:string;
 recurrence:string;
 date:string;
 start:string;
 end:string;
 duration:string;
 availableFrom:string;
 availableTo:string;
 inbound:string;
 outbound:string;
}>;

function civilMinute(value:string){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return NaN;
 const [hour,minute]=value.split(':').map(Number);
 return hour*60+minute;
}

function integerInput(value:string){
 return /^\d+$/.test(value)?Number(value):NaN;
}

/** Local inputs only. Never return authoritative mobility, travel or evidence. */
export function staffingWorkHypothesis(
 draft:StaffingWorkHypothesis,
 need:Pick<Need,'start_date'|'end_date'>,
 authorizedSite:string|null|undefined,
){
 if(!staffingRecordId(authorizedSite)||draft.siteId!==authorizedSite||
   (draft.recurrence!=='once'&&draft.recurrence!=='daily'&&draft.recurrence!=='weekly'))return {state:'invalid'} as const;
 const from=draft.recurrence==='once'?draft.date:need.start_date;
 const to=draft.recurrence==='once'?draft.date:need.end_date;
 if(from<need.start_date||to>need.end_date)return {state:'invalid'} as const;
 const work:StaffingScheduledWork={
  kind:'intervention',siteId:authorizedSite,timeZone:draft.timeZone.trim(),recurrence:draft.recurrence,
  window:{fromMinute:civilMinute(draft.start),toMinute:civilMinute(draft.end)},durationMinutes:integerInput(draft.duration),
 };
 const dates=workDates({start_date:from,end_date:to},work);
 const available={fromMinute:civilMinute(draft.availableFrom),toMinute:civilMinute(draft.availableTo)};
 const inbound=integerInput(draft.inbound),outbound=integerInput(draft.outbound);
 if(!dates||!validWindow(available)||!validTravel(inbound)||!validTravel(outbound))return {state:'invalid'} as const;
 if(!workFitsWindow(work,available,inbound,outbound))return {state:'blocked'} as const;
 return {state:'hypothesis',dates,workMinutes:dates.length*work.durationMinutes,travelMinutes:dates.length*(inbound+outbound)} as const;
}

/** A period-level capacity result does not attest a timed visit. Only dated
 * windows from the same authorized scope can establish fit or travel time. */
export function staffingWorkDemandFit(
 need:Need|null,organizationId:string,employeeId:string,
 evidence:readonly StaffingWorkWindowEvidence[]|undefined,
):StaffingWorkFit {
 const work=need?.work;
 if(!need||!work)return {kind:'activity',state:'period',occurrences:null,travelMinutes:null};
 const dates=workDates(need,work);
 const hours=p6MeasuredNumber(need.requested_hours);
 const result=(state:StaffingWorkFit['state'],travelMinutes:number|null=null):StaffingWorkFit=>
  ({kind:work.kind,state,occurrences:dates?.length??null,travelMinutes});
 if(!dates||hours===null||Math.round(dates.length*work.durationMinutes*100/60)!==Math.round(hours*100))return result('invalid');
 if(!staffingRecordId(organizationId)||!staffingRecordId(employeeId)||!staffingRecordId(need.id)||!evidence)return result('unverified');
 const windows=new Map<string,StaffingWorkWindowEvidence>();
 for(const row of evidence){
  if(row.organizationId!==organizationId||row.employeeId!==employeeId||row.needId!==need.id)continue;
  if(windows.has(row.date))return result('unverified');
  windows.set(row.date,row);
 }
 let travelMinutes=0;
 for(const date of dates){
  const window=windows.get(date);
  if(!window||window.siteId!==work.siteId||window.timeZone!==work.timeZone||!validWindow(window.available))return result('unverified');
  if(window.mobility==='denied')return result('blocked');
  const inbound=window.inboundTravelMinutes,outbound=window.outboundTravelMinutes;
  if(window.mobility!=='allowed'||!validTravel(inbound)||!validTravel(outbound))return result('unverified');
  if(!workFitsWindow(work,window.available,inbound,outbound))return result('blocked');
  travelMinutes+=inbound+outbound;
 }
 return result('verified',travelMinutes);
}
