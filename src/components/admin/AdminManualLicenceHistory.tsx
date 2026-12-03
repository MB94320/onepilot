"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { GoldenDrawer, goldenInputClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { formatP6DateTime } from "@/lib/p6-ui/formatters";
import { manualLicenceHistoryPage, manualLicenceHistoryPageSize } from "@/lib/subscription/manualDemoLicence";
import { createClient } from "@/lib/supabase/client";

const statusLabels = {
  trialing: ["Essai pilote", "Pilot trial"],
  active: ["Actif", "Active"],
  past_due: ["Impayé", "Past due"],
  suspended: ["Suspendu", "Suspended"],
  cancel_at_period_end: ["Résiliation prévue", "Scheduled cancellation"],
  cancelled: ["Résilié", "Cancelled"],
  expired: ["Expiré", "Expired"],
} as const;

export function AdminManualLicenceHistory({ actorId, organizations, plans, english, onClose }: Readonly<{
  actorId?: string;
  organizations: readonly { id: string; name: string }[];
  plans: readonly { id: string; label: string }[];
  english: boolean;
  onClose: () => void;
}>) {
  const [selectedId, setSelectedId] = useState(organizations[0]?.id ?? "");
  const [page, setPage] = useState(0);
  const selected = organizations.find((organization) => organization.id === selectedId);
  const query = useQuery({
    queryKey: ["admin-manual-licence-history", actorId, selected?.id, page],
    enabled: Boolean(actorId && selected),
    refetchOnMount: "always",
    queryFn: async () => {
      if (!selected) return null;
      const start = page * manualLicenceHistoryPageSize;
      const response = await createClient().from("platform_subscriptions")
        .select("id,organization_id,plan_version_id,status,created_at,starts_at,ends_at,is_current,reason,source,billing_cycle", { count: "exact" })
        .eq("organization_id", selected.id).eq("source", "manual_admin").eq("billing_cycle", "manual")
        .order("created_at", { ascending: false }).order("id", { ascending: false })
        .range(start, start + manualLicenceHistoryPageSize - 1);
      return manualLicenceHistoryPage(response, selected.id, page);
    },
  });
  const result = query.isFetching ? null : query.data;
  const title = english ? "Manual licence history" : "Historique des licences manuelles";
  const date = (value: string) => formatP6DateTime(value, { locale: english ? "en" : "fr", timeZone: "UTC" });
  return <GoldenDrawer title={title} subtitle={selected?.name} onClose={onClose}>
    <div className="space-y-4">
      <label className="block text-sm">
        {english ? "Organization" : "Organisation"}
        <select className={goldenInputClassName} value={selected?.id ?? ""}
          onChange={(event) => { setSelectedId(event.target.value); setPage(0); }}>
          {!selected && <option value="">{english ? "Select an organization" : "Choisir une organisation"}</option>}
          {organizations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      {selected && (query.isPending || query.isFetching) && <p role="status" className="text-sm">{english ? "Loading revisions…" : "Chargement des versions…"}</p>}
      {selected && !query.isPending && !query.isFetching && !result && <p role="alert" className="text-sm">
        {english ? "The licence history could not be verified." : "L’historique des licences n’a pas pu être vérifié."}
      </p>}
      {result?.count === 0 && <p role="status" className="text-sm">
        {english ? "No manual revision for this organization." : "Aucune version manuelle pour cette organisation."}
      </p>}
      {result && result.rows.length > 0 && <ol className="space-y-3">
        {result.rows.map((row) => <li key={row.id} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
          <p className="font-semibold">{plans.find(({ id }) => id === row.plan_version_id)?.label ??
            (english ? "Plan version unavailable" : "Version du plan indisponible")}</p>
          <p>{statusLabels[row.status][english ? 1 : 0]} · {row.is_current
            ? (english ? "Current revision" : "Version courante")
            : (english ? "Previous revision" : "Version précédente")}</p>
          <dl className="mt-2 grid gap-2 sm:grid-cols-3">
            <div><dt className="font-semibold">{english ? "Recorded (UTC)" : "Enregistrée (UTC)"}</dt><dd>{date(row.created_at)}</dd></div>
            <div><dt className="font-semibold">{english ? "Start (UTC)" : "Début (UTC)"}</dt><dd>{date(row.starts_at)}</dd></div>
            <div><dt className="font-semibold">{english ? "Expiry (UTC)" : "Échéance (UTC)"}</dt>
              <dd>{row.ends_at ? date(row.ends_at) : (english ? "No recorded expiry" : "Aucune échéance enregistrée")}</dd></div>
            <div className="sm:col-span-3"><dt className="font-semibold">{english ? "Recorded reason" : "Motif enregistré"}</dt>
              <dd className="break-words">{row.reason || (english ? "No recorded reason" : "Aucun motif enregistré")}</dd></div>
          </dl>
        </li>)}
      </ol>}
      {(page > 0 || result?.hasNext) && <nav aria-label={english ? "Licence history pages" : "Pages de l’historique des licences"} className="flex flex-wrap gap-2">
        <button type="button" className={goldenSecondaryButtonClassName} disabled={page === 0 || query.isFetching}
          onClick={() => setPage((value) => value - 1)}>{english ? "Previous" : "Précédente"}</button>
        <span className="self-center text-xs">Page {page + 1}</span>
        <button type="button" className={goldenSecondaryButtonClassName} disabled={!result?.hasNext}
          onClick={() => setPage((value) => value + 1)}>{english ? "Next" : "Suivante"}</button>
      </nav>}
    </div>
  </GoldenDrawer>;
}
