'use client';
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {P6Button,P6Drawer,P6EmptyState,P6Loading} from '@/components/p6/P6Primitives';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useResourceCapabilities} from './ResourceCapabilities';
import {createClient} from '@/lib/supabase/client';
import {formatP6Date,formatP6Number} from '@/lib/p6-ui/formatters';
import {p6CountryLabel,type P6Country} from '@/lib/p6-ui/worldGeography';
import {resourceAnalysisPeriod} from '@/lib/hr/resourceAnalysisPeriod';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {resourceCountryPlanningAggregate,type ResourceCountryPlanningAssignment} from '@/lib/hr/resourceSkillCountryPlanning';

const batchSize=100;
const committedStatuses=['planned','confirmed','active'];

const planningCopy={
 fr:{
  open:'Voir le planning agrégé du pays',
  title:'Planning agrégé',
  loading:'Lecture des affectations visibles…',
  unavailable:'Planning indisponible',
  unpublished:'Agrégat indisponible sur ce mois',
  description:'Affectations planifiées, confirmées ou actives chevauchant le mois pour le pays du site professionnel.',
  people:'Ressources affectées',
  assignments:'Affectations visibles',
  retry:'Réessayer',
 },
 en:{
  open:'View aggregate planning for this country',
  title:'Aggregate planning',
  loading:'Loading visible assignments…',
  unavailable:'Planning unavailable',
  unpublished:'No reportable total for this month',
  description:'Planned, confirmed or active assignments overlapping the month for the workplace country.',
  people:'Assigned resources',
  assignments:'Visible assignments',
  retry:'Retry',
 },
} as const;

export function ResourceCountryPlanning({organizationId,actorId,country,employeeIds}:{
 organizationId:string;
 actorId:string;
 country:P6Country;
 employeeIds:readonly string[];
}){
 const tenant=useP6Tenant();
 const capabilities=useResourceCapabilities();
 const language=useP6SelectorLanguage();
 const locale=language==='EN'?'en':'fr';
 const copy=planningCopy[locale];
 const [open,setOpen]=useState(false);
 const [today]=useState(()=>{
  const now=new Date();
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 });
 const period=resourceAnalysisPeriod({mode:'month',today,offset:0,scale:'month'});
 const allowed=tenant.active?.id===organizationId&&!tenant.loading&&!tenant.switching&&!tenant.error&&
  tenant.allowedModules.includes('resources')&&capabilities.canRead&&!capabilities.skillsApprovalOnly;
 const query=useQuery({
  queryKey:['resource-country-planning',organizationId,actorId,country.alpha3,period.from,period.to,employeeIds],
  enabled:open&&allowed&&Boolean(actorId)&&!period.error,
  gcTime:0,
  retry:false,
  queryFn:async({signal})=>{
   const db=createClient();
   const assignments:ResourceCountryPlanningAssignment[]=[];
   for(let index=0;index<employeeIds.length;index+=batchSize){
    const members=employeeIds.slice(index,index+batchSize);
    const batch=await resourcePagedCollection<ResourceCountryPlanningAssignment>(async(from,to)=>{
     const {data,count,error}=await db.from('project_staffing_assignments')
      .select('id,employee_id',{count:'exact'}).eq('organization_id',organizationId)
      .in('employee_id',members).in('assignment_status',committedStatuses)
      .lte('start_date',period.to).gte('end_date',period.from)
      .order('id').range(from,to).abortSignal(signal);
     return {data,count,error};
    },row=>row.id);
    assignments.push(...batch);
   }
   return resourceCountryPlanningAggregate(employeeIds,assignments);
  },
 });

 if(!allowed)return null;
 const dateWindow=`${formatP6Date(period.from,{locale})} → ${formatP6Date(period.to,{locale})}`;
 const summary=query.isSuccess&&!query.isFetching?query.data:null;
 return <>
  <P6Button onClick={()=>setOpen(true)}>{copy.open}</P6Button>
  {open&&<P6Drawer title={`${copy.title} · ${p6CountryLabel(country,language)}`} subtitle={dateWindow} onClose={()=>setOpen(false)}>
   <div className="space-y-4">
    <p className="text-sm">{copy.description}</p>
    {query.isError?<P6EmptyState title={copy.unavailable} action={<P6Button onClick={()=>void query.refetch()}>{copy.retry}</P6Button>}/>
     :query.isPending||query.isFetching?<P6Loading label={copy.loading}/>
     :!summary?<P6EmptyState title={copy.unpublished}/>
     :<dl className="grid gap-3 sm:grid-cols-2">
      {[{label:copy.people,value:summary.peopleAssigned},{label:copy.assignments,value:summary.assignments}].map(row=><div key={row.label} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
       <dt className="text-sm">{row.label}</dt>
       <dd className="text-lg font-semibold">{formatP6Number(row.value,{locale})}</dd>
      </div>)}
     </dl>}
   </div>
  </P6Drawer>}
 </>;
}
