"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { navigationEntryForPath } from "@/lib/business/navigation";
import { useP6Tenant } from "./P6TenantContext";

type Visit = { href: string; label: string; visitedAt: string };
const changeEvent = "p6-navigation-history";
function read(key: string) { try { return localStorage.getItem(key) ?? "[]"; } catch { return "[]"; } }
function visits(raw: string): Visit[] {
  try { const value: unknown = JSON.parse(raw); return Array.isArray(value) ? value.filter((item): item is Visit => Boolean(item && typeof item === "object" && typeof item.href === "string" && typeof item.label === "string" && typeof item.visitedAt === "string")) : []; } catch { return []; }
}
function useHistoryKey() {
  const { user } = useAuth(); const { active } = useP6Tenant();
  return user && active ? `p6-recent-routes:${user.id}:${active.id}` : "";
}
/** Actual visits only, isolated by user and tenant. No business payload or session token. */
export function P6NavigationHistory() {
  const path = usePathname(); const key = useHistoryKey(); const tenant = useP6Tenant();
  useEffect(() => {
    if (!key || !tenant.active) return;
    const prefix = `/${encodeURIComponent(tenant.active.slug || tenant.active.id)}`;
    const idPrefix = `/${tenant.active.id}`;
    const base = path.startsWith(`${prefix}/`) ? prefix : path.startsWith(`${idPrefix}/`) ? idPrefix : null;
    if (!base) return;
    const entry = navigationEntryForPath(path.slice(base.length));
    if (!entry || entry.key === "home" || !tenant.allowedModules.includes(entry.module)) return;
    const record = () => {
      const label = document.querySelector("[data-p6-page-header] h1")?.textContent?.trim() || entry.label;
      const visit = { href: path, label, visitedAt: new Date().toISOString() };
      try { localStorage.setItem(key, JSON.stringify([visit, ...visits(read(key)).filter(item => item.href !== path)].slice(0, 12))); window.dispatchEvent(new Event(changeEvent)); } catch { /* History is optional, never a prerequisite to navigation. */ }
    };
    record();
  }, [key, path, tenant.active, tenant.allowedModules]);
  return null;
}
export function useP6RecentVisits() {
  const key = useHistoryKey(); const tenant = useP6Tenant();
  const subscribe = useCallback((notify: () => void) => { window.addEventListener(changeEvent, notify); window.addEventListener("storage", notify); return () => { window.removeEventListener(changeEvent, notify); window.removeEventListener("storage", notify); }; }, []);
  const snapshot = useCallback(() => key ? read(key) : "[]", [key]);
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  const bases = tenant.active ? [`/${encodeURIComponent(tenant.active.slug || tenant.active.id)}/`, `/${tenant.active.id}/`] : [];
  return visits(raw).filter(item => {
    const base = bases.find(prefix => item.href.startsWith(prefix));
    if (!base) return false;
    const entry = navigationEntryForPath(item.href.slice(base.length - 1));
    return Boolean(entry && entry.key !== "home" && tenant.allowedModules.includes(entry.module));
  });
}
