'use client';

import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {ProjectStaffingCapacityTotals} from './ProjectStaffingCapacityTotals';

export function ScopedProjectStaffing({organizationId,projectId,from,to}:{
 organizationId:string;projectId:string;from:string;to:string;
}){
 const english=useP6SelectorLanguage()==='EN';
 return <main className="space-y-4 px-4 py-4 sm:px-5 lg:px-6">
  <h1 className="text-xl font-semibold">{english?'Project staffing':'Staffing du projet'}</h1>
  <ProjectStaffingCapacityTotals key={organizationId+'/'+projectId+'/'+from+'/'+to}
   organizationId={organizationId} projectId={projectId} initialStart={from} initialEnd={to}
   english={english} projectWorkloadOnly/>
 </main>;
}
