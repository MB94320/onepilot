"use client";

import {usePathname,useRouter,useSearchParams} from "next/navigation";
import ProjectWbsBoard from "./ProjectWbsBoard";
import ProjectGanttBoard from "./ProjectGanttBoard";
import ProjectPertGroup from "./ProjectPertGroup";
import {ProjectPlanningAlerts} from "./ProjectReferenceUi";
import {ProjectPlanningTaskDrawer} from "./ProjectPlanningTaskDrawer";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {P6EmptyState} from "@/components/p6/P6Primitives";
import {P6ViewSwitcher} from "@/components/p6/P6ViewSwitcher";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {goldenPanelClassName,goldenSectionTitleClassName} from "@/components/golden/GoldenPage";
import {projectPlanningNetworks} from "@/lib/projects/projectCriticalPath";
import {delegatedPlanningViews,planningWorkspaceQuery,planningWorkspaceViewLabels,projectRecordDependencies,projectRecordSelectionQuery,readProjectRecordSelection,resolveProjectRecordSelection,type DelegatedPlanningView} from "@/lib/projects/planningWorkspaceNavigation";
import type {readDelegatedPlanning} from "@/lib/server/projects/delegatedPlanning";

type PlanningResult=Awaited<ReturnType<typeof readDelegatedPlanning>>;

export function DelegatedProjectWbs({result,view="wbs"}:{result:PlanningResult;view?:DelegatedPlanningView}){
 const english=useP6SelectorLanguage()==="EN";
 if(result.status==="denied")return <P6EmptyState title={english?"Planning access denied":"Accès à la planification refusé"}
  description={english?"Check the planning link and your project authorization.":"Vérifiez le lien de planification et votre habilitation sur ce projet."}/>;
 if(result.status==="unavailable")return <P6EmptyState title={english?"Planning unavailable":"Planification indisponible"}
  description={english?"The project planning source could not be verified. Reload the page to retry.":"La source de planification n’a pas pu être vérifiée. Rechargez la page pour réessayer."}/>;
 return <DelegatedPlanningReady result={result} view={view}/>;
}

function DelegatedPlanningReady({result,view}:{result:Extract<PlanningResult,{status:"ready"}>;view:DelegatedPlanningView}){
 const english=useP6SelectorLanguage()==="EN";
 const pathname=usePathname();
 const query=useSearchParams();
 const router=useRouter();
 const {project,organizationId,tasks,dependencies}=result;
 const scopeLabel=[project.code,project.name].filter(Boolean).join(" · ");
 const selected=view==="wbs"?null:resolveProjectRecordSelection(tasks,readProjectRecordSelection(query));
 const network=view==="critical"||selected?projectPlanningNetworks(tasks,dependencies,tasks)[0]?.network:undefined;
 const targets=projectRecordDependencies(selected,tasks,network,organizationId);
 const viewLabels=planningWorkspaceViewLabels(english);
 const openTask=(id:string)=>router.replace(`${pathname}?${projectRecordSelectionQuery(query,id)}`,{scroll:false});

 return <div className="space-y-4">
  <header className={goldenPanelClassName+" space-y-3 p-4"}>
   <h1 className={goldenSectionTitleClassName}>{english?"Planning":"Planification"} · {scopeLabel}</h1>
   <p className="text-sm">{english?"Read-only project delegation":"Délégation projet en lecture seule"}</p>
   <P6ViewSwitcher label={english?"Planning view":"Vue de planification"} value={view}
    items={delegatedPlanningViews.map(key=>({key,label:viewLabels[key]}))}
    onChange={next=>router.push(`${pathname}?${planningWorkspaceQuery(query,{view:next})}`,{scroll:false})}/>
  </header>
  {view==="wbs"&&<DelegatedWbsTables result={result}/>}
  {view==="gantt"&&<ProjectGanttBoard tasks={tasks} authorizedTasks={tasks} dependencies={dependencies}
   projectScope={{organizationId,projectId:project.id,label:scopeLabel}} canExport={false}
   onRetryDependencies={()=>router.refresh()} onViewTask={task=>openTask(String(task.id))}/>}
  {view==="critical"&&(network?<ProjectPertGroup project={project} tasks={tasks} network={network}
   hiddenActivities={0} selectedTaskId={selected?.id??""} canExport={false} onViewTask={task=>openTask(String(task.id))}/>:
   <P6EmptyState title={english?"No project network available":"Aucun réseau projet disponible"}/>)}
  {view==="alerts"&&<ProjectPlanningAlerts tasks={tasks} asOf={new Date().toISOString().slice(0,10)}/>}
  {selected&&<ProjectPlanningTaskDrawer row={selected} network={network} dependencyTargets={targets}
   onClose={()=>openTask("")} onOpenDependency={id=>{if(targets.has(id))openTask(id);}}/>}
 </div>;
}

function DelegatedWbsTables({result}:{result:Extract<PlanningResult,{status:"ready"}>}){
 const english=useP6SelectorLanguage()==="EN";
 const tasks=new Map(result.tasks.map(task=>[task.id,[task.code,task.name].filter(Boolean).join(" · ")]));
 const dependencyLabel=english?"WBS dependencies":"Dépendances du WBS";
 const dependencies=result.dependencies.flatMap(row=>{
  const predecessor=tasks.get(row.predecessor_task_id);
  const successor=tasks.get(row.successor_task_id);
  return predecessor&&successor?[{...row,predecessor,successor}]:[];
 });
 return <>
  {result.tasks.length?<ProjectWbsBoard tasks={result.tasks}/>:
   <P6EmptyState title={english?"No WBS tasks":"Aucune tâche WBS"}/>}
  {dependencies.length>0&&<P6DataTable label={dependencyLabel} rows={dependencies} canExport={false} canCopy={false}
   contextKey="delegated-wbs-dependencies" selectablePageSize columns={[
    {key:"predecessor",label:english?"Predecessor":"Prédécesseur",value:row=>row.predecessor},
    {key:"successor",label:english?"Successor":"Successeur",value:row=>row.successor},
   ]}/>}
 </>;
}
