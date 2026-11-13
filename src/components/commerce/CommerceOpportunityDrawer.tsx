'use client';

import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {useQuery} from '@tanstack/react-query';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6Drawer,P6EmptyState,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {avvProjectHref,commerceOpportunityAvvHref,commerceCockpitHref,commerceForecastReturnHref,commercePartyHref,type CommerceOpportunityDetail} from '@/lib/business/commerceContinuity';
import {getCommerceOpportunityDrawerCopy} from './commerceOpportunityDrawerCopy';

export function CommerceOpportunityDrawer({orgId,opportunityId,canOpenAvv,onClose}:{orgId:string;opportunityId:string;canOpenAvv:boolean;onClose:()=>void}){
 const copy=getCommerceOpportunityDrawerCopy(useP6SelectorLanguage());
 const searchParams=useSearchParams();
 const {active,allowedModules}=useP6Tenant();
 const query=useQuery<CommerceOpportunityDetail>({queryKey:['commerce-opportunity-detail',orgId,opportunityId],retry:false,queryFn:async({signal})=>{
  const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?module=commerce&opportunityDetail=${encodeURIComponent(opportunityId)}`,{signal,cache:'no-store'});
  const data=await response.json();
  if(!response.ok||data?.id!==opportunityId)throw Error('OPPORTUNITY_DETAIL_UNAVAILABLE');
  return data;
 }});
 const data=query.isSuccess?query.data:null;
 const partyHref=commercePartyHref(orgId,data?.linkedPartyId);
 const avvHref=canOpenAvv?commerceOpportunityAvvHref(orgId,data?.id,searchParams):null;
 const projectHref=avvProjectHref(orgId,data?.linkedProjectId,active,allowedModules);
 const forecastHref=commerceForecastReturnHref(orgId,searchParams);
 const cockpitHref=commerceCockpitHref(orgId,{view:searchParams.get('cockpitView'),search:searchParams.get('cockpitSearch'),issue:searchParams.get('cockpitIssue')});
 return <P6Drawer title={data?.title??copy.title} subtitle={data?.code} onClose={onClose} size="large" expandable>
  {query.isPending&&<p role="status">{copy.loading}</p>}
  {query.isError&&<P6EmptyState title={copy.unavailable} description={copy.unavailableDetail} action={<P6Button onClick={()=>void query.refetch()}>{copy.retry}</P6Button>}/>}
  {data&&<>
   <P6PropertyGrid items={[{label:copy.reference,value:data.code},{label:copy.description,value:data.description?.trim()?data.description:copy.missing}]}/>
   <nav aria-label={copy.relatedActions} className="flex flex-wrap gap-2">
    {forecastHref?<Link href={forecastHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.returnForecast}</Link>:cockpitHref&&<Link href={cockpitHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.returnCockpit}</Link>}
    {partyHref&&<Link href={partyHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.openOrganization}</Link>}
    {avvHref&&<Link href={avvHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.openAvv}</Link>}
    {projectHref&&<Link href={projectHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.openProject}</Link>}
   </nav>
  </>}
 </P6Drawer>;
}
