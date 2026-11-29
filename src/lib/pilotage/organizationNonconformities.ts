import {qualityNcSelection} from '../projects/qualityNcNavigation.ts';
import {pilotageAlertSourceHref} from './alertSourceNavigation.ts';

const openStatuses=new Set(['open','in_progress','pending','review']);

function dateOnly(value:unknown){
 return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value:null;
}

export function pilotageOrganizationNcEvidence(
 rows:readonly Record<string,unknown>[],
 {tenant,organization,asOf,complete,projectFocus}:{tenant:string;organization:string;asOf:string;complete:boolean;projectFocus:boolean},
){
 if(!complete||projectFocus||!tenant||!dateOnly(asOf))return null;
 const base=pilotageAlertSourceHref(organization,'nonconformities',null);
 if(!base)return null;
 return rows.flatMap(row=>{
  const {ncRecord,ncProject}=qualityNcSelection(row);
  const detected=dateOnly(row.detected_at);
  if(row.organization_id!==tenant||row.archived_at!==null||ncProject!=='organization'||
    !openStatuses.has(String(row.status))||(detected!==null&&detected>asOf))return [];
  const criteria=new URLSearchParams({view:'pilotage',ncRecord,ncProject});
  return [{id:ncRecord,code:String(row.code??''),title:String(row.title??''),detected,
    due:dateOnly(row.due_date),href:`${base}?${criteria}`}];
 }).sort((left,right)=>(right.detected??'').localeCompare(left.detected??'')||left.code.localeCompare(right.code));
}
