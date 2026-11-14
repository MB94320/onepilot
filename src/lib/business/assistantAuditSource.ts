import {auditProjectId,auditRecordHref} from '../projects/auditWorkspaceNavigation.ts';
import {normalizeSearch} from '../p6-ui/search.ts';
import {dateDay} from './calendar.ts';

type AuditItem={id:string;number:string;title:string;projectCode:string;projectName:string;date:string|null;href:string};
const pageSize=6;
export const pulseAuditSearchLimit=120;

function record(value:unknown):value is Record<string,unknown>{
 return Boolean(value&&typeof value==='object'&&!Array.isArray(value));
}

function auditDay(value:unknown){
 if(typeof value!=='string')return null;
 try{dateDay(value);return value;}catch{return null;}
}

export function pulseAuditRead(canReadPulse:boolean,modules:readonly string[],read:unknown,requested:string){
 return canReadPulse&&modules.includes('quality')&&read==='audit'&&requested==='open';
}

export function pulseAuditReadFailure(status:number){
 return status===401?'AUDIT_AUTH':status===403?'AUDIT_FORBIDDEN':'AUDIT_UNAVAILABLE';
}

/** Keep only minimal metadata from exact, uniquely identified audit and project
 * rows in the authorized registry envelope. */
export function pulseAuditSource(value:unknown,organizationId:string,orgId:string){
 if(!record(value)||!organizationId||!orgId||value.organizationId!==organizationId||!Array.isArray(value.projects)||!Array.isArray(value.audits))return null;
 const projects=new Map<string,{code:string;name:string}>();
 for(const project of value.projects){
  if(!record(project)||typeof project.code!=='string'||typeof project.name!=='string')return null;
  const id=auditProjectId(project.id);
  if(!id||projects.has(id))return null;
  projects.set(id,{code:project.code,name:project.name});
 }
 const seen=new Set<string>();
 const entries:AuditItem[]=[];
 for(const audit of value.audits){
  if(!record(audit)||typeof audit.number!=='string'||typeof audit.title!=='string')return null;
  const id=auditProjectId(audit.id),projectId=auditProjectId(audit.projectId);
  const project=projectId?projects.get(projectId):null;
  if(!id||!projectId||!project||seen.has(id))return null;
  seen.add(id);
  entries.push({id,number:audit.number,title:audit.title,projectCode:project.code,projectName:project.name,
   date:auditDay(audit.date),href:auditRecordHref(orgId,id,undefined,undefined,projectId)});
 }
 return {count:entries.length,entries};
}

export function pulseAuditPage(source:NonNullable<ReturnType<typeof pulseAuditSource>>,search:string,requestedPage:string){
 const invalidSearch=search.length>pulseAuditSearchLimit||/[\u0000-\u001f]/.test(search);
 const term=normalizeSearch(search);
 const rows=invalidSearch?[]:source.entries.filter(entry=>!term||[entry.number,entry.title,entry.projectCode,entry.projectName]
  .some(field=>normalizeSearch(field).includes(term)));
 const pages=Math.max(1,Math.ceil(rows.length/pageSize));
 const requested=/^[1-9]\d{0,5}$/.test(requestedPage)?Number(requestedPage)-1:0;
 const page=Math.min(requested,pages-1);
 return {entries:rows.slice(page*pageSize,(page+1)*pageSize),count:rows.length,page,pages,invalidSearch};
}
