'use client';
import type {ReactNode} from 'react';
import {useQuery} from '@tanstack/react-query';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {requestQualityDeliverablesAuthority} from '@/lib/business/qualityDeliverablesExportAuthority';

export function QualityDeliverablesExportPolicy({orgId,children}:{orgId:string;children:ReactNode}){
 const tenant=useP6Tenant();
 const tenantReady=Boolean(tenant.active&&(tenant.active.id===orgId||tenant.active.slug===orgId)&&
  !tenant.loading&&!tenant.switching&&!tenant.error&&tenant.allowedModules.includes('quality'));
 const read=useQuery({queryKey:['quality-deliverables-authority',orgId,'read'],queryFn:()=>requestQualityDeliverablesAuthority(orgId,'read'),
  enabled:tenantReady,retry:false,staleTime:0,gcTime:0});
 const exported=useQuery({queryKey:['quality-deliverables-authority',orgId,'export'],queryFn:()=>requestQualityDeliverablesAuthority(orgId,'export'),
  enabled:tenantReady&&read.isSuccess&&!read.isFetching&&!read.isPlaceholderData&&read.data===true,retry:false,staleTime:0,gcTime:0});
 const readReady=tenantReady&&read.isSuccess&&!read.isFetching&&!read.isPlaceholderData&&read.data===true;
 const exportReady=readReady&&exported.isSuccess&&!exported.isFetching&&!exported.isPlaceholderData&&exported.data===true;
 return <P6ExportPolicyProvider value={{
  allowed:exportReady,authorize:async()=>{await requestQualityDeliverablesAuthority(orgId,'export');},
  copy:{allowed:readReady,authorize:async()=>{await requestQualityDeliverablesAuthority(orgId,'read');}},
 }}>{children}</P6ExportPolicyProvider>;
}
