import {qualityRiskId,qualityRiskRegisterActions} from '../projects/qualityRiskNavigation.ts';

const previewLimit=6;
type SourceEntry={id:string;code:string;title:string;href:string};
type QualityRow=Record<string,unknown>&{id:string;code:string;title:string};

function record(value:unknown):value is Record<string,unknown>{
 return value!==null&&typeof value==='object'&&!Array.isArray(value);
}

function qualityExcerpt(value:unknown,tenant:string,project:string):QualityRow[]|null{
 if(!Array.isArray(value))return null;
 const seen=new Set<string>();
 const rows:QualityRow[]=[];
 for(const row of value){
  if(!record(row)||row.organization_id!==tenant||qualityRiskId(row.project_id)!==project||row.archived_at!==null||typeof row.code!=='string'||typeof row.title!=='string')return null;
  const id=qualityRiskId(row.id);
  if(!id||seen.has(id))return null;
  seen.add(id);
  rows.push({...row,id,code:row.code,title:row.title});
 }
 return rows;
}

/** Preserve only source identity and display labels for the current authorized project. */
export function pulseQualitySource(value:unknown,tenant:string,org:string,projectReference:string){
 const project=qualityRiskId(projectReference);
 if(!record(value)||!tenant||!org||!project)return null;
 const risks=qualityExcerpt(value.risks,tenant,project);
 const actions=qualityExcerpt(value.actions,tenant,project);
 if(!risks||!actions)return null;
 const base=`/${encodeURIComponent(org)}/qualite/risques?`;
 const href=(risk:string,action?:string)=>base+new URLSearchParams({view:action?'actions':'pilotage',projectId:project,riskRecord:risk,...(action?{riskAction:action}:{})});
 const entry=(row:QualityRow,target:string):SourceEntry=>({id:row.id,code:row.code,title:row.title,href:target});
 const related=qualityRiskRegisterActions(risks,actions);
 return {
  risks:risks.slice(0,previewLimit).map(row=>entry(row,href(row.id))),
  actions:related.slice(0,previewLimit).map(({action,risk})=>entry(action,href(risk.id,action.id))),
 };
}

export async function readPulseQualitySource(org:string,tenant:string,project:string,signal:AbortSignal,fetcher:typeof fetch=fetch){
 if(!org||!tenant||!qualityRiskId(project))throw Error('QUALITY_UNAVAILABLE');
 signal.throwIfAborted();
 const response=await fetcher(`/api/organizations/${encodeURIComponent(org)}/projects/${encodeURIComponent(project)}/quality`,{cache:'no-store',credentials:'same-origin',signal});
 if(!response.ok)throw Error(response.status===401?'QUALITY_AUTH':response.status===403?'QUALITY_FORBIDDEN':'QUALITY_UNAVAILABLE');
 const data:unknown=await response.json();
 signal.throwIfAborted();
 const source=pulseQualitySource(data,tenant,org,project);
 if(!source)throw Error('QUALITY_UNAVAILABLE');
 return source;
}
