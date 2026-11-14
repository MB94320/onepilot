import { projectPlanningTaskId } from './projectDetailNavigation.ts';

type Row=Record<string,unknown>;
type NcSelection={ncRecord:string;ncProject:string;ncAction:string};

export function qualityNcSelection(row?:Row,actionId?:unknown):NcSelection {
 const ncRecord=projectPlanningTaskId(row?.id),ncProject=projectPlanningTaskId(row?.project_id);
 return ncRecord&&ncProject?{ncRecord,ncProject,ncAction:projectPlanningTaskId(actionId)??''}:{ncRecord:'',ncProject:'',ncAction:''};
}

export function readQualityNcSelection(query:Pick<URLSearchParams,'getAll'>) {
 const keys=['ncRecord','ncProject','ncAction'] as const;
 const values=keys.map(key=>query.getAll(key));
 if(values.every(value=>value.length===0))return {state:'none' as const};
 const [ncRecord,ncProject,ncAction]=values.map(value=>value.length===1?projectPlanningTaskId(value[0]):null);
 if(!ncRecord||!ncProject||(values[2].length&&!ncAction))return {state:'invalid' as const};
 return {state:'ready' as const,ncRecord,ncProject,ncAction:ncAction??''};
}

export function resolveQualityNc<T extends Row>(selection:NcSelection,rows:readonly T[],tenant:string) {
 const matches=rows.filter(row=>row.organization_id===tenant&&!row.archived_at&&
  projectPlanningTaskId(row.id)===selection.ncRecord&&projectPlanningTaskId(row.project_id)===selection.ncProject);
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
 const matches=linkedActions.filter(action=>projectPlanningTaskId(action.id)===id&&qualityNcActionParent(action,[source])!==null);
 return matches.length===1?matches[0]:null;
}
