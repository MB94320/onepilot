'use client';
import { useState } from 'react';
import { KpiRegistry } from '@/lib/v18-core';
import { GlossaryRegistry } from '@/lib/business/kpis';
import { GoldenBusinessRegistry,BusinessObjectRegistry } from '@/lib/business/architecture';
import { pareto } from '@/lib/business/metrics';
import { P6DataTable } from './P6DataTable';
import { P6BusinessIcon } from './P6BusinessIcon';
import { P6BusinessBadge,P6SemanticBadge } from './P6BusinessBadge';
import { P6WorkflowSelector } from './P6LocalSectionSelect';
import { useP6SelectorLanguage } from './p6SelectorLanguage';
import { P6OverflowList } from './P6OverflowList';
import { domainLabel } from '@/lib/p6-ui/domainLabels';
import { FormulaRegistry,glossaryMeaning } from '@/lib/business/formula';
import { P6Formula } from './P6Formula';

const examples=pareto([{id:'a',label:'Cause A',value:48},{id:'b',label:'Cause B',value:27},{id:'c',label:'Cause C',value:15},{id:'d',label:'Cause D',value:10}]);
const kpiRows=Array.from(KpiRegistry.values()).map(d=>({...d,id:d.id})).sort((a,b)=>a.id.localeCompare(b.id,'fr'));
const glossaryRows=GlossaryRegistry.map(g=>({...g,id:g.key,meaning:glossaryMeaning(g.key,g.en),formula:kpiRows.find(k=>k.id===g.key)?.formula??'—'})).sort((a,b)=>a.key.localeCompare(b.key,'fr'));
export function P6BusinessCatalogue(){
 const [view,setView]=useState<'business'|'glossary'>('business');
 const english=useP6SelectorLanguage()==='EN';
 return <section aria-label="Fondations métier Golden" className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-700">
  <h2 className="text-xl font-bold">Golden métier & glossaire</h2>
  <p className="text-sm text-slate-600 dark:text-slate-300">Contrats LOT6A : même objet, même KPI, même sémantique. Les données d’illustration sont locales, pas les résultats d’une organisation. Les widgets marqués « Contrat » ne sont pas encore livrés.</p>
  <div aria-label="Badges métier" className="flex flex-wrap gap-2"><P6BusinessBadge concept="purchased" value={null}/><P6BusinessBadge concept="used" value={5}/><P6BusinessBadge concept="reserved" value={1}/><P6BusinessBadge concept="available" value={4}/><P6BusinessBadge concept="launch"/><P6BusinessBadge concept="guarantee"/><P6BusinessBadge concept="plannedAI"/><P6BusinessBadge concept="resourceOnly"/><P6BusinessBadge concept="accountLinked"/></div>
  <P6WorkflowSelector label={english?'Business catalogue':'Catalogue métier'} value={view} onChange={setView}
   items={[{key:'business',label:english?'Contracts & KPIs':'Contrats & KPI'},{key:'glossary',label:english?'Glossary':'Glossaire'}]}/>
  {view==='glossary'?<P6DataTable label="Glossaire métier" exportConfig={{fileName:'p6one-glossaire'}} rows={glossaryRows} columns={[{key:'key',label:'Terme',value:r=>r.key,render:r=><strong>{r.key}</strong>,filter:{kind:'text'}},{key:'meaning',label:'Signification',value:r=>r.meaning,filter:{kind:'text'}},{key:'formula',label:'Formule',value:r=>r.formula,render:r=>r.formula==='—'?'—':<P6Formula formula={FormulaRegistry[r.key]??{expression:r.formula,explanation:r.definition}}/>,cellClassName:'min-w-[290px] whitespace-normal'},{key:'definition',label:'Définition',value:r=>r.definition,filter:{kind:'text'},cellClassName:'min-w-[340px] whitespace-normal'}]}/>:<>
   <P6DataTable label="Registre KPI canonique" rows={kpiRows} exportConfig={{fileName:'p6one-kpi-registry'}} columns={[{key:'id',label:'Terme',value:r=>r.id,filter:{kind:'text'},render:r=><strong className="flex items-center gap-2"><P6BusinessIcon concept={r.icon}/>{r.id}</strong>},{key:'enLabel',label:'Signification',value:r=>glossaryMeaning(r.id,r.enLabel),filter:{kind:'text'}},{key:'formula',label:'Formule',value:r=>r.formula,render:r=><P6Formula formula={FormulaRegistry[r.id]??{expression:r.formula,explanation:r.definition}}/>,cellClassName:'min-w-[340px] whitespace-normal',filter:{kind:'text'}},{key:'definition',label:'Définition',value:r=>r.definition,filter:{kind:'text'},cellClassName:'min-w-[340px] whitespace-normal'},{key:'unit',label:'Unité',value:r=>r.unit,filter:{kind:'text'}},{key:'source',label:'Source requise',value:r=>r.source,filter:{kind:'text'}},{key:'version',label:'Version',value:r=>r.version}]}/>
   <P6DataTable label="Primitives métier — contrats et réutilisation" rows={GoldenBusinessRegistry.map(c=>({...c,id:c.key}))} exportConfig={{fileName:'p6one-golden-business'}} columns={[{key:'key',label:'Primitive',value:r=>r.key,filter:{kind:'text'}},{key:'implementation',label:'Livraison',value:r=>r.implementation==='REUSE'?'Existant à consolider':'Contrat LOT6A',filter:{kind:'text'},render:r=><P6SemanticBadge label={r.implementation==='REUSE'?'Existant à consolider':'Contrat LOT6A'} tone={r.implementation==='REUSE'?'info':'neutral'}/>},{key:'shape',label:'Données attendues',value:r=>r.shape,filter:{kind:'text'},cellClassName:'min-w-[310px] whitespace-normal'},{key:'existing',label:'Moteur existant',value:r=>r.existing||'À construire en LOT6B–D'}]}/>
   <P6DataTable label="Objets canoniques — architecture" rows={BusinessObjectRegistry.map(o=>({...o,id:o.key}))} exportConfig={{fileName:'p6one-business-object-map'}} columns={[{key:'key',label:'Objet',value:r=>r.key,filter:{kind:'text'}},{key:'source',label:'Source / contrat',value:r=>r.source||'Source manquante',filter:{kind:'text'}},{key:'consumers',label:'Modules consommateurs',value:r=>r.consumers.map(key=>key==='all'?'Transverse':domainLabel(key)).join(', '),render:r=><P6OverflowList title={`Modules — ${r.key}`} items={r.consumers.map(key=>({id:key,label:key==='all'?'Transverse':domainLabel(key)}))}/>},{key:'note',label:'Règle de réutilisation',value:r=>r.note,filter:{kind:'text'},cellClassName:'min-w-[330px] whitespace-normal'}]}/>
   <section aria-label="Pareto — illustration locale" className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"><h3 className="font-bold">Pareto — démonstration algorithmique locale</h3><p className="text-xs">Causes triées décroissantes, cumul et seuil 80 %. Ne représente aucune non-conformité réelle.</p><div className="overflow-x-auto"><svg role="img" aria-label="Pareto : 48, 27, 15, 10 ; cumul 48, 75, 90, 100 pour cent" viewBox="0 0 500 230" className="mx-auto w-full min-w-[300px] max-w-[700px]"><line x1="30" y1="60" x2="475" y2="60" stroke="currentColor" strokeDasharray="4 4" opacity="0.5"/><text x="430" y="52" fill="currentColor" fontSize="12">80 %</text>{examples.map((r,i)=><g key={r.id}><rect x={40+i*110} y={200-r.value*2.6} width="58" height={r.value*2.6} fill="var(--p6-business-info)"/><text x={40+i*110} y="219" fill="currentColor" fontSize="12">{r.label}</text><text x={40+i*110} y={195-r.value*2.6} fill="currentColor" fontSize="12">{r.value}</text></g>)}<polyline points={examples.map((r,i)=>`${69+i*110},${200-(r.cumulativePercent||0)*1.75}`).join(' ')} fill="none" stroke="var(--p6-business-warning)" strokeWidth="3"/></svg></div></section>
  </>}
 </section>;
}
