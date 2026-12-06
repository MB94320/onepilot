"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AuthOrganizationScope, useAuth } from "@/lib/AuthContext";
import { clearContextCache, contextDestination, type TenantOption } from "@/lib/p6-ui/contracts";
import { getShellCopy, useShellLanguage } from "@/lib/p6-ui/shellCopy";
import { readScopedProjectNavigation, type ScopedProjectNavigation } from "@/lib/business/navigation";

type Context = { scopedProjectNavigation:ScopedProjectNavigation|null; canAccessPilotageRegistry: boolean; canReadDelegatedAdminAudit: boolean; canReadSkillAssessments:boolean; isFounder: boolean; canAdmin:boolean; canOpenDemo:boolean; tenants: TenantOption[]; allowedModules: string[]; active: TenantOption | null; loading: boolean; error: boolean; switching: boolean; switchTo: (id: string) => Promise<void> };
type TenantContextPayload=Pick<Context,"isFounder"|"tenants"|"allowedModules">&
 Partial<Pick<Context,"canAdmin"|"canOpenDemo"|"canAccessPilotageRegistry"|"canReadDelegatedAdminAudit"|"canReadSkillAssessments">>&{scopedProjectNavigation?:unknown};
class TenantContextHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const TenantContext = createContext<Context | null>(null);
export function P6TenantProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const params = useParams();
  const reference = typeof params.orgId === "string" ? params.orgId : "";
  const router = useRouter();
  const cache = useQueryClient();
  const language = useShellLanguage();
  const copy = getShellCopy(language);
  const [switching, setSwitching] = useState(false);
  const query = useQuery<TenantContextPayload>({
    queryKey: ["p6-ui-context", auth.rawUser?.id, reference], enabled: Boolean(auth.rawUser?.id), staleTime: 60_000,
    refetchInterval: query => {
      const current=query.state.data;
      const tenant=current?.tenants.find(item=>item.id===reference||item.slug===reference);
      const project=tenant?readScopedProjectNavigation(current?.scopedProjectNavigation,tenant.id):null;
      return project&&(project.project_scope_only||project.destinations.length>0)?30_000:false;
    },
    retry: (failureCount, error) => failureCount === 0 && (!(error instanceof TenantContextHttpError) || error.status >= 500),
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/ui-context${reference ? `?reference=${encodeURIComponent(reference)}` : ""}`, { signal, cache: "no-store" });
      if (!response.ok) throw new TenantContextHttpError(response.status, copy.tenantSwitcher.accessContextUnavailable);
      return response.json() as Promise<TenantContextPayload>;
    },
  });
  const data = query.isError ? undefined : query.data;
  const tenants = data?.tenants ?? [];
  const tenantDenied = query.error instanceof TenantContextHttpError && query.error.status === 403;
  const active = tenants.find(t => t.id === reference || t.slug === reference) ?? null;
  async function switchTo(id: string) {
    const destination = contextDestination(tenants, data?.isFounder === true, id);
    if (!destination || switching || id === active?.id || (id === "platform" && !reference)) return;
    setSwitching(true);
    await clearContextCache(cache);
    // Fresh URL context remounts the shell; no previous tenant component stays visible.
    router.push(destination);
    router.refresh();
  }
  const organization = active ? { ...active, type: active.type ?? "", owner_user_id: active.owner_user_id ?? null } : null;
  const scopedProjectNavigation=active?readScopedProjectNavigation(data?.scopedProjectNavigation,active.id):null;
  return <TenantContext.Provider value={{ scopedProjectNavigation, canReadSkillAssessments:Boolean(active)&&data?.canReadSkillAssessments===true, canAccessPilotageRegistry: Boolean(active) && data?.canAccessPilotageRegistry === true, canReadDelegatedAdminAudit: Boolean(active) && data?.canReadDelegatedAdminAudit === true, isFounder: data?.isFounder === true, canAdmin:data?.canAdmin===true, canOpenDemo:data?.canOpenDemo===true, tenants, allowedModules: data?.allowedModules ?? [], active, loading: query.isPending, error: query.isError, switching, switchTo }}><AuthOrganizationScope organization={organization}>{switching ? <div role="status" className="p-8">{copy.tenantSwitcher.switchingContext}</div> : reference && query.isPending ? <div role="status" className="p-8">{copy.tenantSwitcher.loadingOrganizationContext}</div> : reference && !active ? <div role="alert" className="p-8">{query.isError && !tenantDenied ? copy.tenantSwitcher.accessContextUnavailable : copy.tenantSwitcher.inaccessibleOrganization} <Link href="/">{copy.tenantSwitcher.backToMySpace}</Link></div> : children}</AuthOrganizationScope></TenantContext.Provider>;
}
export function useOptionalP6Tenant() {
  return useContext(TenantContext);
}
export function useP6Tenant() {
  const context = useOptionalP6Tenant();
  if (!context) throw new Error("P6TenantProvider requis.");
  return context;
}
export function P6TenantSwitcher() {
  const context = useP6Tenant();
  const language = useShellLanguage();
  const copy = getShellCopy(language);
  if (context.error) return <span role="alert" className="text-xs text-rose-700 dark:text-rose-300">{copy.tenantSwitcher.contextUnavailable}</span>;
  if (context.loading) return <span role="status" className="text-xs">{copy.tenantSwitcher.loadingContext}</span>;
  return <label className="flex min-w-0 items-center gap-2 text-xs"><span className="sr-only">{copy.tenantSwitcher.activeOrganization}</span><select aria-label={copy.tenantSwitcher.activeOrganization} value={context.active?.id ?? (context.isFounder ? "platform" : "")} onChange={e => void context.switchTo(e.target.value)} className="h-9 min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500 sm:max-w-[220px] dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
    {context.isFounder && <option value="platform">{copy.tenantSwitcher.platformView}</option>}
    {!context.isFounder && !context.active && <option value="" disabled>{copy.tenantSwitcher.chooseOrganization}</option>}
    {context.tenants.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
  </select></label>;
}
