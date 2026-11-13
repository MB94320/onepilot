'use client';
import {useQuery} from '@tanstack/react-query';
import type {DeliveryProjectSource} from '@/lib/projects/deliveryBaseline';

export function useDeliveryMetricSources(orgId:string,rows:readonly Record<string,unknown>[],enabled:boolean){
 const projects=[...new Set(rows.filter(row=>!row.archived_at).map(row=>String(row.project_id??'')))].filter(Boolean).sort();
 return useQuery<{sources:DeliveryProjectSource[]}>({
  queryKey:['delivery-baselines',orgId,projects],enabled:enabled&&projects.length>0,retry:false,staleTime:0,
  queryFn:async({signal})=>{
   const sources:DeliveryProjectSource[]=[];
   for(let index=0;index<projects.length;index+=100){
    const query=new URLSearchParams(projects.slice(index,index+100).map(id=>['project',id]));
    const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/projects/delivery-baselines?${query}`,{signal,cache:'no-store'});
    if(!response.ok)throw Error('Sources de mesure non disponibles pour ce périmètre.');
    const body=await response.json() as {sources:DeliveryProjectSource[]};sources.push(...body.sources);
   }
   return {sources};
  },
 });
}
