"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { recentBusinessRoute } from "@/lib/business/navigation";
import { planningWorkspaceViewLabels } from "@/lib/projects/planningWorkspaceNavigation";
import { getShellCopy, getShellModuleLabel, getShellRecentRouteLabel, useShellLanguage } from "@/lib/p6-ui/shellCopy";
import { useP6Tenant } from "./P6TenantContext";

type Visit = { href: string; visitedAt: string };
const changeEvent = "p6-navigation-history";
function read(key: string) { try { return localStorage.getItem(key) ?? "[]"; } catch { return "[]"; } }
function visits(raw: string): Visit[] {
  try { const value: unknown = JSON.parse(raw); return Array.isArray(value) ? value.filter((item): item is Visit => Boolean(item && typeof item === "object" && typeof item.href === "string" && typeof item.visitedAt === "string")) : []; } catch { return []; }
}
function useHistoryKey() {
  const { user } = useAuth(); const { active } = useP6Tenant();
  return user && active ? `p6-recent-routes:${user.id}:${active.id}` : "";
}
/** Actual visits only, isolated by user and tenant. No business payload or session token. */
export function P6NavigationHistory() {
  const path = usePathname(); const search = useSearchParams(); const key = useHistoryKey(); const tenant = useP6Tenant();
  const base = tenant.active ? [tenant.active.slug||tenant.active.id,tenant.active.id].map(item=>`/${encodeURIComponent(item)}`).find(prefix=>path.startsWith(`${prefix}/`)) : null;
  const route=base ? recentBusinessRoute(path.slice(base.length),search,tenant.allowedModules,tenant.canAccessPilotageRegistry,tenant.scopedProjectNavigation,tenant.canReadSkillAssessments) : null;
  const href=base&&route ? base+route.href : null;
  useEffect(() => {
    if (!key || !href) return;
    const visit = { href, visitedAt: new Date().toISOString() };
    try {
      const history = visits(read(key)).filter(item => item.href !== href).map(({href,visitedAt})=>({href,visitedAt}));
      localStorage.setItem(key, JSON.stringify([visit, ...history].slice(0, 12)));
      window.dispatchEvent(new Event(changeEvent));
    } catch { /* History is optional, never a prerequisite to navigation. */ }
  }, [key,href]);
  return null;
}
export function useP6RecentVisits() {
  const key = useHistoryKey(); const tenant = useP6Tenant();
  const language = useShellLanguage();
  const copy = getShellCopy(language);
  const planningViewLabels=planningWorkspaceViewLabels(language==="EN");
  const subscribe = useCallback((notify: () => void) => { window.addEventListener(changeEvent, notify); window.addEventListener("storage", notify); return () => { window.removeEventListener(changeEvent, notify); window.removeEventListener("storage", notify); }; }, []);
  const snapshot = useCallback(() => key ? read(key) : "[]", [key]);
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  const bases = tenant.active ? [`/${encodeURIComponent(tenant.active.slug || tenant.active.id)}/`, `/${tenant.active.id}/`] : [];
  return visits(raw).flatMap(item => {
    const base = bases.find(prefix => item.href.startsWith(prefix));
    if (!base) return [];
    const relative = item.href.slice(base.length - 1);
    const queryIndex=relative.indexOf("?");
    const path=queryIndex<0?relative:relative.slice(0,queryIndex);
    const search=new URLSearchParams(queryIndex<0?"":relative.slice(queryIndex+1));
    const route=recentBusinessRoute(path,search,tenant.allowedModules,tenant.canAccessPilotageRegistry,tenant.scopedProjectNavigation,tenant.canReadSkillAssessments);
    if(!route)return [];
    const {entry,scoped}=route;
    const moduleLabel = getShellModuleLabel(copy, entry.module, entry.label);
    let label=scoped?.label??getShellRecentRouteLabel(copy,path,moduleLabel);
    if(scoped&&"view" in scoped)label=`${planningViewLabels[scoped.view]} · ${scoped.label}`;
    if(scoped&&"staffingView" in scoped){
      const representation=scoped.staffingView==="table"?(language==="EN"?"Table":"Tableau"):(language==="EN"?"Cards":"Cartes");
      label=`${representation} · ${scoped.label}`;
    }
    return [{href:base.slice(0,-1)+route.href,visitedAt:item.visitedAt,moduleLabel,label}];
  });
}
