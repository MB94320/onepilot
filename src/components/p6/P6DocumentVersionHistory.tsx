'use client';

import {useQuery} from '@tanstack/react-query';
import type {ReactNode} from 'react';
import {P6Button,P6CoverageNotice} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {documentStatusLabel,documentVersionRequestPath,type DocumentVersionRead} from '@/lib/business/documentReferences';
import {formatP6DateTime} from '@/lib/p6-ui/formatters';

export function P6DocumentVersionHistory({orgId,documentId,view='catalogue',selectedVersionId=null,onSelectVersion,onClearVersion,verifiedSelectionNotice}:{
 orgId:string;documentId:string;view?:'catalogue'|'quality';selectedVersionId?:string|null;onSelectVersion?:(versionId:string)=>void;
 onClearVersion?:()=>void;verifiedSelectionNotice?:ReactNode;
}) {
 const language=useP6SelectorLanguage();
 const locale=language==='EN'?'en':'fr';
 const copy=language==='EN'?{
  label:'Document versions',title:'Document versions',loading:'Reading versions…',empty:'No accessible version in the register.',
  retry:'Retry',version:'Version',unauthorized:'Sign in again to view versions.',
  forbidden:'You do not have access to this document version history.',unavailable:'The version register is unavailable.',
  incomplete:'The version register response is incomplete.',open:'Open exact version',selected:'Selected version',selectedUnavailable:'The requested version is not accessible in this document history.',
  back:'Back to version history',
 }:{
  label:'Versions documentaires',title:'Versions documentaires',loading:'Lecture des versions…',empty:'Aucune version accessible dans le registre.',
  retry:'Réessayer',version:'Version',unauthorized:'Reconnectez-vous pour consulter les versions.',
  forbidden:'Vous n’avez pas accès à l’historique des versions de ce document.',unavailable:'Le registre des versions est indisponible.',
  incomplete:'La réponse du registre des versions est incomplète.',open:'Ouvrir la version exacte',selected:'Version sélectionnée',selectedUnavailable:'La version demandée n’est pas accessible dans cet historique documentaire.',
  back:'Retour à l’historique des versions',
 };
 const versions=useQuery<DocumentVersionRead[]>({
  queryKey:['document-versions',orgId,view,documentId],
  staleTime:0,gcTime:0,retry:false,
  queryFn:async({signal})=>{
   const response=await fetch(documentVersionRequestPath(orgId,documentId,view),{cache:'no-store',credentials:'same-origin',signal});
   if(!response.ok)throw Error(response.status===401?'unauthorized':response.status===403?'forbidden':'unavailable');
   const result=await response.json();
   if(!Array.isArray(result?.versions))throw Error('incomplete');
   return result.versions;
  },
 });
 const confirmed=versions.isSuccess&&!versions.isFetching;
 const selectedVersion=confirmed?versions.data?.find(version=>version.id===selectedVersionId)??null:null;
 const selectedUnavailable=Boolean(selectedVersionId&&confirmed&&!selectedVersion);
 const error=versions.error?.message;
 const errorLabel=error==='unauthorized'||error==='forbidden'||error==='incomplete'?copy[error]:copy.unavailable;
 const clearSelection=onClearVersion?<P6Button onClick={onClearVersion}>{copy.back}</P6Button>:undefined;
 return <section className="space-y-2" aria-label={copy.label}>
  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{copy.title}</h3>
  {versions.isPending||versions.isFetching?<p role="status" className="text-sm">{copy.loading}</p>:
   versions.isError?<div className="space-y-2">
    <p role="alert" className="text-sm">{errorLabel}</p>
    <P6Button onClick={()=>void versions.refetch()}>{copy.retry}</P6Button>
    {selectedVersionId&&clearSelection}
   </div>:!versions.data.length?<p role="status" className="text-sm">{copy.empty}</p>:
   <ol className="space-y-2">{versions.data.map(version=>{const active=version.id===selectedVersionId;const content=<><span className="font-medium">{copy.version} {version.number}</span><span>{documentStatusLabel(version.status,locale)}</span><time dateTime={version.createdAt} className="text-xs text-slate-600 dark:text-slate-300">{formatP6DateTime(version.createdAt,{locale})}</time>{active&&<span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">{copy.selected}</span>}</>;return <li key={version.id} className={`rounded-lg border px-3 py-2 text-sm ${active?'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/30':'border-slate-200 dark:border-slate-700'}`}>{onSelectVersion?<button type="button" className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 text-left" aria-label={`${copy.open} ${version.number}`} aria-pressed={active} onClick={()=>onSelectVersion(version.id)}>{content}</button>:<div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">{content}</div>}</li>;})}</ol>}
  {selectedUnavailable&&<P6CoverageNotice title={copy.title} tone="warning" action={clearSelection}>{copy.selectedUnavailable}</P6CoverageNotice>}
  {selectedVersion&&verifiedSelectionNotice}
 </section>;
}
