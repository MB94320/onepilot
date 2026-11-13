'use client';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {P6Drawer,P6ActionMenu,P6Button} from '@/components/p6/P6Primitives';
import {P6ProcessFlow} from '@/components/p6/P6ProcessFlow';
import {resourceProcessCatalog} from '@/lib/hr/resourceProcesses';
import {ResourceDataTable} from './ResourceDataTable';
import {useResourceCapabilities} from './ResourceCapabilities';

/** Same process renderer and same table as the platform. Selection is URL
 * state, not another workflow engine or a claim that the process executed. */
export function ResourceProcessCatalog({orgId}:{orgId:string}){
 const cap=useResourceCapabilities();
 const [context,setContext]=useWorkspaceQuery({process:''},{process:'architecture_process'});
 const rows=resourceProcessCatalog.map(process=>({...process,id:process.processId,stagesCount:process.stages.filter(stage=>!stage.id.startsWith('hold-')).length,decisionCount:process.stages.filter(stage=>stage.kind==='decision').length}));
 const selected=rows.find(row=>row.id===context.process);
 return <>
  <ResourceDataTable label="Processus Ressources & RH" rows={rows} contextKey="rh-process-catalog" onSelect={row=>setContext({process:row.id})} columns={[
   {key:'name',label:'Parcours',value:row=>row.name},
   {key:'objective',label:'Objectif',value:row=>row.objective},
   {key:'stages',label:'Étapes',value:row=>row.stagesCount,filter:{kind:'number'}},
   {key:'decisions',label:'Décisions',value:row=>row.decisionCount,filter:{kind:'number'}},
   {key:'objects',label:'Objets canoniques',value:row=>row.canonicalObjects.join(' · '),secondary:true},
   {key:'status',label:'Nature',value:()=> 'Définition documentaire'},
  ]} actions={row=><P6ActionMenu label={row.name} onView={()=>setContext({process:row.id})}/>} renderCard={row=><article className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700"><h3 className="text-sm font-semibold">{row.name}</h3><p className="text-xs text-slate-600 dark:text-slate-300">{row.objective}</p><div className="flex items-center justify-between text-xs"><span>{row.stagesCount} étapes · {row.decisionCount} décisions</span><P6Button onClick={()=>setContext({process:row.id})}>Ouvrir le processus</P6Button></div></article>} legend="Définitions de référence en brouillon, distinctes de l’exécution des dossiers. Chaque refus a une issue explicite ; aucun droit n’est accordé par le diagramme."/>
  {selected&&<P6Drawer title={selected.name} subtitle="Définition de processus — pas un état d’exécution" size="xl" expandable onClose={()=>setContext({process:''})}><P6ProcessFlow process={selected} orgId={orgId} allowedModules={['resources']} actionPolicy={{canCopy:cap.canExport,canExport:cap.canExport}}/></P6Drawer>}
 </>;
}
