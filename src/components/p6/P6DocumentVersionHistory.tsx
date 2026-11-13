'use client';

import {useQuery} from '@tanstack/react-query';
import {P6Button} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {documentStatusLabel,documentVersionRequestPath,type DocumentVersionRead} from '@/lib/business/documentReferences';
import {formatP6DateTime} from '@/lib/p6-ui/formatters';

export function P6DocumentVersionHistory({orgId,documentId,view='catalogue'}:{
 orgId:string;documentId:string;view?:'catalogue'|'quality';
}) {
 const language=useP6SelectorLanguage();
 const locale=language==='EN'?'en':'fr';
 const copy=language==='EN'?{
  label:'Document versions',title:'Document versions',loading:'Reading versions…',empty:'No accessible version in the register.',
  retry:'Retry',version:'Version',unauthorized:'Sign in again to view versions.',
  forbidden:'You do not have access to this document version history.',unavailable:'The version register is unavailable.',
  incomplete:'The version register response is incomplete.',
 }:{
  label:'Versions documentaires',title:'Versions documentaires',loading:'Lecture des versions…',empty:'Aucune version accessible dans le registre.',
  retry:'Réessayer',version:'Version',unauthorized:'Reconnectez-vous pour consulter les versions.',
  forbidden:'Vous n’avez pas accès à l’historique des versions de ce document.',unavailable:'Le registre des versions est indisponible.',
  incomplete:'La réponse du registre des versions est incomplète.',
 };
 const versions=useQuery<DocumentVersionRead[]>({
  queryKey:['document-versions',orgId,view,documentId],
  staleTime:0,gcTime:0,retry:false,
  queryFn:async({signal})=>{
   const response=await fetch(documentVersionRequestPath(orgId,documentId,view),{cache:'no-store',credentials:'same-origin',signal});
   if(!response.ok)throw Error(response.status===401?copy.unauthorized:response.status===403?copy.forbidden:copy.unavailable);
   const result=await response.json();
   if(!Array.isArray(result?.versions))throw Error(copy.incomplete);
   return result.versions;
  },
 });
 return <section className="space-y-2" aria-label={copy.label}>
  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{copy.title}</h3>
  {versions.isPending?<p role="status" className="text-sm">{copy.loading}</p>:
   versions.isError?<div className="space-y-2">
    <p role="alert" className="text-sm">{versions.error.message}</p>
    <P6Button onClick={()=>void versions.refetch()}>{copy.retry}</P6Button>
   </div>:!versions.data.length?<p role="status" className="text-sm">{copy.empty}</p>:
   <ol className="space-y-2">{versions.data.map(version=><li key={version.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
    <span className="font-medium">{copy.version} {version.number}</span>
    <span>{documentStatusLabel(version.status,locale)}</span>
    <time dateTime={version.createdAt} className="text-xs text-slate-600 dark:text-slate-300">{formatP6DateTime(version.createdAt,{locale})}</time>
   </li>)}</ol>}
 </section>;
}
