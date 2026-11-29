"use client";

import Link from "next/link";
import { P6PageHeader } from "@/components/p6/P6Primitives";
import { P6TenantLink } from "@/components/p6/P6TenantLink";
import { getShellCopy, useShellLanguage } from "@/lib/p6-ui/shellCopy";

export function PlatformHome({ tenants, demoLink }: { tenants: readonly { id: string; name: string }[]; demoLink?: string }) {
  const copy = getShellCopy(useShellLanguage());
  const labels = copy.platformHome;
  const demoClassName = "inline-flex min-h-10 items-center justify-center rounded-lg border border-indigo-300 px-3 text-sm font-semibold text-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-indigo-500 dark:text-indigo-200";

  return <div className="golden-page space-y-5">
    <P6PageHeader
      title={copy.sidebar.platformView}
      description={labels.description}
      context={copy.topbar.platformAdministration}
      actions={demoLink && (demoLink === "/demo"
        ? <Link href="/demo" className={demoClassName}>{labels.demo}</Link>
        : <a href={demoLink} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className={demoClassName}>{labels.demo}</a>)}
    />
    <section aria-label={labels.organizations} className="grid gap-4 md:grid-cols-3">
      {tenants.map(tenant => <P6TenantLink
        key={tenant.id}
        tenantId={tenant.id}
        className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"
      >
        <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">{labels.organization}</span>
        <span className="mt-2 block text-sm font-bold">{tenant.name}</span>
        <span className="mt-4 block text-xs text-indigo-700 dark:text-indigo-300">{labels.openOrganization} <span aria-hidden="true">→</span></span>
      </P6TenantLink>)}
    </section>
    <p className="text-sm text-slate-600 dark:text-slate-300">{labels.scope}</p>
    <Link href="/internal/p6-golden" className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">{copy.sidebar.goldenCatalogue}</Link>
  </div>;
}
