'use client';

import {useQuery} from '@tanstack/react-query';
import type {ReactNode} from 'react';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6CoverageNotice} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {documentStatusLabel,documentVersionRequestPath,type DocumentVersionRead} from '@/lib/business/documentReferences';
import {documentVersionComparison,documentVersionComparisonSwap} from '@/lib/business/documentContextLinks';
import {formatP6DateTime} from '@/lib/p6-ui/formatters';

export function P6DocumentVersionHistory({orgId,documentId,view='catalogue',selectedVersionId=null,onSelectVersion,onClearVersion,verifiedSelectionNotice,renderVerifiedSelection,exactOnly=false,comparisonVersionId=null,invalidComparison=false,onSelectComparison,onSwapComparison}:{
 orgId:string;documentId:string;view?:'catalogue'|'quality';selectedVersionId?:string|null;onSelectVersion?:(versionId:string)=>void;
 onClearVersion?:()=>void;verifiedSelectionNotice?:ReactNode;
 renderVerifiedSelection?:(version:DocumentVersionRead)=>ReactNode;exactOnly?:boolean;
 comparisonVersionId?:string|null;invalidComparison?:boolean;onSelectComparison?:(versionId:string)=>void;
 onSwapComparison?:(selectedVersionId:string,comparisonVersionId:string)=>void;
}) {
 const language=useP6SelectorLanguage();
 const locale=language==='EN'?'en':'fr';
 const copy=language==='EN'?{
  label:'Document versions',title:'Document versions',loading:'Reading versions…',empty:'No accessible version in the register.',
  retry:'Retry',version:'Version',unauthorized:'Sign in again to view versions.',
  forbidden:'You do not have access to this document version history.',unavailable:'The version register is unavailable.',
  incomplete:'The version register response is incomplete.',open:'Open exact version',selected:'Selected version',selectedUnavailable:'The requested version is not accessible in this document history.',
  back:'Back to version history',returnToRecord:'Return to current record',compare:'Compare with another version',choose:'Choose a version',comparison:'Version comparison',comparisonUnavailable:'The requested comparison cannot be confirmed in this document history.',clearComparison:'Clear comparison',openComparison:'Open this version and keep the comparison',status:'Status',date:'Recorded on',metadata:'The comparison covers version metadata. The current master file is managed separately.',
 }:{
  label:'Versions documentaires',title:'Versions documentaires',loading:'Lecture des versions…',empty:'Aucune version accessible dans le registre.',
  retry:'Réessayer',version:'Version',unauthorized:'Reconnectez-vous pour consulter les versions.',
  forbidden:'Vous n’avez pas accès à l’historique des versions de ce document.',unavailable:'Le registre des versions est indisponible.',
  incomplete:'La réponse du registre des versions est incomplète.',open:'Ouvrir la version exacte',selected:'Version sélectionnée',selectedUnavailable:'La version demandée n’est pas accessible dans cet historique documentaire.',
  back:'Retour à l’historique des versions',returnToRecord:'Revenir à la fiche courante',compare:'Comparer avec une autre version',choose:'Choisir une version',comparison:'Comparaison des versions',comparisonUnavailable:'La comparaison demandée ne peut pas être confirmée dans cet historique.',clearComparison:'Effacer la comparaison',openComparison:'Ouvrir cette version et conserver la comparaison',status:'Statut',date:'Date d’enregistrement',metadata:'La comparaison porte sur les métadonnées des versions. Le fichier maître courant est géré séparément.',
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
 const confirmed=versions.isSuccess&&!versions.isFetching&&!versions.isPlaceholderData;
 const matches=confirmed?versions.data?.filter(version=>version.id===selectedVersionId):undefined;
 const selectedVersion=matches?.length===1?matches[0]:null;
 const selectedUnavailable=Boolean(selectedVersionId&&confirmed&&!selectedVersion);
 const comparison=confirmed?documentVersionComparison(versions.data,selectedVersionId,comparisonVersionId):null;
 const comparisonUnavailable=invalidComparison||Boolean(comparisonVersionId&&confirmed&&!comparison);
 const error=versions.error?.message;
 const errorLabel=error==='unauthorized'||error==='forbidden'||error==='incomplete'?copy[error]:copy.unavailable;
 const clearSelection=onClearVersion?<P6Button onClick={onClearVersion}>{copy.back}</P6Button>:undefined;
 const clearFailedAddress=onClearVersion&&(selectedVersionId||comparisonVersionId||invalidComparison)
  ?<P6Button onClick={onClearVersion}>{copy.returnToRecord}</P6Button>:undefined;
 const listed=exactOnly?(selectedVersion?[selectedVersion]:[]):confirmed?versions.data:[];
 return <section className="space-y-2" aria-label={copy.label}>
  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{copy.title}</h3>
  {versions.isPending||versions.isFetching||versions.isPlaceholderData?<p role="status" className="text-sm">{copy.loading}</p>:
   versions.isError?<div className="space-y-2">
    <p role="alert" className="text-sm">{errorLabel}</p>
    <P6Button onClick={()=>void versions.refetch()}>{copy.retry}</P6Button>
    {clearFailedAddress}
   </div>:!listed.length?(selectedUnavailable?null:<p role="status" className="text-sm">{copy.empty}</p>):
   <ol className="space-y-2">{listed.map(version=>{const active=version.id===selectedVersion?.id;const content=<><span className="font-medium">{copy.version} {version.number}</span><span>{documentStatusLabel(version.status,locale)}</span><time dateTime={version.createdAt} className="text-xs text-slate-600 dark:text-slate-300">{formatP6DateTime(version.createdAt,{locale})}</time>{active&&<span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">{copy.selected}</span>}</>;return <li key={version.id} className={`rounded-lg border px-3 py-2 text-sm ${active?'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/30':'border-slate-200 dark:border-slate-700'}`}>{onSelectVersion?<button type="button" className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 text-left" aria-label={`${copy.open} ${version.number}`} aria-pressed={active} onClick={()=>onSelectVersion(version.id)}>{content}</button>:<div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">{content}</div>}</li>;})}</ol>}
  {selectedUnavailable&&<P6CoverageNotice title={copy.title} tone="warning" action={clearSelection}>{copy.selectedUnavailable}</P6CoverageNotice>}
  {selectedVersion&&verifiedSelectionNotice}
  {selectedVersion&&renderVerifiedSelection?.(selectedVersion)}
  {comparisonUnavailable&&onSelectComparison&&<P6CoverageNotice title={copy.comparison} tone="warning" action={<P6Button onClick={()=>onSelectComparison('')}>{copy.clearComparison}</P6Button>}>{copy.comparisonUnavailable}</P6CoverageNotice>}
  {selectedVersion&&onSelectComparison&&versions.data&&versions.data.length>1&&<label className="block space-y-1 text-sm">
   <span>{copy.compare}</span>
   <select className={goldenInputClassName} value={comparison?.comparison.id??''} onChange={event=>onSelectComparison(event.target.value)}>
    <option value="">{copy.choose}</option>
    {versions.data.filter(version=>version.id!==selectedVersion.id).map(version=><option key={version.id} value={version.id}>{copy.version} {version.number}</option>)}
   </select>
  </label>}
  {comparison&&<section aria-label={copy.comparison} className="space-y-2">
   <p className="text-sm">{copy.metadata}</p>
   <div className="grid gap-2 sm:grid-cols-2">
    {[comparison.selected,comparison.comparison].map(version=><div key={version.id} className="space-y-1 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
     <h4 className="font-medium">{copy.version} {version.number}</h4>
     <dl><dt>{copy.status}</dt><dd>{documentStatusLabel(version.status,locale)}</dd><dt>{copy.date}</dt><dd>{formatP6DateTime(version.createdAt,{locale})}</dd></dl>
     {version.id===comparison.comparison.id&&onSwapComparison&&<P6Button variant="secondary" onClick={()=>{const swap=documentVersionComparisonSwap(versions.data??[],comparison.selected.id,comparison.comparison.id);if(swap)onSwapComparison(swap.selectedVersionId,swap.comparisonVersionId);}}>{copy.openComparison}</P6Button>}
    </div>)}
   </div>
  </section>}
 </section>;
}
