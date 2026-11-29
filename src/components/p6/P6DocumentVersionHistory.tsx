'use client';

import {useQuery} from '@tanstack/react-query';
import type {ReactNode} from 'react';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6CoverageNotice} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {documentDeclaredVersionSelection,documentStatusLabel,documentVersionReadPayload,documentVersionRequestPath,type DocumentVersionRead} from '@/lib/business/documentReferences';
import {documentVersionComparison,documentVersionComparisonSwap} from '@/lib/business/documentContextLinks';
import {formatP6DateTime} from '@/lib/p6-ui/formatters';

export function P6DocumentVersionHistory({orgId,documentId,view='catalogue',declaredVersion=null,selectedVersionId=null,onSelectVersion,onClearVersion,verifiedSelectionNotice,renderVerifiedSelection,exactOnly=false,comparisonVersionId=null,invalidComparison=false,onSelectComparison,onSwapComparison}:{
 orgId:string;documentId:string;view?:'catalogue'|'quality';selectedVersionId?:string|null;onSelectVersion?:(versionId:string)=>void;
 declaredVersion?:string|null;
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
  back:'Back to version history',returnToRecord:'Return to current record',compare:'Compare with another version',choose:'Choose a version',comparison:'Version comparison',comparisonUnavailable:'The requested comparison cannot be confirmed in this document history.',clearComparison:'Clear comparison',openComparison:'Open this version and keep the comparison',status:'Status',date:'Recorded on',metadata:'The comparison covers version metadata. The current master file is managed separately.',declaredTitle:'Catalogue publication',declaredConfirmed:'The version declared in the catalogue is present in the accessible version register. Open its exact record before using it.',declaredOpen:'Open declared version',declaredMissing:(number:number)=>`The catalogue declares version ${number}, but it is not present in the accessible version register.`,declaredInvalid:'The catalogue version cannot be reconciled with the accessible version register.',
 }:{
  label:'Versions documentaires',title:'Versions documentaires',loading:'Lecture des versions…',empty:'Aucune version accessible dans le registre.',
  retry:'Réessayer',version:'Version',unauthorized:'Reconnectez-vous pour consulter les versions.',
  forbidden:'Vous n’avez pas accès à l’historique des versions de ce document.',unavailable:'Le registre des versions est indisponible.',
  incomplete:'La réponse du registre des versions est incomplète.',open:'Ouvrir la version exacte',selected:'Version sélectionnée',selectedUnavailable:'La version demandée n’est pas accessible dans cet historique documentaire.',
  back:'Retour à l’historique des versions',returnToRecord:'Revenir à la fiche courante',compare:'Comparer avec une autre version',choose:'Choisir une version',comparison:'Comparaison des versions',comparisonUnavailable:'La comparaison demandée ne peut pas être confirmée dans cet historique.',clearComparison:'Effacer la comparaison',openComparison:'Ouvrir cette version et conserver la comparaison',status:'Statut',date:'Date d’enregistrement',metadata:'La comparaison porte sur les métadonnées des versions. Le fichier maître courant est géré séparément.',declaredTitle:'Publication du catalogue',declaredConfirmed:'La version déclarée dans le catalogue est présente dans le registre des versions accessible. Ouvrez sa fiche exacte avant de l’utiliser.',declaredOpen:'Ouvrir la version déclarée',declaredMissing:(number:number)=>`Le catalogue déclare la version ${number}, mais elle n’est pas présente dans le registre des versions accessible.`,declaredInvalid:'La version du catalogue ne peut pas être rapprochée du registre des versions accessible.',
 };
 const versions=useQuery<DocumentVersionRead[]>({
  queryKey:['document-versions',orgId,view,documentId],
  staleTime:0,gcTime:0,retry:false,
  queryFn:async({signal})=>{
   const response=await fetch(documentVersionRequestPath(orgId,documentId,view),{cache:'no-store',credentials:'same-origin',signal});
   if(!response.ok)throw Error(response.status===401?'unauthorized':response.status===403?'forbidden':'unavailable');
   const result=await response.json();
   const payload=documentVersionReadPayload(result?.versions);
   if(!payload)throw Error('incomplete');
   return payload;
  },
 });
 // A paused request can retain a successful result from an earlier observer.
 const confirmed=versions.isSuccess&&!versions.isFetching&&!versions.isPlaceholderData&&versions.isFetchedAfterMount&&!versions.isPaused;
 const waiting=versions.isPending||versions.isFetching||versions.isPaused||versions.isPlaceholderData||(versions.isSuccess&&!versions.isFetchedAfterMount);
 const safeVersions=confirmed?documentVersionReadPayload(versions.data):null;
 const readable=confirmed&&safeVersions!==null;
 const sourceIncomplete=confirmed&&!safeVersions;
 const matches=readable?safeVersions.filter(version=>version.id===selectedVersionId):undefined;
 const selectedVersion=matches?.length===1?matches[0]:null;
 const selectedUnavailable=Boolean(selectedVersionId&&readable&&!selectedVersion);
 const comparison=readable?documentVersionComparison(safeVersions,selectedVersionId,comparisonVersionId):null;
 const comparisonUnavailable=invalidComparison||Boolean(comparisonVersionId&&readable&&!comparison);
 const declaredSelection=readable?documentDeclaredVersionSelection(declaredVersion,safeVersions):null;
 const error=versions.error?.message;
 const errorLabel=error==='unauthorized'||error==='forbidden'||error==='incomplete'?copy[error]:copy.unavailable;
 const clearSelection=onClearVersion?<P6Button onClick={onClearVersion}>{copy.back}</P6Button>:undefined;
 const clearFailedAddress=onClearVersion&&(selectedVersionId||comparisonVersionId||invalidComparison)
  ?<P6Button onClick={onClearVersion}>{copy.returnToRecord}</P6Button>:undefined;
 const listed=exactOnly?(selectedVersion?[selectedVersion]:[]):safeVersions??[];
 return <section className="space-y-2" aria-label={copy.label}>
  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{copy.title}</h3>
  {waiting?<p role="status" className="text-sm">{copy.loading}</p>:
   versions.isError?<div className="space-y-2">
    <p role="alert" className="text-sm">{errorLabel}</p>
    <P6Button onClick={()=>void versions.refetch()}>{copy.retry}</P6Button>
    {clearFailedAddress}
   </div>:sourceIncomplete?<div className="space-y-2">
    <p role="alert" className="text-sm">{copy.incomplete}</p>
    <P6Button onClick={()=>void versions.refetch()}>{copy.retry}</P6Button>
    {clearFailedAddress}
   </div>:!listed.length?(selectedUnavailable?null:<p role="status" className="text-sm">{copy.empty}</p>):
   <ol className="space-y-2">{listed.map(version=>{const active=version.id===selectedVersion?.id;const content=<><span className="font-medium">{copy.version} {version.number}</span><span>{documentStatusLabel(version.status,locale)}</span><time dateTime={version.createdAt} className="text-xs text-slate-600 dark:text-slate-300">{formatP6DateTime(version.createdAt,{locale})}</time>{active&&<span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">{copy.selected}</span>}</>;return <li key={version.id} className={`rounded-lg border px-3 py-2 text-sm ${active?'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/30':'border-slate-200 dark:border-slate-700'}`}>{onSelectVersion?<button type="button" className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 text-left" aria-label={`${copy.open} ${version.number}`} aria-pressed={active} onClick={()=>onSelectVersion(version.id)}>{content}</button>:<div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">{content}</div>}</li>;})}</ol>}
  {selectedUnavailable&&<P6CoverageNotice title={copy.title} tone="warning" action={clearSelection}>{copy.selectedUnavailable}</P6CoverageNotice>}
  {!selectedVersionId&&declaredSelection?.state==='confirmed'&&onSelectVersion&&<P6CoverageNotice title={copy.declaredTitle} action={<P6Button onClick={()=>onSelectVersion(declaredSelection.version.id)}>{copy.declaredOpen}</P6Button>}>{copy.declaredConfirmed}</P6CoverageNotice>}
  {!selectedVersionId&&declaredSelection?.state==='missing'&&<P6CoverageNotice title={copy.declaredTitle} tone="warning">{copy.declaredMissing(declaredSelection.number)}</P6CoverageNotice>}
  {!selectedVersionId&&declaredSelection?.state==='invalid'&&<P6CoverageNotice title={copy.declaredTitle} tone="warning">{copy.declaredInvalid}</P6CoverageNotice>}
  {selectedVersion&&verifiedSelectionNotice}
  {selectedVersion&&renderVerifiedSelection?.(selectedVersion)}
  {comparisonUnavailable&&onSelectComparison&&<P6CoverageNotice title={copy.comparison} tone="warning" action={<P6Button onClick={()=>onSelectComparison('')}>{copy.clearComparison}</P6Button>}>{copy.comparisonUnavailable}</P6CoverageNotice>}
  {selectedVersion&&onSelectComparison&&safeVersions&&safeVersions.length>1&&<label className="block space-y-1 text-sm">
   <span>{copy.compare}</span>
   <select className={goldenInputClassName} value={comparison?.comparison.id??''} onChange={event=>onSelectComparison(event.target.value)}>
    <option value="">{copy.choose}</option>
    {safeVersions.filter(version=>version.id!==selectedVersion.id).map(version=><option key={version.id} value={version.id}>{copy.version} {version.number}</option>)}
   </select>
  </label>}
  {comparison&&<section aria-label={copy.comparison} className="space-y-2">
   <p className="text-sm">{copy.metadata}</p>
   <div className="grid gap-2 sm:grid-cols-2">
    {[comparison.selected,comparison.comparison].map(version=><div key={version.id} className="space-y-1 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
     <h4 className="font-medium">{copy.version} {version.number}</h4>
     <dl><dt>{copy.status}</dt><dd>{documentStatusLabel(version.status,locale)}</dd><dt>{copy.date}</dt><dd>{formatP6DateTime(version.createdAt,{locale})}</dd></dl>
     {version.id===comparison.comparison.id&&onSwapComparison&&<P6Button variant="secondary" onClick={()=>{const swap=documentVersionComparisonSwap(safeVersions??[],comparison.selected.id,comparison.comparison.id);if(swap)onSwapComparison(swap.selectedVersionId,swap.comparisonVersionId);}}>{copy.openComparison}</P6Button>}
    </div>)}
   </div>
  </section>}
 </section>;
}
