import {staffingCapacityPeriod} from './staffingCapacityTotals.ts';

export const staffingWorkspaceViews=[
 {key:'cards',label:'Cartes'},
 {key:'table',label:'Tableau'},
] as const;
export type StaffingWorkspaceView=(typeof staffingWorkspaceViews)[number]['key'];

/** URL presentation state only. The capacity RPC remains the source of authority. */
export function staffingWorkspaceQuery(search:Pick<URLSearchParams,'getAll'>){
 const views=search.getAll('view'),from=search.getAll('from'),to=search.getAll('to');
 const view=views.length===1&&views[0]==='table'?'table':'cards';
 const period=from.length===0&&to.length===0?{kind:'default'} as const:
  from.length===1&&to.length===1&&staffingCapacityPeriod(from[0],to[0])
   ?{kind:'explicit',from:from[0],to:to[0]} as const:{kind:'invalid'} as const;
 const query=new URLSearchParams();
 if(view==='table')query.set('view',view);
 if(period.kind==='explicit'){
  query.set('from',period.from);
  query.set('to',period.to);
 }
 return {view,period,query} as const;
}
