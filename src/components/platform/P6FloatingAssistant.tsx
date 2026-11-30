"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import {useId,useState} from "react";
import {P6PulseIcon} from "@/components/branding/P6PulseIcon";
import {goldenSecondaryButtonClassName} from "@/components/golden/GoldenPage";
import {P6Button,P6Drawer,P6Loading} from "@/components/p6/P6Primitives";
import {useP6Tenant} from "@/components/p6/P6TenantContext";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {assistantProjectId} from "@/lib/business/assistantProjectFacts";
import {assistantDomains} from "@/lib/business/assistantTopics";
import {navigationEntryForPath,visibleBusinessNavigation} from "@/lib/business/navigation";
const PulseChat = dynamic(
  () => import("./P6PulseChat").then(module => module.P6PulseChat),
  {loading: () => <P6Loading rows={2} />},
);

export function P6FloatingAssistant({orgId,pathname}:{orgId:string;pathname:string}) {
  const {active,allowedModules,loading,switching,error}=useP6Tenant();
  const english=useP6SelectorLanguage()==="EN";
  const [open,setOpen]=useState(false);
  const panelId=useId();
  const query=useSearchParams();
  const tenantPath="/"+encodeURIComponent(orgId);
  const businessPath=pathname.startsWith(tenantPath+"/")?pathname.slice(tenantPath.length):"";
  const entry=navigationEntryForPath(businessPath);
  const visible=visibleBusinessNavigation(allowedModules);
  if(loading||switching||error||!active||(active.id!==orgId&&active.slug!==orgId)||
    !entry||entry.key==="ai"||!visible.some(module=>module.key==="ai")||!visible.includes(entry)) return null;

  const domain=assistantDomains.find(item=>item.module===entry.module);
  const projectRouteId=businessPath.match(/^\/projects\/([^/]+)/)?.[1];
  const projectFilter=entry.key==="finance"?query.get("finance_project"):entry.key==="quality"?query.get("projectId"):null;
  const project=assistantProjectId(projectRouteId??projectFilter??"");
  const contextualIntent=entry.key==="projects"?"project-summary":entry.key==="finance"?"finance-margin":entry.key==="quality"?"quality-risks":"";
  const initialTopic=domain&&contextualIntent?{domain:domain.id,intent:contextualIntent}:undefined;
  const title=english?"Open P6ONE AI":"Ouvrir P6ONE AI";

  return <>
    <P6Button data-p6-pulse-launcher variant="primary" className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-2 z-30 size-14 rounded-full !p-0 shadow-lg ring-4 ring-indigo-100/80 dark:ring-indigo-400/25"
      aria-haspopup="dialog" aria-expanded={open} aria-controls={open?panelId:undefined}
      aria-label={title} title={title} onClick={()=>setOpen(true)}>
      <P6PulseIcon aria-hidden className="size-6 shrink-0" />
    </P6Button>
    {open&&<P6Drawer id={panelId} size="standard" title="P6ONE AI" subtitle={active.name+" · "+(english?"Current page":"Page actuelle")}
      onClose={()=>setOpen(false)}
      actions={<Link className={goldenSecondaryButtonClassName} href={tenantPath+"/p6one-ai"} onClick={()=>setOpen(false)}>
        {english?"Open workspace":"Ouvrir l’espace IA"}
      </Link>}>
      <PulseChat key={project??"portfolio"} orgId={orgId} project={project} initialTopic={initialTopic} contextLabel={entry.label} />
    </P6Drawer>}
  </>;
}
