'use client';
import {useId,useRef,useState} from 'react';
import Link from 'next/link';
import {p6Typography} from '@/lib/p6-ui/typography';
import type {BusinessProcess,ProcessNode} from '@/lib/business/processes';
import {processDocuments,processStageLinks,processRaci,ProcessShapeRegistry,ProcessBusinessDestinations} from '@/lib/business/processes';
import {P6Drawer,P6Button} from './P6Primitives';
import {P6OverflowList} from './P6OverflowList';
import {P6FullscreenSurface} from './P6FullscreenSurface';
import {P6TableToolbar} from './P6TableToolbar';
import {BusinessKpiDefinitions} from '@/lib/business/kpis';
import ProjectVisualActions from '@/components/projects/ProjectVisualActions';
import {layoutProcess,wrapProcessText as wrap} from '@/lib/business/processLayout';
import DataExportMenu from '@/components/ui/DataExportMenu';
import {p6CopyDataText} from '@/lib/p6-ui/copyData';

/** Connected process definition, never an execution status or an authorization. */
export function P6ProcessFlow({process,orgId,allowedModules=[],actionPolicy}:{process:BusinessProcess;orgId?:string;allowedModules?:readonly string[];actionPolicy?:{canCopy:boolean;canExport:boolean}}){
 const surface=useRef<HTMLElement>(null),svg=useRef<SVGSVGElement>(null);
 const marker=useId().replaceAll(':','');const [selected,setSelected]=useState<ProcessNode|null>(null),[zoom,setZoom]=useState(1);
 const layout=layoutProcess(process);
 const processRows=layout.nodes.map(node=>({id:node.id,stage:node.label,kind:ProcessShapeRegistry[node.shape].label,actor:node.stage.roles.join(' · '),objective:node.stage.objective??'',criteria:node.stage.criteria??'',refusal:node.stage.onRefusal??''}));
 const processColumns=[{key:'stage',label:'Étape',value:(row:typeof processRows[number])=>row.stage},{key:'kind',label:'Type',value:(row:typeof processRows[number])=>row.kind},{key:'actor',label:'Responsabilité documentée',value:(row:typeof processRows[number])=>row.actor},{key:'objective',label:'Objectif',value:(row:typeof processRows[number])=>row.objective},{key:'criteria',label:'Critères',value:(row:typeof processRows[number])=>row.criteria},{key:'refusal',label:'En cas de refus',value:(row:typeof processRows[number])=>row.refusal}];
 const businessLinks=selected&&orgId?processStageLinks(process,selected.stage,orgId,allowedModules):[];
 const customDestination=ProcessBusinessDestinations.find(d=>d.path===selected?.stage.businessLink&&allowedModules.includes(d.module));
 if(customDestination&&orgId){const href=`/${encodeURIComponent(orgId)}${customDestination.path}`;if(!businessLinks.some(l=>l.href===href))businessLinks.push({href,label:customDestination.label,module:customDestination.module});}
 function exportSvg(){if(!svg.current)return;const original=svg.current;const copy=original.cloneNode(true) as SVGSVGElement;const originals=[original,...original.querySelectorAll('*')],copies=[copy,...copy.querySelectorAll('*')];originals.forEach((node,i)=>{const computed=getComputedStyle(node);for(const key of ['fill','stroke','stroke-width','font-family','font-size','font-weight'])(copies[i] as Element).setAttribute(key,computed.getPropertyValue(key));});copy.setAttribute('xmlns','http://www.w3.org/2000/svg');const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml'}));const link=document.createElement('a');link.href=url;link.download=`p6one-process-${process.processId.toLowerCase()}-v${process.version}.svg`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <>
 <P6FullscreenSurface surfaceRef={surface} data-p6-process-flow className="p6-process-surface rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
  <P6TableToolbar title={process.name} summary={`Référence V${process.version} · ${process.status==='DRAFT'?'Brouillon, non publié':process.status==='ACTIVE'?'Actif':'Retiré'}`} actions={actionPolicy?<ProjectVisualActions canCopy={actionPolicy.canCopy} copyData={actionPolicy.canCopy?p6CopyDataText(processRows,processColumns):undefined} targetRef={surface} label={`Processus ${process.name}`} fileName={`p6one-process-${process.processId.toLowerCase()}`} betweenActions={actionPolicy.canExport&&<DataExportMenu data={processRows} columns={processColumns} fileName={`p6one-process-${process.processId.toLowerCase()}`} extraFormats={[{label:"Schéma SVG",onSelect:exportSvg}]}/>}/>:<><P6Button onClick={exportSvg}>Exporter SVG</P6Button><ProjectVisualActions targetRef={surface} label={`Processus ${process.name}`} fileName={`p6one-process-${process.processId.toLowerCase()}`}/></>}/>
  <p className="mb-2 text-xs text-slate-600 dark:text-slate-300">{process.objective} Synoptique de référence — pas l’état d’exécution d’un dossier.</p>
  <div className="flex flex-wrap gap-3 text-xs" aria-label="Légende du synoptique">{Object.entries(ProcessShapeRegistry).filter(([key])=>key!=="document"||layout.nodes.some(node=>node.shape===key)).map(([key,s])=><span key={key}>{s.shape==='diamond'?'◇':s.shape==='circle'?'○':'▭'} {s.label}</span>)}</div>
  <div className="my-2 flex flex-wrap items-center gap-2" aria-label="Contrôles du synoptique"><P6Button aria-label="Zoom arrière du processus" disabled={zoom<=0.25} onClick={()=>setZoom(z=>Math.max(0.25,z-0.25))}>−</P6Button><span className="text-xs" role="status">{Math.round(zoom*100)} %</span><P6Button aria-label="Zoom avant du processus" disabled={zoom>=3} onClick={()=>setZoom(z=>Math.min(3,z+0.25))}>+</P6Button><P6Button onClick={()=>setZoom(1)}>Réinitialiser</P6Button><P6Button onClick={()=>{setZoom(Math.max(0.25,Math.min(3,(svg.current?.parentElement?.clientWidth??layout.width)/layout.width)));svg.current?.parentElement?.scrollTo({top:0,left:0});}}>Ajuster à la largeur</P6Button><span className="text-xs">Défilement horizontal/vertical · Tab pour parcourir les étapes.</span></div>
  <div tabIndex={0} aria-label="Surface du synoptique, défilement clavier" className="p6-process-body mt-2 overflow-auto rounded-xl bg-slate-50 focus-visible:outline-2 focus-visible:outline-sky-500 dark:bg-slate-900" onPointerDown={e=>{if((e.target as Element).closest('.p6-process-node'))return;const el=e.currentTarget,x=e.clientX,y=e.clientY,left=el.scrollLeft,top=el.scrollTop;el.setPointerCapture(e.pointerId);const move=(event:PointerEvent)=>{el.scrollLeft=left-(event.clientX-x);el.scrollTop=top-(event.clientY-y);};const end=()=>{el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',end);el.removeEventListener('pointercancel',end);};el.addEventListener('pointermove',move);el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);}}>
  <svg ref={svg} role="group" aria-label={`Synoptique interactif — ${process.name}`} viewBox={`0 0 ${layout.width} ${layout.height}`} style={{width:layout.width*zoom,minWidth:layout.width*zoom}} className="p6-process-svg mx-auto block text-slate-700 dark:text-slate-200">
   <title>{process.name} — définition V{process.version}</title>
   <defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor"/></marker></defs>
   {layout.phases.map((phase,i)=><g key={`${phase.name}-${i}`}><rect x={phase.x} y={phase.y} width={phase.width} height={phase.height} rx="15" className="fill-white stroke-slate-200 dark:fill-slate-900 dark:stroke-slate-700"/><text x={phase.x+12} y={phase.y+18} fontSize="12" className="fill-slate-500 dark:fill-slate-400">{phase.name}</text></g>)}
   {layout.edges.map((edge,i)=><g key={`${edge.from}-${edge.to}-${i}`}><path d={edge.path} fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray={edge.kind==='loop'?'5 3':undefined} markerEnd={`url(#${marker})`}/>{edge.label&&<text x={edge.labelX} y={edge.labelY} fontSize="11" className="fill-amber-700 dark:fill-amber-300">{wrap(edge.label,19).map((part,j)=><tspan key={j} x={edge.labelX} dy={j?14:0}>{part}</tspan>)}</text>}</g>)}
   {layout.nodes.map(node=>{const lines=node.lines;const isEvent=node.shape==='event',isGate=node.shape==='gate'||node.shape==='decision';return <g key={node.id} role="button" tabIndex={0} aria-label={`Voir l’étape : ${node.label}`} onClick={()=>setSelected(node)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(node);}}} className="p6-process-node cursor-pointer outline-none" transform={`translate(${node.x},${node.y})`}>
    {node.shape==='document'?<path d={`M ${-node.width/2} ${-node.height/2} H ${node.width/2-20} L ${node.width/2} ${-node.height/2+20} V ${node.height/2} H ${-node.width/2} Z M ${node.width/2-20} ${-node.height/2} V ${-node.height/2+20} H ${node.width/2}`} className="fill-slate-50 stroke-slate-500 dark:fill-slate-800 dark:stroke-slate-400"/>:isEvent?<circle r={node.height/2} className="fill-slate-100 stroke-slate-500 dark:fill-slate-800 dark:stroke-slate-400"/>:isGate?<polygon points={`0,${-node.height/2} ${node.width/2},0 0,${node.height/2} ${-node.width/2},0`} className="fill-amber-50 stroke-amber-600 dark:fill-amber-950 dark:stroke-amber-400"/>:<rect x={-node.width/2} y={-node.height/2} width={node.width} height={node.height} rx={node.shape==='handover'?3:10} className={node.shape==='handover'?'fill-emerald-50 stroke-emerald-600 dark:fill-emerald-950 dark:stroke-emerald-400':'fill-slate-50 stroke-slate-500 dark:fill-slate-800 dark:stroke-slate-400'}/>}
    <text textAnchor="middle" className={`pointer-events-none fill-slate-800 dark:fill-slate-100 ${p6Typography.diagramLabel}`}>{lines.map((line,i)=><tspan x="0" y={(i-(lines.length-1)/2)*18+4} key={i}>{line}</tspan>)}</text>
   </g>;})}
  </svg>
  </div>
 </P6FullscreenSurface>
 {selected&&<P6Drawer title={selected.label} onClose={()=>setSelected(null)}>
  <dl className="space-y-4 text-sm">
   <div><dt className="font-semibold">Objectif</dt><dd>{selected.stage.objective||process.objective}</dd><dt className="mt-2 font-semibold">Responsabilité métier documentée</dt><dd>{selected.stage.roles.join(" · ")||"Selon le contexte autorisé"}</dd></div>
   <div><dt className="font-semibold">Activité & décision</dt><dd>{selected.label}{selected.stage.gate?' · Validation humaine selon droits et checklist versionnée.':''}</dd>{selected.stage.onRefusal&&<dd className="mt-1 text-amber-700 dark:text-amber-300">{selected.stage.onRefusal}</dd>}</div>
   <div><dt className="font-semibold">Entrées / livrables</dt><dd><P6OverflowList title="Documents attendus" items={processDocuments(process).filter(d=>[...selected.stage.inputs,...selected.stage.outputs].includes(d.key)).map(d=>({id:d.key,label:d.label}))}/>{!selected.stage.outputs.length&&!selected.stage.inputs.length&&<span>Contexte du dossier et décision de l’étape précédente.</span>}</dd></div>
   <div><dt className="font-semibold">Responsabilités de référence (RACI)</dt><dd>{Object.entries(processRaci(process).find(r=>r.id===selected.id)?.assignments??{}).map(([role,code])=><span className="mr-3 inline-block" key={role}>{role} : {code}</span>)}</dd></div>
   <div><dt className="font-semibold">Critères attendus</dt><dd>{selected.stage.criteria||'Selon la checklist métier associée, si applicable.'}</dd></div>
   <div><dt className="font-semibold">KPI & risques</dt><dd>{process.kpis.length?process.kpis.map(id=>BusinessKpiDefinitions.find(k=>k.id===id)?.frLabel??(id==='GateScore'?'Score de revue':'Indicateur à documenter')).join(' · '):'Aucun indicateur spécifique défini.'}</dd><dd>{selected.stage.risks||process.alerts.join(' · ')}</dd></div>
   <div><dt className="font-semibold">Trace attendue</dt><dd>{process.audit}</dd></div>
  </dl>
  {orgId&&<nav aria-label="Ouvrir une surface métier" className="mt-5 flex flex-wrap gap-3">{businessLinks.map(l=><Link key={l.href} className="rounded-md border border-slate-300 p-2 text-sm focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-600" href={l.href}>{l.label}</Link>)}</nav>}
 </P6Drawer>}
 </>;
}
