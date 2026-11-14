import {dateDay} from '../business/calendar.ts';
import {commerceRecordId,commerceOpportunityHref} from '../business/commerceContinuity.ts';
import {commercialOutcome} from '../business/commerceMetrics.ts';
import type {GoldenAlert} from './goldenModel.ts';
import {projectRecordSelectionQuery} from './planningWorkspaceNavigation.ts';

export type HomeDeadlineModule='commerce'|'projects';
export type HomeDeadlineRow={
 id:string;
 title:string;
 status:string;
 stage?:string;
 outcome?:string|null;
 commercial_outcome?:string|null;
 archived_at?:string|null;
 close_date?:string|null;
 end_date?:string|null;
};
type HomeDeadline={id:string;title:string;status:string;module:HomeDeadlineModule;due:string;href:string};
const terminalStatus=new Set(['closed','completed','done','cancelled','archived','won','lost','abandoned']);

function recordedDate(value:string|null|undefined){
 if(!value)return null;
 try{dateDay(value);return value;}catch{return null;}
}

/** Consume only rows already read in the current tenant. Dates have different
 * business meaning for opportunities and projects. */
export function homeOperationalDeadlines(orgId:string,models:readonly {module:HomeDeadlineModule;data:{rows:readonly HomeDeadlineRow[]}}[],today:string){
 const upcoming:HomeDeadline[]=[],overdue:HomeDeadline[]=[];
 const tenant=encodeURIComponent(orgId);
 if(!tenant||!recordedDate(today))return {upcoming,overdue};
 for(const {module,data} of models){
  for(const row of data.rows){
   const id=commerceRecordId(row.id);
   if(!id||row.archived_at||terminalStatus.has(row.status.trim().toLowerCase())||module==='commerce'&&commercialOutcome(row)!==null)continue;
   const due=recordedDate(module==='commerce'?row.close_date:row.end_date);
   if(!due)continue;
   const href=module==='commerce'?commerceOpportunityHref(orgId,id):'/'+tenant+'/projects/'+id;
   if(!href)continue;
   const entry={id,title:row.title,status:row.status,module,due,href};
   (due<today?overdue:upcoming).push(entry);
  }
 }
 const order=(left:HomeDeadline,right:HomeDeadline)=>left.due.localeCompare(right.due)||left.id.localeCompare(right.id);
 return {upcoming:upcoming.sort(order),overdue:overdue.sort(order).slice(0,3)};
}

export function homeMilestoneHref(orgId:string,project:unknown,milestone:unknown){
 const projectId=commerceRecordId(project),recordId=commerceRecordId(milestone);
 if(!orgId||!projectId||!recordId)return null;
 const query=projectRecordSelectionQuery(new URLSearchParams({projectId}),recordId);
 return '/'+encodeURIComponent(orgId)+'/projects/timeline?'+query;
}

export function homeQualityAlertHref(orgId:string,alert:Pick<GoldenAlert,'projectId'|'recordId'|'kind'>){
 const projectId=commerceRecordId(alert.projectId),recordId=commerceRecordId(alert.recordId);
 if(!orgId||!projectId||!recordId)return null;
 const tenant='/'+encodeURIComponent(orgId);
 if(alert.kind==='deliverable')return tenant+'/qualite/livrables?'+new URLSearchParams({view:'pilotage',projectId,recordId});
 if(alert.kind==='risk')return tenant+'/qualite/risques?'+new URLSearchParams({view:'pilotage',projectId,riskRecord:recordId});
 const query=new URLSearchParams({view:'quality',qualityTable:'project_actions',qualityRecord:recordId});
 return tenant+'/projects/'+projectId+'?'+query;
}
