export const planningWorkspaceViews = ['wbs','gantt','critical','alerts'] as const;
export type PlanningWorkspaceView = typeof planningWorkspaceViews[number];
const queryKeys = {search:'q',status:'status',project:'projectId',client:'clientId',manager:'managerId',priority:'priority',origin:'origin',effectiveness:'effectiveness',start:'start',end:'end',risk:'risk',critical:'critical'} as const;
export type PlanningFilterKey = keyof typeof queryKeys;
export type PlanningFilters = Record<PlanningFilterKey,string>;
type Search = {get:(key:string)=>string|null;toString:()=>string};

export function readPlanningWorkspace(search:Search,initialProjectId?:string):{view:PlanningWorkspaceView;filters:PlanningFilters}{
 const requested=search.get('view');
 const view=planningWorkspaceViews.find(value=>value===requested)??'wbs';
 const filters=Object.fromEntries(Object.entries(queryKeys).map(([key,param])=>[key,search.get(param)??(key==='project'?initialProjectId||'all':['search','start','end'].includes(key)?'':'all')])) as PlanningFilters;
 return {view,filters};
}

/** Merge only the changed control; preserve project, other filters and foreign context. */
export function planningWorkspaceQuery(search:Search,change:{view?:PlanningWorkspaceView;filter?:{key:PlanningFilterKey;value:string}}):string{
 const next=new URLSearchParams(search.toString());
 if(change.view)next.set('view',change.view);
 if(change.filter){const {key,value}=change.filter;const param=queryKeys[key];if(value)next.set(param,value);else next.delete(param);}
 return next.toString();
}

/** A selected planning/business record is navigation context, never authority. */
export function readProjectRecordSelection(search:Pick<URLSearchParams,'get'>):string{
 const value=(search.get('recordId')??'').trim();
 return value.length<=128?value:'';
}

/** Preserve the active view and filters while opening or closing a record drawer. */
export function projectRecordSelectionQuery(search:Search,recordId:string):string{
 const next=new URLSearchParams(search.toString());
 const value=recordId.trim();
 if(value&&value.length<=128)next.set('recordId',value);else next.delete('recordId');
 return next.toString();
}

/** Match a milestone against its effective scheduled date and its own critical flag. */
export function timelineMilestoneMatches(row:{planned_date?:unknown;forecast_date?:unknown;critical?:unknown},scope:{start:string;end:string;critical:string}) {
 const date=row.forecast_date||row.planned_date;
 if((scope.start||scope.end)&&(typeof date!=='string'||!date))return false;
 if(typeof date==='string'&&((scope.start&&date<scope.start)||(scope.end&&date>scope.end)))return false;
 if(scope.critical==='all')return true;
 return scope.critical==='yes'?row.critical===true:row.critical===false;
}

type TimelineProject = {
 id?: unknown; code?: unknown; name?: unknown; description?: unknown; client_name?: unknown;
 manager_name?: unknown; program_name?: unknown; project_manager_employee_id?: unknown; status?: unknown;
 archived_at?: unknown;
};

export function timelineProjectSearchText(project: TimelineProject){
 return [project.code,project.name,project.description,project.client_name,project.manager_name,project.program_name].join(' ').toLowerCase();
}

/** Keep a readable parent card whenever a milestone survived the workspace filters. */
export function timelineProjectMatches(
 project: TimelineProject,
 scope: Pick<PlanningFilters,'search'|'status'|'project'|'client'|'manager'>,
 clientKey: string,
 visibleMilestoneProjectIds: ReadonlySet<string>,
){
 const id=String(project.id??'');
 if(!id||(scope.project!=='all'&&id!==scope.project)||(scope.client!=='all'&&clientKey!==scope.client))return false;
 if(visibleMilestoneProjectIds.has(id))return true;
 const status=project.archived_at?'archived':project.status;
 return (!scope.search.trim()||timelineProjectSearchText(project).includes(scope.search.trim().toLowerCase()))&&
  (scope.status==='all'||status===scope.status)&&
  (scope.manager==='all'||project.project_manager_employee_id===scope.manager);
}
