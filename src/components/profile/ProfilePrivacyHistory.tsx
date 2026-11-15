"use client";

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { GoldenBlock, goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';
import { P6DataTable } from '@/components/p6/P6DataTable';
import { P6ActionMenu, P6Button, P6CoverageNotice, P6Drawer, P6SemanticBadge } from '@/components/p6/P6Primitives';
import { useWorkspaceQuery } from '@/components/p6/useWorkspaceQuery';
import { formatP6DateTime } from '@/lib/p6-ui/formatters';
import { organizationPrivacyFromProfileHref, profilePrivacyOrganizations, selectedPrivacyRequest, type PrivacyRequestType } from '@/lib/profile/privacyRequest';
import { useAuth } from '@/lib/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { readPrivacyRequestSummary, requestedPrivacyRequestId } from '@/lib/profile/privacyRequestDetail';
import type { ProfileModel } from '@/lib/profile/profileContract';
import { getAccountPrivacyCopy } from './accountPrivacyCopy';

const requestDefaults = { profile_privacy_request: '', profile_privacy_organization: '' };
const statusTones = {submitted:'info',in_review:'info',approved:'info',rejected:'danger',completed:'success',cancelled:'neutral',active:'success'} as const;

export function ProfilePrivacyHistory({model,language}:{model:ProfileModel;language:string}) {
  const copy=getAccountPrivacyCopy(language);
  const {rawUser,memberships,isLoadingAuth}=useAuth();
  const locale=language==='EN'?'en':'fr';
  const params=useSearchParams();
  const selection=params.getAll('profile_privacy_request');
  const linkedOrganization=params.getAll('profile_privacy_organization');
  const linked=linkedOrganization.length>0;
  const id=requestedPrivacyRequestId(selection),tenantId=requestedPrivacyRequestId(linkedOrganization),userId=rawUser?.id;
  const [,updateWorkspace]=useWorkspaceQuery(requestDefaults);
  const select=(id:string)=>updateWorkspace({profile_privacy_request:id,profile_privacy_organization:''});
  const close=()=>select('');
  const canReadLinked=Boolean(userId&&!isLoadingAuth&&id&&tenantId);
  const request=useQuery({queryKey:['profile-privacy-request',userId,tenantId,id],enabled:canReadLinked,retry:false,staleTime:0,gcTime:0,
    queryFn:({signal})=>tenantId&&userId&&id?readPrivacyRequestSummary(createClient(),tenantId,userId,id,signal):Promise.resolve(null)});
  const readingLinked=canReadLinked&&(request.isPending||request.isFetching||request.isPlaceholderData);
  const selected=userId&&!isLoadingAuth&&id?(linked
    ?canReadLinked&&request.isSuccess&&!readingLinked?request.data:null
    :selectedPrivacyRequest(id,model.privacy)):null;
  const organization=selected?model.organizations.find(row=>row.id===selected.organization_id):undefined;
  const preparationOrganizations=rawUser&&!isLoadingAuth?profilePrivacyOrganizations(model.organizations,memberships):[];
  const organizationRequestHref=selected&&organization?.status==='active'?organizationPrivacyFromProfileHref(organization.id,selected.id):null;
  const requestLabel=(value:string)=>Object.hasOwn(copy.types,value)?copy.types[value as PrivacyRequestType]:copy.unknown;
  const statusLabel=(value:string)=>Object.hasOwn(copy.statuses,value)?copy.statuses[value as keyof typeof copy.statuses]:copy.unknown;
  const date=(value:string)=>formatP6DateTime(value,{locale,fallback:copy.unknown});
  const statusBadge=(value:string)=>{
    const known=Object.hasOwn(statusTones,value);
    return <P6SemanticBadge label={statusLabel(value)} tone={known?statusTones[value as keyof typeof statusTones]:'neutral'} semanticValue={known?value:'unknown'}/>;
  };
  return <GoldenBlock icon={ShieldCheck} title={copy.title} subtitle={copy.profile.subtitle}>
    <section className="mb-4 space-y-2" aria-label={copy.profile.prepare}>
      <h3 className="text-sm font-semibold">{copy.profile.prepare}</h3>
      {isLoadingAuth?<p role="status" className="text-sm">{copy.profile.checkingMemberships}</p>:preparationOrganizations.length===0
        ?<p className="text-sm">{copy.profile.noEligibleOrganization}</p>
        :<><p className="text-sm">{copy.profile.chooseOrganization}</p><ul className="flex flex-wrap gap-2">{preparationOrganizations.map(tenant=>{
          const href=organizationPrivacyFromProfileHref(tenant.id);
          return href&&<li key={tenant.id}><Link prefetch={false} className={goldenSecondaryButtonClassName} href={href}>{copy.profile.prepareIn(tenant.name)}</Link></li>;
        })}</ul></>}
    </section>
    {linked&&(isLoadingAuth||readingLinked)&&<p role="status" className="text-sm">{copy.followPending}</p>}
    {(selection.length>0||linked)&&!selected&&!isLoadingAuth&&!readingLinked&&<P6CoverageNotice title={copy.requestUnavailable} tone="warning"
      action={<div className="flex flex-wrap gap-2"><P6Button onClick={close}>{copy.backToHistory}</P6Button>
        {canReadLinked&&request.isError&&<P6Button onClick={()=>void request.refetch()}>{copy.retry}</P6Button>}
      </div>}>{canReadLinked&&request.isError?copy.detailReadError:linked?copy.requestUnavailableDetail:copy.profile.requestUnavailable}</P6CoverageNotice>}
    {model.unavailable.includes('Demandes de confidentialité')?<P6CoverageNotice title={copy.unavailable} tone="warning">{copy.unavailableDetail}</P6CoverageNotice>:
      <P6DataTable<ProfileModel['privacy'][number]> contextKey="profile-privacy" label={copy.register} rows={model.privacy} legend={copy.profile.coverage} emptyTitle={copy.empty}
        selectedId={selected?.id} onSelect={row=>select(row.id)} actions={row=><P6ActionMenu label={requestLabel(row.request_type)} onView={()=>select(row.id)}/>}
        columns={[
          {key:'request_type',label:copy.request,value:row=>requestLabel(row.request_type),filter:{kind:'text'}},
          {key:'status',label:copy.status,value:row=>row.status,displayValue:row=>statusLabel(row.status),render:row=>statusBadge(row.status),filter:{kind:'status',options:[...new Set(model.privacy.map(row=>row.status))].map(value=>({value,label:statusLabel(value)}))}},
          {key:'created_at',label:copy.created,value:row=>row.created_at,displayValue:row=>date(row.created_at),render:row=><span>{date(row.created_at)}</span>,filter:{kind:'date'}},
        ]}
        exportConfig={{fileName:'p6-profile-privacy',sheetName:copy.register,columns:[
          {key:'request_type',label:copy.request,value:row=>requestLabel(row.request_type)},
          {key:'status',label:copy.status,value:row=>statusLabel(row.status)},
          {key:'created_at',label:copy.created,value:row=>date(row.created_at)},
        ]}}/>}
      {selected&&<P6Drawer title={copy.detail} subtitle={requestLabel(selected.request_type)} onClose={close} footer={<P6Button onClick={close}>{copy.backToHistory}</P6Button>}>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-xs text-slate-500 dark:text-slate-400">{copy.status}</dt><dd>{statusBadge(selected.status)}</dd></div>
          <div><dt className="text-xs text-slate-500 dark:text-slate-400">{copy.created}</dt><dd className="text-sm">{date(selected.created_at)}</dd></div>
          <div><dt className="text-xs text-slate-500 dark:text-slate-400">{copy.profile.organization}</dt><dd className="text-sm">{organization?.name??copy.unknown}</dd></div>
        </dl>
        {organizationRequestHref&&<Link prefetch={false} className={`mt-4 ${goldenSecondaryButtonClassName}`} href={organizationRequestHref}>{copy.profile.viewOrganization}</Link>}
      </P6Drawer>}
  </GoldenBlock>;
}
