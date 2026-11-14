import {projectPlanningTaskId} from './projectDetailNavigation.ts';

type DeliverableRow={id?:unknown;project_id?:unknown;archived_at?:unknown};

export function qualityDeliverableSelection(row?:DeliverableRow) {
 const recordId=projectPlanningTaskId(row?.id),recordProjectId=projectPlanningTaskId(row?.project_id);
 return recordId&&recordProjectId?{recordId,recordProjectId}:{recordId:'',recordProjectId:''};
}

/** The URL only selects a row from the current authorized and filtered register. */
export function resolveQualityDeliverable<T extends DeliverableRow>(selection:{recordId:string;recordProjectId:string;project:string},rows:readonly T[]) {
 const recordId=projectPlanningTaskId(selection.recordId);
 const projectId=projectPlanningTaskId(selection.recordProjectId||selection.project);
 const activeProject=selection.project?projectPlanningTaskId(selection.project):null;
 if(!recordId||!projectId||selection.project&&activeProject!==projectId)return null;
 return rows.find(row=>projectPlanningTaskId(row.id)===recordId&&projectPlanningTaskId(row.project_id)===projectId&&!row.archived_at)??null;
}
