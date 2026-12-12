'use client';
import Link from 'next/link';
import {useQuery} from '@tanstack/react-query';
import {useSearchParams} from 'next/navigation';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useAuth} from '@/lib/AuthContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {P6CoverageNotice} from '@/components/p6/P6Primitives';
import {commerceOpportunityHref,commerceRecordId} from '@/lib/business/commerceContinuity';
import {datedAvvStaffingNeed} from '@/lib/business/avvDatedStaffingNeed';
import {formatP6Date,formatP6Number} from '@/lib/p6-ui/formatters';
import {useResourceCapabilities} from './ResourceCapabilities';

export function ResourcePresalesForecast({orgId,from,to}:{orgId:string;from:string;to:string}){
 const search=useSearchParams(),cap=useResourceCapabilities();
 const tenant=useP6Tenant(),actorId=useAuth().rawUser?.id;
 const language=useP6SelectorLanguage(),english=language==='EN',locale=english?'en':'fr';
 const opportunities=search.getAll('charge_avv'),needs=search.getAll('charge_avv_need');
 const opportunityId=opportunities.length===1?commerceRecordId(opportunities[0]):null;
 const needId=needs.length===1?commerceRecordId(needs[0]):null;
 const authorized=Boolean(actorId&&cap.canRead&&!tenant.loading&&!tenant.switching&&!tenant.error&&
  (tenant.active?.id===orgId||tenant.active?.slug===orgId)&&
  tenant.allowedModules.includes('commerce')&&tenant.allowedModules.includes('resources'));
 const query=useQuery({
  queryKey:['resources-avv-staffing',actorId,tenant.active?.id,opportunityId,needId,from,to],
  enabled:authorized&&Boolean(opportunityId&&needId&&from&&to),retry:false,staleTime:0,gcTime:0,
  queryFn:async({signal})=>{
   const args=new URLSearchParams({module:'commerce',avvOpportunity:opportunityId!,avvStaffingNeed:needId!});
   const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?${args}`,
    {signal,cache:'no-store',credentials:'same-origin'});
   if(!response.ok)throw Error('AVV_STAFFING_UNAVAILABLE');
   const body=await response.json();
   if(body?.opportunityId!==opportunityId||body?.needId!==needId)throw Error('AVV_STAFFING_UNAVAILABLE');
   if(body.need===null)return null;
   const projected=datedAvvStaffingNeed({id:body.need?.id,planned_start_date:body.need?.start,planned_end_date:body.need?.end},body.need?.weightedHours);
   if(!projected||projected.id!==needId)throw Error('AVV_STAFFING_UNAVAILABLE');
   return projected.start>=from&&projected.end<=to?projected:null;
  },
 });
 if(!authorized||!opportunityId||!needId||!from||!to||query.isFetching||query.isPending||query.isPlaceholderData)return null;
 const sourceHref=commerceOpportunityHref(orgId,opportunityId);
 const title=english?'Presales workload forecast':'Charge prévisionnelle avant-vente';
 if(query.isError||!query.data)return <P6CoverageNotice title={title} tone="warning">
  {english?'The selected dated need is unavailable in this period.':'Le besoin daté sélectionné est indisponible sur cette période.'}
 </P6CoverageNotice>;
 return <P6CoverageNotice title={title}>
  <p>{formatP6Date(query.data.start,{locale})} → {formatP6Date(query.data.end,{locale})} · <strong>{formatP6Number(query.data.weightedHours,{locale,precision:2})} h</strong>
   {' '}{english?'weighted by the opportunity probability':'pondérées selon la probabilité commerciale'}</p>
  {sourceHref&&<Link className="text-sm font-medium underline" href={sourceHref} prefetch={false}>{english?'Open source opportunity':'Ouvrir l’opportunité source'}</Link>}
  <p>{english?'This amount is for the selected need. It is kept separate from assigned and approved hours.':'Cette charge concerne le seul besoin sélectionné. Elle reste distincte des heures affectées et approuvées.'}</p>
 </P6CoverageNotice>;
}
