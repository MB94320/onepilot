"use client";

import {useMemo,useRef,useState} from 'react';
import {CheckCircle2} from 'lucide-react';
import {GoldenTable,type GoldenColumn} from '@/components/golden/GoldenTable';
import {GoldenFilterBlock,goldenInputClassName} from '@/components/golden/GoldenPage';
import ProjectVisualActions from '@/components/projects/ProjectVisualActions';
import DataExportMenu from '@/components/ui/DataExportMenu';
import {comparePublicCapabilities,type CapabilityOffer,type CapabilityRow} from '@/lib/subscription/capabilityComparison';

export default function SubscriptionCapabilityComparison({offers}:{offers:readonly CapabilityOffer[]}) {
  const tableRef=useRef<HTMLElement|null>(null);
  const [search,setSearch]=useState('');
  const [category,setCategory]=useState('');
  const comparison=useMemo(()=>comparePublicCapabilities(offers),[offers]);
  const rows=comparison.rows.filter(row=>(!category||row.category===category)&&(!search||`${row.label} ${row.category} ${row.description}`.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))));
  const columns:GoldenColumn<CapabilityRow>[]=[
    {key:'label',label:'Fonctionnalité',value:row=>row.label,sortable:false,render:row=><div className="min-w-48 max-w-72 whitespace-normal"><span className="font-semibold">{row.label}</span><span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{row.category}</span></div>},
    ...offers.map(offer=>({key:offer.plan_id,label:offer.name,value:(row:CapabilityRow)=>row.cells[offer.plan_id].label,sortable:false,render:(row:CapabilityRow)=>{
      const cell=row.cells[offer.plan_id];
      return cell.state==='included'?<span className="inline-flex items-center gap-1.5 font-normal"><CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"/>Inclus</span>:cell.state==='excluded'?<span aria-label="Non inclus" className="text-slate-400">—</span>:<span className={`whitespace-normal text-xs ${cell.state==='planned'?'text-violet-700 dark:text-violet-300':cell.state==='contract'?'text-indigo-700 dark:text-indigo-300':'text-amber-800 dark:text-amber-300'}`}>{cell.label}</span>;
    }})),
  ];
  return <section ref={tableRef} aria-label="Comparatif des fonctionnalités" className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-semibold text-slate-950 dark:text-white">Comparer les fonctionnalités</h3>{comparison.rows.length>0&&<ProjectVisualActions targetRef={tableRef} fileName="p6one_comparatif_offres" label="le comparatif des offres" betweenActions={<DataExportMenu data={rows} columns={[{key:'label',label:'Fonctionnalité',value:row=>row.label},{key:'category',label:'Catégorie',value:row=>row.category},...offers.map(offer=>({key:offer.plan_id,label:offer.name,value:(row:CapabilityRow)=>row.cells[offer.plan_id].label}))]} fileName="p6one_comparatif_offres" sheetName="Fonctionnalités" disabled={!rows.length}/>}/>}</div>
    {comparison.issues.length>0&&<p role="status" className="text-sm text-amber-800 dark:text-amber-300">{comparison.rows.length?'Certaines attributions doivent être confirmées avec votre administrateur.':'Le détail des fonctionnalités ne peut pas être confirmé. Les prix et les conditions de votre contrat restent consultables.'}</p>}
    {comparison.rows.length>0&&<><GoldenFilterBlock resultCount={rows.length} totalCount={comparison.rows.length} active={Boolean(search||category)} onReset={()=>{setSearch('');setCategory('');}}><input aria-label="Rechercher une fonctionnalité" placeholder="Rechercher une fonctionnalité…" className={goldenInputClassName} value={search} onChange={event=>setSearch(event.target.value)}/><label className="text-xs text-slate-600 dark:text-slate-300">Catégorie<select className={goldenInputClassName} value={category} onChange={event=>setCategory(event.target.value)}><option value="">Toutes les catégories</option>{[...new Set(comparison.rows.map(row=>row.category))].map(value=><option key={value}>{value}</option>)}</select></label></GoldenFilterBlock><div><GoldenTable rows={rows} columns={columns} label="Fonctionnalités par offre" minWidthClassName="min-w-[820px]" emptyMessage="Aucune fonctionnalité ne correspond à votre recherche."/></div><p className="text-xs text-slate-500 dark:text-slate-400">Une fonctionnalité comprise dans une offre reste soumise à vos droits et à son état de disponibilité. Les services spécifiques nécessitent un contrat.</p></>}
  </section>;
}
