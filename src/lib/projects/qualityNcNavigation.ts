import { projectPlanningTaskId } from './projectDetailNavigation.ts';

type Row=Record<string,unknown>;
type NcSelection={ncRecord:string;ncProject:string;ncAction:string};

export function isOrganizationNonconformity(row:Row|undefined){
 return row?.project_id===null&&row.nonconformity_type==='organization';
}
function ncScope(row?:Row){
 return isOrganizationNonconformity(row)?'organization':projectPlanningTaskId(row?.project_id);
}

export function qualityNcSelection(row?:Row,actionId?:unknown):NcSelection {
 const ncRecord=projectPlanningTaskId(row?.id),ncProject=ncScope(row);
 return ncRecord&&ncProject?{ncRecord,ncProject,ncAction:ncProject==='organization'?'':projectPlanningTaskId(actionId)??''}:{ncRecord:'',ncProject:'',ncAction:''};
}

export function readQualityNcSelection(query:Pick<URLSearchParams,'getAll'>) {
 const keys=['ncRecord','ncProject','ncAction'] as const;
 const values=keys.map(key=>query.getAll(key));
 if(values.every(value=>value.length===0))return {state:'none' as const};
 const [ncRecord,project,ncAction]=values.map(value=>value.length===1?projectPlanningTaskId(value[0]):null);
 const ncProject=values[1].length===1&&values[1][0]==='organization'?'organization':project;
 if(!ncRecord||!ncProject||(values[2].length&&(!ncAction||ncProject==='organization')))return {state:'invalid' as const};
 return {state:'ready' as const,ncRecord,ncProject,ncAction:ncAction??''};
}

export function resolveQualityNc<T extends Row>(selection:NcSelection,rows:readonly T[],tenant:string) {
 const matches=rows.filter(row=>row.organization_id===tenant&&!row.archived_at&&
  projectPlanningTaskId(row.id)===selection.ncRecord&&ncScope(row)===selection.ncProject);
 return matches.length===1?matches[0]:null;
}

export function qualityNcActionParent<T extends Row>(action:Row,rows:readonly T[],expectedProject?:string) {
 if(action.archived_at||!projectPlanningTaskId(action.id))return null;
 const project=projectPlanningTaskId(action.project_id);
 const sources=[
  ...(action.source_entity_type==='nonconformity'?[projectPlanningTaskId(action.source_entity_id)]:[]),
  ...(action.origin_type==='nonconformity'?[projectPlanningTaskId(action.origin_id)]:[]),
 ];
 const [id]=sources;
 if(!id||sources.some(source=>source!==id)||!project||typeof action.organization_id!=='string'||!action.organization_id||
    (expectedProject!==undefined&&projectPlanningTaskId(expectedProject)!==project))return null;
 return resolveQualityNc({ncRecord:id,ncProject:project,ncAction:''},rows,action.organization_id);
}

/** Return through the already-selected NC only for its verified CAPA. */
export function qualityNcReturnsToParent(action:Row,parent:Row,expectedParentId:string){
 const id=projectPlanningTaskId(expectedParentId);
 return id!==null&&projectPlanningTaskId(parent.id)===id&&qualityNcActionParent(action,[parent])===parent;
}

export function resolveQualityNcAction<T extends Row>(requestedId:string,source:Row,linkedActions:readonly T[]) {
 const id=projectPlanningTaskId(requestedId);
 if(!id)return null;
 const matches=linkedActions.filter(action=>projectPlanningTaskId(action.id)===id);
 return matches.length===1&&qualityNcActionParent(matches[0],[source])===source?matches[0]:null;
}

/** Return only verified CAPA from this project and retain uncertainty about a claimed link. */
export function qualityNcActionLinks<T extends Row>(source:Row,actions:readonly T[]){
 const sourceId=projectPlanningTaskId(source.id),projectId=projectPlanningTaskId(source.project_id);
 const rows:T[]=[],unverified:T[]=[];
 if(!sourceId||!source.organization_id||!projectId||source.archived_at)return {rows,unverified};
 const scoped=actions.filter(action=>action.organization_id===source.organization_id&&projectPlanningTaskId(action.project_id)===projectId&&!action.archived_at&&action.status!=='archived');
 const counts=new Map<string,number>();
 for(const action of scoped){
  const id=projectPlanningTaskId(action.id);
  if(id)counts.set(id,(counts.get(id)??0)+1);
 }
 for(const action of scoped){
  const claimsSource=(action.source_entity_type==='nonconformity'&&projectPlanningTaskId(action.source_entity_id)===sourceId)||
   (action.origin_type==='nonconformity'&&projectPlanningTaskId(action.origin_id)===sourceId);
  if(!claimsSource)continue;
  const id=projectPlanningTaskId(action.id);
  if(id&&counts.get(id)===1&&qualityNcActionParent(action,[source])===source)rows.push(action);
  else unverified.push(action);
 }
 return {rows,unverified};
}
