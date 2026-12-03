"use client";

import ProjectWbsBoard from "./ProjectWbsBoard";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {P6EmptyState} from "@/components/p6/P6Primitives";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {goldenPanelClassName,goldenSectionTitleClassName} from "@/components/golden/GoldenPage";
import type {readDelegatedPlanning} from "@/lib/server/projects/delegatedPlanning";

export function DelegatedProjectWbs({result}:{result:Awaited<ReturnType<typeof readDelegatedPlanning>>}){
 const english=useP6SelectorLanguage()==="EN";
 if(result.status==="denied")return <P6EmptyState title={english?"WBS access denied":"Accès au WBS refusé"}
  description={english?"Check the WBS link and your project authorization.":"Vérifiez le lien WBS et votre habilitation sur ce projet."}/>;
 if(result.status==="unavailable")return <P6EmptyState title={english?"WBS unavailable":"WBS indisponible"}
  description={english?"The WBS source could not be verified. Reload the page to retry.":"La source WBS n’a pas pu être vérifiée. Rechargez la page pour réessayer."}/>;

 const tasks=new Map(result.tasks.map(task=>[task.id,[task.code,task.name].filter(Boolean).join(" · ")]));
 const dependencyLabel=english?"WBS dependencies":"Dépendances du WBS";
 const dependencies=result.dependencies.flatMap(row=>{
  const predecessor=tasks.get(row.predecessor_task_id);
  const successor=tasks.get(row.successor_task_id);
  return predecessor&&successor?[{...row,predecessor,successor}]:[];
 });
 return <div className="space-y-4">
  <header className={goldenPanelClassName+" p-4"}>
   <h1 className={goldenSectionTitleClassName}>WBS · {result.project.code} · {result.project.name}</h1>
   <p className="text-sm">{english?"Read-only project delegation":"Délégation projet en lecture seule"}</p>
  </header>
  {result.tasks.length?<ProjectWbsBoard tasks={result.tasks}/>:
   <P6EmptyState title={english?"No WBS tasks":"Aucune tâche WBS"}/>}
  {dependencies.length>0&&<P6DataTable label={dependencyLabel} rows={dependencies} canExport={false} canCopy={false}
   contextKey="delegated-wbs-dependencies" selectablePageSize columns={[
    {key:"predecessor",label:english?"Predecessor":"Prédécesseur",value:row=>row.predecessor},
    {key:"successor",label:english?"Successor":"Successeur",value:row=>row.successor},
   ]}/>}
 </div>;
}