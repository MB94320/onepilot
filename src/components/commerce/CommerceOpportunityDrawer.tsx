'use client';

import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {useQuery} from '@tanstack/react-query';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6Drawer,P6EmptyState,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {avvProjectHref,commerceAvvHref,commerceCockpitHref,commercePartyHref,type CommerceOpportunityDetail} from '@/lib/business/commerceContinuity';

export function CommerceOpportunityDrawer({orgId,opportunityId,canOpenAvv,onClose}:{orgId:string;opportunityId:string;canOpenAvv:boolean;onClose:()=>void}){
 const english=useP6SelectorLanguage()==='EN';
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
 const avvHref=canOpenAvv?commerceAvvHref(orgId,data?.id):null;
 const projectHref=avvProjectHref(orgId,data?.linkedProjectId,active,allowedModules);
 const cockpitHref=commerceCockpitHref(orgId,{view:searchParams.get('cockpitView'),search:searchParams.get('cockpitSearch'),issue:searchParams.get('cockpitIssue')});
 return <P6Drawer title={data?.title??(english?'Opportunity details':'Fiche opportunité')} subtitle={data?.code} onClose={onClose} size="large" expandable>
  {query.isPending&&<p role="status">{english?'Loading the opportunity…':'Chargement de l’opportunité…'}</p>}
  {query.isError&&<P6EmptyState title={english?'Opportunity unavailable':'Opportunité indisponible'} description={english?'The requested opportunity could not be read in this scope.':'L’opportunité demandée est indisponible dans ce périmètre.'} action={<P6Button onClick={()=>void query.refetch()}>{english?'Retry':'Réessayer'}</P6Button>}/>}
  {data&&<>
   <P6PropertyGrid items={[{label:english?'Reference':'Référence',value:data.code},{label:'Description',value:data.description?.trim()?data.description:english?'Not provided':'Non renseigné'}]}/>
   <div className="flex flex-wrap gap-2">
    {cockpitHref&&<Link href={cockpitHref} className={goldenSecondaryButtonClassName} prefetch={false}>{english?'Return to cockpit':'Revenir au cockpit'}</Link>}
    {partyHref&&<Link href={partyHref} className={goldenSecondaryButtonClassName} prefetch={false}>{english?'Open organization':'Ouvrir l’organisation'}</Link>}
    {avvHref&&<Link href={avvHref} className={goldenSecondaryButtonClassName} prefetch={false}>{english?'Open presales dossier':'Ouvrir le dossier AVV'}</Link>}
    {projectHref&&<Link href={projectHref} className={goldenSecondaryButtonClassName} prefetch={false}>{english?'Open linked project':'Ouvrir le projet lié'}</Link>}
   </div>
  </>}
 </P6Drawer>;
}
