import {assistantProjectId,assistantProjectReference} from './assistantProjectFacts.ts';
import {dateDay} from './calendar.ts';

export const pulseProjectMilestoneLimit=100;

type Milestone={
 id:string;code:string;title:string;plannedDate:string|null;forecastDate:string|null;actualDate:string|null;
 critical:boolean|null;
};

function record(value:unknown):value is Record<string,unknown> {
 return value!==null&&typeof value==='object'&&!Array.isArray(value);
}

function day(value:unknown):string|null {
 if(typeof value!=='string')return null;
 try{dateDay(value);return value;}catch{return null;}
}

export function pulseMilestoneProjectId(facts:unknown,reference:string) {
 if(!record(facts)||typeof facts.projectId!=='string'||!assistantProjectReference(reference))return null;
 const projectId=assistantProjectId(facts.projectId);
 const requestedId=assistantProjectId(reference);
 return projectId&&(requestedId?requestedId===projectId:reference===facts.code)?projectId:null;
}

function milestone(row:unknown):Milestone|null {
 if(!record(row)||typeof row.id!=='string'||assistantProjectId(row.id)!==row.id||typeof row.title!=='string'||!row.title.trim()
  ||typeof row.code!=='string')return null;
 return {
  id:row.id,code:row.code.trim().slice(0,120),title:row.title.trim().slice(0,200),
  plannedDate:day(row.plannedDate),forecastDate:day(row.forecastDate),actualDate:day(row.actualDate),
  critical:typeof row.critical==='boolean'?row.critical:null,
 };
}

function pulseProjectMilestones(items:unknown,total:unknown,organizationId:string,projectId:string) {
 if(!organizationId||assistantProjectId(projectId)!==projectId||!Array.isArray(items)||items.length>pulseProjectMilestoneLimit
  ||(total!==null&&(typeof total!=='number'||!Number.isSafeInteger(total)||total<items.length)))return null;
 const projected=items.map(milestone);
 const rows=projected.filter(row=>row!==null);
 if(rows.length!==items.length||new Set(rows.map(row=>row.id)).size!==rows.length)return null;
 return {organizationId,projectId,rows,total,complete:total===items.length};
}

/** Preserve row identities and actual date fields; project and tenant ownership is part of the source contract. */
export function pulseProjectMilestoneSource(rows:unknown,total:unknown,organizationId:string,projectId:string) {
 if(!Array.isArray(rows)||rows.some(row=>!record(row)||row.organization_id!==organizationId||row.project_id!==projectId||row.archived_at!==null))return null;
 const items=rows.map(row=>({
  id:row.id,code:row.code,title:row.name,plannedDate:row.planned_date,forecastDate:row.forecast_date,
  actualDate:row.actual_date,critical:row.critical,
 }));
 return pulseProjectMilestones(items,total,organizationId,projectId);
}

export function pulseProjectMilestoneHref(orgId:string,project:string,milestoneId:string){
 const projectId=assistantProjectId(project),id=assistantProjectId(milestoneId);
 if(!orgId||!projectId||!id)return null;
 return `/${encodeURIComponent(orgId)}/projects/${projectId}?${new URLSearchParams({view:'planning',planningMilestone:id})}`;
}

export async function readPulseProjectMilestoneSource(orgId:string,organizationId:string,projectId:string,signal:AbortSignal,fetcher:typeof fetch=fetch) {
 if(!orgId||!organizationId||assistantProjectId(projectId)!==projectId)throw Error('PULSE_MILESTONES_UNAVAILABLE');
 signal.throwIfAborted();
 const response=await fetcher(`/api/organizations/${encodeURIComponent(orgId)}/documents/assistant-milestones?${new URLSearchParams({project:projectId})}`,{
  cache:'no-store',credentials:'same-origin',signal,
 });
 if(!response.ok)throw Error(response.status===401?'PULSE_MILESTONES_AUTH':response.status===403?'PULSE_MILESTONES_DENIED':'PULSE_MILESTONES_UNAVAILABLE');
 const data:unknown=await response.json();
 signal.throwIfAborted();
 const result=record(data)&&data.organizationId===organizationId&&data.projectId===projectId
  ?pulseProjectMilestones(data.rows,data.total,organizationId,projectId):null;
 if(!result)throw Error('PULSE_MILESTONES_UNAVAILABLE');
 return result;
}
