'use client';
import Link from 'next/link';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {documentInternalShareHref} from '@/lib/business/documentSharing';
import {documentVersionPulseHref} from '@/lib/business/documentVersionPulseNavigation';
import {formatP6Month} from '@/lib/p6-ui/formatters';
import type {ClosureArchiveLink,ClosureArchiveScope} from '@/lib/finance/closureArchive';

const copy={
 FR:{title:'Revues Finance archivées',view:'Ouvrir la version GED',pulse:'Voir dans P6ONE Pulse',revision:'Révision'},
 EN:{title:'Archived Finance reviews',view:'Open the document version',pulse:'View in P6ONE Pulse',revision:'Revision'},
};

export function PilotageFinanceClosureArchiveList({reference,rows,canViewPulse}:{reference:string;
 rows:readonly {scope:ClosureArchiveScope;archive:ClosureArchiveLink}[];canViewPulse:boolean}){
 const language=useP6SelectorLanguage()==='EN'?'EN':'FR';
 const labels=copy[language];
 return <section className="mx-3 my-4 rounded-lg border border-slate-200 p-3 dark:border-slate-700" aria-label={labels.title}>
  <h2 className="text-sm font-semibold">{labels.title}</h2>
  <ul className="mt-2 space-y-2 text-sm">{rows.map(({scope,archive})=>{
   const period=scope.kind==='year'?scope.period.slice(0,4):formatP6Month(scope.period.slice(0,7),{locale:language==='EN'?'en':'fr'});
   const pulse=canViewPulse?documentVersionPulseHref(reference,'Finance',archive.documentId,archive.versionId):null;
   return <li key={archive.versionId} className="flex flex-wrap gap-x-3 gap-y-1">
    <span>{period} · {labels.revision} {archive.revision} · {scope.language}</span>
    <Link className="underline" href={documentInternalShareHref(reference,archive.documentId,archive.versionId)} prefetch={false}>{labels.view}</Link>
    {pulse&&<Link className="underline" href={pulse} prefetch={false}>{labels.pulse}</Link>}
   </li>;
  })}</ul>
 </section>;
}
