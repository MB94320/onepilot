"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import {useId,useRef,useState} from "react";
import {X} from "lucide-react";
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
  const contextLabel=getShellModuleLabel(getShellCopy(language),entry.key,entry.label);
  const title=english?"Open P6ONE AI":"Ouvrir P6ONE AI";

  function close() {
    panel.current?.hidePopover();
    launcher.current?.focus();
  }

  return <>
    <P6Button ref={launcher} data-p6-pulse-launcher variant="primary"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 z-30 size-[54px] rounded-full !p-0 shadow-lg ring-4 ring-indigo-100/80 dark:ring-indigo-400/25"
      aria-haspopup="dialog" popoverTarget={panelId} aria-label={title} title={title}>
      <P6PulseIcon aria-hidden className="size-6 shrink-0" />
    </P6Button>
    <section ref={panel} id={panelId} popover="auto" role="dialog" aria-label="P6ONE AI"
      onToggle={event=>{if(event.newState==="open")setStarted(true);}}
      className="fixed inset-auto bottom-[max(5rem,calc(env(safe-area-inset-bottom)+4rem))] right-3 m-0 max-h-[calc(100dvh-6rem)] w-[min(27rem,calc(100vw-1.5rem))] overflow-auto overscroll-contain rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-700">
        <Link className={goldenSecondaryButtonClassName} href={tenantPath+"/p6one-ai"} onClick={close}>
          {english?"Open P6ONE AI workspace":"Ouvrir l’espace P6ONE AI"}
        </Link>
        <P6Button variant="icon" aria-label={english?"Close P6ONE AI":"Fermer P6ONE AI"} onClick={close}>
          <X aria-hidden className="size-4"/>
        </P6Button>
      </header>
      {started&&<PulseChat key={project??"portfolio"} compact orgId={orgId} project={project} initialTopic={initialTopic} contextLabel={contextLabel}/>}
    </section>
  </>;
}
