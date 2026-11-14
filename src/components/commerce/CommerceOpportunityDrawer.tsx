'use client';

import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {useQuery} from '@tanstack/react-query';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6Drawer,P6EmptyState,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {avvProjectHref,commerceOpportunityAvvHref,commerceOpportunityLinkedPartyHref,commerceOpportunityReturn,commercePartyOpportunityReturnHref,type CommerceOpportunityDetail} from '@/lib/business/commerceContinuity';
import {formatP6Currency,formatP6Date,formatP6Percent} from '@/lib/p6-ui/formatters';
import {getCommerceOpportunityDrawerCopy} from './commerceOpportunityDrawerCopy';

export function CommerceOpportunityDrawer({orgId,opportunityId,canOpenAvv,onClose}:{orgId:string;opportunityId:string;canOpenAvv:boolean;onClose:()=>void}){
 const language=useP6SelectorLanguage();
 const copy=getCommerceOpportunityDrawerCopy(language);
 const locale=language==='EN'?'en':'fr';
 const searchParams=useSearchParams();
 const {active,allowedModules,loading,switching,error}=useP6Tenant();
 const tenantReady=Boolean(active&&(active.id===orgId||active.slug===orgId)&&!loading&&!switching&&!error&&allowedModules.includes('commerce'));
 const query=useQuery<CommerceOpportunityDetail>({queryKey:['commerce-opportunity-detail',orgId,opportunityId,active?.id],enabled:tenantReady,retry:false,staleTime:0,gcTime:0,queryFn:async({signal})=>{
  const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?module=commerce&opportunityDetail=${encodeURIComponent(opportunityId)}`,{signal,cache:'no-store'});
  if(response.status===403||response.status===404)throw Error('OPPORTUNITY_DETAIL_OUT_OF_SCOPE');
  if(!response.ok)throw Error('OPPORTUNITY_DETAIL_LOAD_FAILED');
  const data=await response.json();
  if(data?.id!==opportunityId)throw Error('OPPORTUNITY_DETAIL_UNAVAILABLE');
  return data;
 }});
 const data=tenantReady&&query.isSuccess&&query.isFetchedAfterMount&&!query.isFetching&&!query.isPlaceholderData&&query.data?.id===opportunityId?query.data:null;
 const accessUnavailable=query.error?.message==='OPPORTUNITY_DETAIL_OUT_OF_SCOPE';
 const partyHref=commerceOpportunityLinkedPartyHref(orgId,data?.id,data?.linkedPartyId,searchParams);
 const partyReturnHref=commercePartyOpportunityReturnHref(orgId,data?.id,data?.linkedPartyId,searchParams);
 const avvHref=canOpenAvv?commerceOpportunityAvvHref(orgId,data?.id,searchParams):null;
 const projectHref=avvProjectHref(orgId,data?.linkedProjectId,active,allowedModules);
 const requestedOrigin=tenantReady?commerceOpportunityReturn(orgId,searchParams):null;
 const sourceOpportunityIds=searchParams.getAll('opportunityId');
 const pulseAvailable=Boolean(data&&active&&(active.id===orgId||active.slug===orgId)&&!loading&&!switching&&!error&&allowedModules.includes('documents')&&
  sourceOpportunityIds.length===1&&sourceOpportunityIds[0]?.toLowerCase()===data.id);
 const origin=requestedOrigin?.source==='pulse'&&!pulseAvailable?null:requestedOrigin;
 const sourcePulseIntent=origin?.source==='pulse'?searchParams.get('sourcePulseIntent'):null;
 const contextualAvvHref=avvHref&&sourcePulseIntent?`${avvHref}&${new URLSearchParams({sourcePulseIntent})}`:avvHref;
 const returnLabels={forecast:copy.returnForecast,cockpit:copy.returnCockpit,document:copy.returnDocument,pulse:copy.returnPulse};
 return <P6Drawer title={data?.title??copy.title} subtitle={data?.code} onClose={onClose} size="large" expandable>
  {(query.isPending||query.isFetching)&&<p role="status">{copy.loading}</p>}
  {query.isError&&<P6EmptyState title={copy.unavailable}
   description={accessUnavailable?copy.accessUnavailable:query.error.message==='OPPORTUNITY_DETAIL_UNAVAILABLE'?copy.unavailableDetail:copy.loadFailed}
   action={!accessUnavailable&&<P6Button onClick={()=>void query.refetch()}>{copy.retry}</P6Button>}/>}
  {data&&<P6PropertyGrid items={[
   {label:copy.reference,value:data.code},
   {label:copy.amount,value:data.currency?formatP6Currency(data.estimatedRevenue,{locale,currency:data.currency,precision:2,fallback:copy.missing}):copy.missing},
   {label:copy.probability,value:formatP6Percent(data.probability,{locale,precision:1,fallback:copy.missing})},
   {label:copy.targetDate,value:formatP6Date(data.targetDate,{locale,fallback:copy.missing})},
   {label:copy.description,value:data.description?.trim()?data.description:copy.missing},
  ]}/>}
  {(origin||partyHref||avvHref||projectHref)&&<nav aria-label={copy.relatedActions} className="flex flex-wrap gap-2">
    {origin&&<Link href={origin.href} className={goldenSecondaryButtonClassName} prefetch={false}>{returnLabels[origin.source]}</Link>}
    {partyReturnHref?<Link href={partyReturnHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.returnParty}</Link>:partyHref&&<Link href={partyHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.openOrganization}</Link>}
    {contextualAvvHref&&<Link href={contextualAvvHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.openAvv}</Link>}
    {projectHref&&<Link href={projectHref} className={goldenSecondaryButtonClassName} prefetch={false}>{copy.openProject}</Link>}
   </nav>}
 </P6Drawer>;
}
