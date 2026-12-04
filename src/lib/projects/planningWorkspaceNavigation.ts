import type {PlanningNetwork} from '../business/projectPlanning.ts';
import {scopedWorkspaceRoutes} from '../business/scopedWorkspaceRoutes.ts';

export const planningWorkspaceViews = ['wbs','gantt','critical','alerts'] as const;
export type PlanningWorkspaceView = typeof planningWorkspaceViews[number];
export const delegatedPlanningViews = ['wbs','gantt','critical','alerts'] as const satisfies readonly PlanningWorkspaceView[];
export type DelegatedPlanningView = typeof delegatedPlanningViews[number];

export function planningWorkspaceViewLabels(english:boolean):Record<PlanningWorkspaceView,string>{
 return {wbs:"WBS",gantt:"Gantt",critical:english?"Critical path":"Chemin critique",alerts:english?"Alerts":"Alertes"};
}

const projectIdPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function delegatedWbsRelativePath(projectId:string):string|null{
 if(!projectIdPattern.test(projectId))return null;
 const query=new URLSearchParams({access:"wbs",view:"wbs",projectId:projectId.toLowerCase()});
 return scopedWorkspaceRoutes.planning.path+"?"+query;
}
export function delegatedWbsPath(tenantReference:string,projectId:string):string|null{
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(tenantReference))return null;
 const path=delegatedWbsRelativePath(projectId);
 return path?"/"+encodeURIComponent(tenantReference)+path:null;
}

/** This link selects a view, never grants access to the project. */
export function delegatedPlanningRequest(query:Record<string,string|string[]|undefined>){
 if(!Object.hasOwn(query,"access"))return {kind:"standard"} as const;
 const view=delegatedPlanningViews.find(value=>value===(query.view??"wbs"));
 if(query.access!=="wbs"||!view||typeof query.projectId!=="string"||!projectIdPattern.test(query.projectId))return {kind:"invalid"} as const;
 return {kind:"delegated",projectId:query.projectId.toLowerCase(),view} as const;
}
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

const dependencyFromKey='recordDependencyFrom';

function readSingleRecordId(search:Pick<URLSearchParams,'getAll'>,key:string):string{
 const values=search.getAll(key);
 const id=values.length===1?values[0].trim():'';
 return id.length<=128?id:'';
}

/** A selected planning/business record is navigation context, never authority. */
export function readProjectRecordSelection(search:Pick<URLSearchParams,'getAll'>):string{
 return readSingleRecordId(search,'recordId');
}

export function readProjectRecordDependencyFrom(search:Pick<URLSearchParams,'getAll'>):string{
 return readSingleRecordId(search,dependencyFromKey);
}

/** Preserve the active view and filters while opening or closing a record drawer. */
export function projectRecordSelectionQuery(search:Search,recordId:string,dependencyFrom=''):string{
 const next=new URLSearchParams(search.toString());
 const value=recordId.trim();
 if(value&&value.length<=128)next.set('recordId',value);else next.delete('recordId');
 if(next.has('recordId')&&dependencyFrom&&dependencyFrom!==value&&dependencyFrom.length<=128)next.set(dependencyFromKey,dependencyFrom);
 else next.delete(dependencyFromKey);
 return next.toString();
}

type ProjectRecord={id?:unknown;project_id?:unknown;organization_id?:unknown;archived_at?:unknown;status?:unknown};

export function resolveProjectRecordSelection<T extends ProjectRecord>(visibleRows:readonly T[],recordId:string):T|null{
 if(!recordId)return null;
 const matches=visibleRows.filter(row=>String(row.id)===recordId);
 return matches.length===1?matches[0]:null;
}

/** Only directly related, unambiguous tasks from the same visible project and tenant are actionable. */
export function projectRecordDependencies<T extends ProjectRecord>(
 selected:T|null,visibleRows:readonly T[],network:PlanningNetwork|undefined,organizationId:string,
){
 const targets=new Map<string,T>();
 if(!selected?.project_id||selected.organization_id!==organizationId||selected.archived_at||selected.status==='archived'||!network||network.error)return targets;
 const node=network.nodes.find(item=>item.id===selected.id);
 if(!node)return targets;
 const ids=new Set([...node.predecessors,...node.successors]);
 const ambiguous=new Set<string>();
 for(const row of visibleRows){
  const id=String(row.id);
  if(!ids.has(id)||ambiguous.has(id))continue;
  if(targets.delete(id)){
   ambiguous.add(id);
   continue;
  }
  if(row.project_id!==selected.project_id||row.organization_id!==organizationId||row.archived_at||row.status==='archived')ambiguous.add(id);
  else targets.set(id,row);
 }
 return targets;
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
