'use client';
import type {ReactNode} from 'react';
import {useQuery} from '@tanstack/react-query';
import {P6ExportPolicyProvider} from '@/components/p6/P6ExportPolicy';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {auditAuthorityProjectId,requestAuditRegistryAuthority} from '@/lib/projects/auditExportAuthority';

/** Apply the Audit authority to the exact projects used by the current surface. */
export function AuditExtractionPolicy({orgId,projectIds,enabled=true,exportAllowed,children}:{
 orgId:string;projectIds:readonly string[];enabled?:boolean;exportAllowed?:boolean;children:ReactNode;
}){
 const {active,allowedModules,loading,switching,error}=useP6Tenant();
 const scope=[...new Set(projectIds.map(id=>id.toLowerCase()))].sort();
 const ready=Boolean(enabled&&!loading&&!switching&&!error&&active&&(active.id===orgId||active.slug===orgId)&&
  allowedModules.includes('quality')&&scope.length&&scope.every(id=>auditAuthorityProjectId.test(id)));
 const exportDecision=useQuery({
  queryKey:['audit-extraction',active?.id,orgId,scope],
  enabled:ready&&exportAllowed===undefined,retry:false,staleTime:0,
  queryFn:async()=>{await requestAuditRegistryAuthority(orgId,'export',scope);return true;},
 });
 return <P6ExportPolicyProvider value={{
  allowed:ready&&(exportAllowed??(exportDecision.isSuccess&&!exportDecision.isFetching&&exportDecision.data===true)),
  authorize:()=>requestAuditRegistryAuthority(orgId,'export',scope),
  copy:{allowed:ready,authorize:()=>requestAuditRegistryAuthority(orgId,'read',scope)},
 }}>{children}</P6ExportPolicyProvider>;
}
