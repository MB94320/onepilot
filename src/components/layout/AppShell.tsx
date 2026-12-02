"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import {P6PageFilterProvider} from "@/components/p6/P6PageFilterContext";
import Sidebar from "@/components/layout/Sidebar";
import Topbar from "@/components/layout/Topbar";
import { BusinessLocalNav } from "@/components/layout/BusinessLocalNav";
import { useParams, usePathname } from "next/navigation";
import RoleSimulationBanner, { type RoleSimulationStatus } from "@/components/authorization/RoleSimulationBanner";
import { P6TenantProvider } from "@/components/p6/P6TenantContext";
import { P6NavigationHistory } from "@/components/p6/P6NavigationHistory";
import { P6FloatingAssistant } from "@/components/platform/P6FloatingAssistant";
import { P6PulseConversationSession } from "@/components/platform/P6PulseConversationSession";
import { useAuth } from "@/lib/AuthContext";
import { sidebarPresentation } from "@/lib/ui/sidebarPresentation";
import { hasLocalDemoContext } from "@/lib/ui/demoEnvironment";

type AppShellProps = {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
};

const SIDEBAR_STORAGE_KEY =
  "onepilot.sidebar.expanded";

export default function AppShell(props: AppShellProps) {
  const params = useParams();
  return <P6TenantProvider key={String(params.orgId || "platform")}><ShellBody {...props} /></P6TenantProvider>;
}

function ShellBody({ children }: AppShellProps) {
  const pathname=usePathname();
  const { rawUser } = useAuth();
  const actorId=rawUser?.id;
  const queryClient=useQueryClient();
  const [simulationState,setSimulationState]=useState<{actorId:string;status:RoleSimulationStatus|null}|null>(null);
  const simulation=simulationState?.actorId===actorId?simulationState?.status??null:null;
  useEffect(()=>{
    if (!actorId) return;
    const controller=new AbortController();
    void fetch("/api/role-simulation",{cache:"no-store",signal:controller.signal})
      .then(async response=>response.ok?await response.json() as RoleSimulationStatus:null)
      .then(status=>{if(!controller.signal.aborted)setSimulationState({actorId,status});})
      .catch(()=>{if(!controller.signal.aborted)setSimulationState({actorId,status:null});});
    return ()=>controller.abort();
  },[actorId]);
  const params = useParams();
  const [
    isSidebarOpen,
    setIsSidebarOpen,
  ] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [isMounted, setIsMounted] =
    useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const storedValue = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (storedValue === "false") setIsSidebarOpen(false);
      if (storedValue === "true") setIsSidebarOpen(true);
      setIsMounted(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function toggleSidebar() {
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      setIsSidebarOpen(true);
      setIsMobileSidebarOpen((currentValue) => !currentValue);
      return;
    }
    setIsSidebarOpen(
      (currentValue) => {
        const nextValue =
          !currentValue;

        window.localStorage.setItem(
          SIDEBAR_STORAGE_KEY,
          String(nextValue),
        );

        return nextValue;
      },
    );
  }

  if (!isMounted) {
    return (
      <P6PulseConversationSession actorId={actorId}>
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0b1020] dark:text-slate-100">
        <div className="flex min-h-screen w-full min-w-0">
          <div className={`hidden ${sidebarPresentation.widthClassName} shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-950`} />

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="p6-topbar-size shrink-0 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950" />

            <main className="min-w-0 flex-1 p-4 sm:p-5 lg:p-6">
              <P6PageFilterProvider key={pathname}>{children}</P6PageFilterProvider>
            </main>
          </div>
        </div>
      </div>
      </P6PulseConversationSession>
    );
  }

  return (
    <P6PulseConversationSession actorId={actorId} simulationScope={simulation?.active?simulation.personaId??simulation.role??"simulated":"actual"}>
    <div data-onepilot-scroll-shell className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0b1020] dark:text-slate-100">
      <div className="flex min-h-screen w-full min-w-0">
        <Sidebar
          isOpen={isSidebarOpen}
          simulation={simulation}
          onToggle={toggleSidebar}
          mobileOpen={isMobileSidebarOpen}
          onMobileClose={() => setIsMobileSidebarOpen(false)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar
            inRoleSimulation={Boolean(simulation?.active)}
            toggleSidebar={
              toggleSidebar
            }
          />

          {hasLocalDemoContext(window.location.hostname, process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN) &&
            <div className="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs font-semibold text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              DEMO LOCAL
            </div>}
          {params.orgId && actorId && <RoleSimulationBanner key={actorId} status={simulation} onStatusChange={status=>{
              setSimulationState({actorId,status});
              void queryClient.invalidateQueries({queryKey:["p6-ui-context",actorId]});
            }} />}
          <div className="sticky top-[var(--p6-topbar-height)] z-30 flex min-w-0 items-center bg-slate-50 dark:bg-[#0b1020]">
            <div className="min-w-0 flex-1"><BusinessLocalNav inRoleSimulation={Boolean(simulation?.active)} /></div>
            {typeof params.orgId === "string" && actorId &&
              <P6FloatingAssistant key={JSON.stringify([actorId,pathname])} orgId={params.orgId} pathname={pathname} />}
          </div>
          <main data-page-content className="min-w-0 flex-1 p-4 sm:p-5 lg:p-6">
            <P6NavigationHistory />
            <P6PageFilterProvider key={pathname}>{children}</P6PageFilterProvider>
          </main>

        </div>
      </div>
    </div>
    </P6PulseConversationSession>
  );
}
