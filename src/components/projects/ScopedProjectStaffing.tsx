'use client';

import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useSearchParams} from 'next/navigation';
import {staffingWorkspaceQuery,type StaffingWorkspaceView} from '@/lib/projects/staffingWorkspaceNavigation';
import {ProjectStaffingCapacityTotals} from './ProjectStaffingCapacityTotals';

export function ScopedProjectStaffing({organizationId,projectId,from,to}:{
 organizationId:string;projectId:string;from:string;to:string;
}){
 const english=useP6SelectorLanguage()==='EN';
 const {view,period}=staffingWorkspaceQuery(useSearchParams());
 const start=period.kind==='explicit'?period.from:period.kind==='default'?from:'';
 const end=period.kind==='explicit'?period.to:period.kind==='default'?to:'';
 function select(view:StaffingWorkspaceView,start:string,end:string){
  const search=new URLSearchParams({view,from:start,to:end});
  const {query}=staffingWorkspaceQuery(search);
  const suffix=query.toString();
  window.history.replaceState(null,'',window.location.pathname+(suffix?'?'+suffix:''));
 }
 return <main className="space-y-4 px-4 py-4 sm:px-5 lg:px-6">
  <h1 className="text-xl font-semibold">{english?'Project staffing':'Staffing du projet'}</h1>
  <ProjectStaffingCapacityTotals key={organizationId+'/'+projectId+'/'+start+'/'+end}
   organizationId={organizationId} projectId={projectId} initialStart={start} initialEnd={end}
   english={english} projectWorkloadOnly
   onPeriodChange={(from,to)=>select(view,from,to)}
   scopedDisplay={{view,onChange:next=>select(next,start,end)}}/>
 </main>;
}
