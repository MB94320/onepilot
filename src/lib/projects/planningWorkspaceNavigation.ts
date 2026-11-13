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
