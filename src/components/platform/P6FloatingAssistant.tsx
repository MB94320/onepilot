"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import {useId,useRef,useState} from "react";
import {ArrowUpRight,X} from "lucide-react";
import {P6PulseIcon} from "@/components/branding/P6PulseIcon";
import {goldenSecondaryButtonClassName} from "@/components/golden/GoldenPage";
import {P6Button,P6Loading} from "@/components/p6/P6Primitives";
import {useP6Tenant} from "@/components/p6/P6TenantContext";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {assistantProjectId} from "@/lib/business/assistantProjectFacts";
import {assistantDomains} from "@/lib/business/assistantTopics";
import {navigationEntryForPath,visibleBusinessNavigation} from "@/lib/business/navigation";
import {getShellCopy,getShellModuleLabel} from "@/lib/p6-ui/shellCopy";
const PulseChat = dynamic(
  () => import("./P6PulseChat").then(module => module.P6PulseChat),
  {loading: () => <P6Loading rows={2} />},
);

export function P6FloatingAssistant({orgId,pathname}:{orgId:string;pathname:string}) {
  const {active,allowedModules,loading,switching,error}=useP6Tenant();
  const language=useP6SelectorLanguage();
  const english=language==="EN";
  const [started,setStarted]=useState(false);
  const launcher=useRef<HTMLButtonElement>(null);
  const panel=useRef<HTMLElement>(null);
  const panelId=useId();
  const query=useSearchParams();
  const tenantPath="/"+encodeURIComponent(orgId);
  const businessPath=pathname.startsWith(tenantPath+"/")?pathname.slice(tenantPath.length):"";
  const entry=navigationEntryForPath(businessPath);
  const visible=visibleBusinessNavigation(allowedModules);
  if(loading||switching||error||!active||(active.id!==orgId&&active.slug!==orgId)||
    !entry||entry.key==="ai"||!visible.some(module=>module.key==="ai")||!visible.includes(entry)) return null;

  const skills=businessPath.startsWith("/rh/competences");
  const domain=assistantDomains.find(item=>item.module===entry.module&&(!skills||item.id==="skills"));
  const projectRouteId=businessPath.match(/^\/projects\/([^/]+)/)?.[1];
  const projectFilters=entry.key==="finance"?query.getAll("finance_project"):entry.key==="quality"?query.getAll("projectId"):[];
  const project=assistantProjectId(projectRouteId??(projectFilters.length===1?projectFilters[0]:""));
  const defaultIntent=domain?.intents[0];
  const initialTopic=domain&&defaultIntent?{domain:domain.id,intent:defaultIntent.id}:undefined;
  const clients=entry.key==="finance"?query.getAll("finance_client"):[];
  const client=assistantProjectId(clients.length===1?clients[0]:"");
  const contextLabel=getShellModuleLabel(getShellCopy(language),entry.key,entry.label);
  const title=english?"Open P6ONE AI":"Ouvrir P6ONE AI";

  function close() {
    panel.current?.hidePopover();
    launcher.current?.focus();
  }

  return <>
    <P6Button ref={launcher} data-p6-pulse-launcher variant="primary"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 z-30 size-[54px] rounded-full !border-indigo-700 !bg-indigo-700 !p-0 !text-white shadow-lg shadow-indigo-700/20 ring-4 ring-indigo-100 hover:!bg-indigo-800 focus-visible:ring-indigo-400 dark:!border-indigo-500 dark:!bg-indigo-600 dark:ring-indigo-400/25 dark:hover:!bg-indigo-500"
      aria-haspopup="dialog" popoverTarget={panelId} aria-label={title} title={title}>
      <P6PulseIcon aria-hidden className="size-7 shrink-0" />
    </P6Button>
    <section ref={panel} id={panelId} popover="auto" role="dialog" aria-label="P6ONE AI"
      onToggle={event=>{if(event.newState==="open")setStarted(true);}}
      className="fixed inset-auto bottom-[max(5rem,calc(env(safe-area-inset-bottom)+4rem))] right-3 m-0 max-h-[calc(100dvh-6rem)] w-[min(27rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-indigo-200 bg-white text-slate-950 shadow-2xl dark:border-slate-600 dark:bg-slate-900 dark:text-slate-50">
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/85 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-950/65">
        <Link className={goldenSecondaryButtonClassName+" !min-h-8"} href={tenantPath+"/p6one-ai"} onClick={close}>
          {english?"P6ONE AI workspace":"Espace P6ONE AI"}<ArrowUpRight aria-hidden className="size-3.5"/>
        </Link>
        <P6Button variant="icon" aria-label={english?"Close P6ONE AI":"Fermer P6ONE AI"} onClick={close}>
          <X aria-hidden className="size-4"/>
        </P6Button>
      </header>
      {started&&<PulseChat key={JSON.stringify([project,client])} compact orgId={orgId} project={project} client={client} initialTopic={initialTopic} contextLabel={contextLabel}/>}
    </section>
  </>;
}
