'use client';
import Link from 'next/link';
import {useMutation,useQuery} from '@tanstack/react-query';
import {P6Button,P6CoverageNotice} from '@/components/p6/P6Primitives';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {documentInternalShareHref} from '@/lib/business/documentSharing';
import {documentVersionPulseHref} from '@/lib/business/documentVersionPulseNavigation';
import {closureArchiveQuery,parseClosureArchive,type ClosureArchiveScope} from '@/lib/finance/closureArchive';

const copy={
 FR:{archive:'Archiver le PDF dans la GED',open:'Ouvrir la version archivée',pulse:'Voir la référence dans P6ONE Pulse',
  inProgress:'Archivage en cours…',tooLarge:'Le PDF dépasse la limite de 1 Mio du coffre privé.',failed:'L’archivage du PDF n’a pas pu être confirmé.',stale:'La revue a changé. Rechargez-la avant d’archiver.'},
 EN:{archive:'Archive the PDF in Documents',open:'Open the archived version',pulse:'View the reference in P6ONE Pulse',
  inProgress:'Archiving…',tooLarge:'The PDF exceeds the private vault limit of 1 MiB.',failed:'The PDF archive could not be confirmed.',stale:'The review has changed. Reload it before archiving.'},
};

export function FinanceClosureArchive({organizationId,scope,actorId,canArchive,onChanged}:{organizationId:string;scope:ClosureArchiveScope;
 actorId:string;canArchive:boolean;onChanged:()=>void;}){
 const labels=copy[scope.language];
 const {active,allowedModules}=useP6Tenant();
 const visible=active?.id===organizationId&&allowedModules.includes('documents');
 const reference=visible?active.slug:undefined;
 const endpoint='/api/organizations/'+encodeURIComponent(organizationId)+'/finance/closure-archive';
 async function read(signal:AbortSignal|undefined,write:boolean){
  const response=await fetch(endpoint+(write?'':'?'+closureArchiveQuery(scope)),{
   method:write?'POST':'GET',signal,cache:'no-store',
   ...(write?{headers:{'Content-Type':'application/json'},body:JSON.stringify(scope)}:{})});
  if(!response.ok)throw Error(String(response.status));
  const result=await response.json();
  if(result===null&&!write)return null;
  const parsed=parseClosureArchive(result,scope,organizationId);
  if(parsed.status!=='archived')throw Error('FINANCE_REVIEW_ARCHIVE_INVALID');
  return parsed;
 }
 const current=useQuery({queryKey:['finance-closure-archive',actorId,organizationId,scope],enabled:visible,
  queryFn:({signal})=>read(signal,false),retry:false,gcTime:0,refetchOnWindowFocus:false});
 const publish=useMutation({mutationFn:()=>read(undefined,true),retry:false,
  onError:error=>{if(error.message==='409')onChanged();}});
 if(!visible)return null;
 const archive=publish.data??current.data;
 const org=reference??organizationId;
 const pulse=archive&&allowedModules.includes('ai')
  ?documentVersionPulseHref(org,'Finance',archive.documentId,archive.versionId):null;
 if(archive)return <div className="flex flex-wrap gap-3 text-sm">
  <Link className="underline" href={documentInternalShareHref(org,archive.documentId,archive.versionId)} prefetch={false}>{labels.open}</Link>
  {pulse&&<Link className="underline" href={pulse} prefetch={false}>{labels.pulse}</Link>}
 </div>;
 if(!canArchive||current.data!==null||current.isFetching)return null;
 return <div className="flex flex-wrap items-center gap-2">
  <P6Button onClick={()=>publish.mutate()} disabled={publish.isPending}>
   {publish.isPending?labels.inProgress:labels.archive}
  </P6Button>
  {publish.isError&&<P6CoverageNotice title={publish.error.message==='409'?labels.stale:publish.error.message==='413'?labels.tooLarge:labels.failed} tone="warning">{null}</P6CoverageNotice>}
 </div>;
}
