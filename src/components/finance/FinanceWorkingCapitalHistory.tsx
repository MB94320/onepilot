"use client";

import {useState} from "react";
import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import {P6Button, P6CoverageNotice} from "@/components/p6/P6Primitives";
import {formatP6Date} from "@/lib/p6-ui/formatters";
import {createClient} from "@/lib/supabase/client";
import {importWorkingCapitalSnapshot, type WorkingCapitalScope, type WorkingCapitalSnapshot} from "@/lib/finance/workingCapitalSnapshot";

const copy = {
  FR: {
    title: "Relevés de gestion enregistrés", action: "Enregistrer l’aperçu comme relevé", sending: "L’enregistrement transmet uniquement les soldes validés par le format et leur référence au serveur.",
    readOnly: "L’enregistrement exige le droit Trésorerie et une devise de reporting configurée à la date d’arrêté.",
    mismatch: "La devise choisie diffère de la devise de reporting configurée. L’aperçu reste disponible.",
    reportingUnavailable: "Le référentiel de devise de reporting est indisponible sur ce serveur.",
    reportingMissing: "Aucune devise de reporting approuvée ne couvre cet arrêté.",
    disabled: "L’enregistrement de relevés est indisponible sur ce serveur.", denied: "L’historique exige une session AAL2 et un rôle Trésorerie habilité.",
    error: "Le relevé n’a pas pu être lu ou enregistré.", reload: "Recharger", revision: "Révision", empty: "Aucun relevé enregistré pour cet arrêté.",
    open: "Ouvrir", saved: "Relevé de gestion enregistré.", loading: "Lecture de l’historique…",
    conflict: "Une autre révision a été enregistrée. Rechargez l’historique avant de réessayer.",
    self: "Vous", other: "Autre membre", nonConsolidated: "Relevés d’import non consolidés et sans effet sur la comptabilité.",
  },
  EN: {
    title: "Saved management statements", action: "Save preview as a statement", sending: "Saving sends only the format-validated balances and their reference to the server.",
    readOnly: "Saving requires Treasury permission and a reporting currency configured for the reporting date.",
    mismatch: "The selected currency differs from the configured reporting currency. The preview remains available.",
    reportingUnavailable: "The reporting currency service is unavailable on this server.",
    reportingMissing: "No approved reporting currency covers this date.",
    disabled: "Saving statements is unavailable on this server.", denied: "History requires an AAL2 session and an authorised Treasury role.",
    error: "The statement could not be loaded or saved.", reload: "Reload", revision: "Revision", empty: "No statement was saved for this reporting date.",
    open: "Open", saved: "Management statement saved.", loading: "Loading history…",
    conflict: "Another revision was saved. Reload the history before trying again.",
    self: "You", other: "Another member", nonConsolidated: "Imported statements are unconsolidated and have no impact on accounting.",
  },
} as const;

type Language = keyof typeof copy;
const reportingPolicies = ["not_required", "ready", "mismatch", "unavailable", "not_configured"] as const;
type ReportingPolicy = typeof reportingPolicies[number];
type HistoryEntry = {revision: number; recordedAt: string; recordedBySelf: boolean; sourceDocument: string};
type HistoryState = {
  canWrite: boolean; currentRevision: number; selectedRevision: number | null;
  snapshot: WorkingCapitalSnapshot | null; history: HistoryEntry[]; reportingPolicy: ReportingPolicy;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && !!value && !Array.isArray(value);
}

function revisionNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

async function statementRequest(scope: WorkingCapitalScope, action: "get" | "save",
  revision?: number, snapshot?: WorkingCapitalSnapshot, signal?: AbortSignal): Promise<HistoryState> {
  const request = createClient().rpc("p6one_finance_bfr_statement" as never, {
    p_tenant: scope.organizationId, p_date: scope.asOf, p_currency: scope.currency, p_action: action,
    ...(revision !== undefined && {p_revision: revision}), ...(snapshot && {p_snapshot: snapshot}),
  } as never);
  const {data, error} = await (signal ? request.abortSignal(signal) : request);
  if (error) throw new Error(error.code);
  const response: unknown = data;
  if (!isRecord(response) || typeof response.canWrite !== "boolean" || typeof response.currencyMismatch !== "boolean" ||
      !revisionNumber(response.currentRevision) || !Array.isArray(response.history) || response.history.length > 12 ||
      (response.selectedRevision !== null &&
        (!revisionNumber(response.selectedRevision) || response.selectedRevision === 0 || response.selectedRevision > response.currentRevision)) ||
      (response.selectedRevision === null) !== (response.currentRevision === 0) ||
      (response.snapshot === null) !== (response.selectedRevision === null) ||
      (action === "get" && revision !== undefined && response.selectedRevision !== revision)) throw Error("FINANCE_BFR_RESPONSE");
  const reportingPolicy = response.reportingPolicy === undefined
    ? (response.currencyMismatch ? "mismatch" : response.canWrite ? "ready" : "not_required")
    : reportingPolicies.find(policy => policy === response.reportingPolicy);
  if (!reportingPolicy || (reportingPolicy === "mismatch") !== response.currencyMismatch ||
    (response.canWrite && reportingPolicy !== "ready")) throw Error("FINANCE_BFR_RESPONSE");
  const history = response.history.map((entry: unknown): HistoryEntry => {
    if (!isRecord(entry) || !revisionNumber(entry.revision) || entry.revision === 0 ||
        typeof entry.recordedAt !== "string" || !Number.isFinite(Date.parse(entry.recordedAt)) ||
        typeof entry.recordedBySelf !== "boolean" || typeof entry.sourceDocument !== "string") throw Error("FINANCE_BFR_RESPONSE");
    return {revision: entry.revision, recordedAt: entry.recordedAt, recordedBySelf: entry.recordedBySelf,
      sourceDocument: entry.sourceDocument};
  });
  if ((history[0]?.revision ?? 0) !== response.currentRevision) throw Error("FINANCE_BFR_RESPONSE");
  return {canWrite: response.canWrite, reportingPolicy, currentRevision: response.currentRevision,
    selectedRevision: response.selectedRevision, history,
    snapshot: response.snapshot === null ? null : importWorkingCapitalSnapshot(response.snapshot, scope)};
}

export type WorkingCapitalStatementRevision = {snapshot: WorkingCapitalSnapshot; revision: number};

type Props = {
  language: Language; actorId: string; scope: WorkingCapitalScope; candidate: WorkingCapitalSnapshot | null;
  onOpen: (selected: WorkingCapitalStatementRevision, latest?: WorkingCapitalStatementRevision) => void;
};

function errorMessage(error: Error, labels: typeof copy[Language]) {
  if (error.message === "42501" || error.message === "PGRST301") return labels.denied;
  if (error.message === "PGRST202" || error.message === "42883") return labels.disabled;
  if (error.message === "PT409") return labels.conflict;
  return labels.error;
}

export function FinanceWorkingCapitalHistory({language, actorId, scope, candidate, onOpen}: Props) {
  const labels = copy[language];
  const [opened, setOpened] = useState(false);
  const cache = useQueryClient();
  const key = ["finance-bfr-statements", actorId, scope.organizationId, scope.asOf, scope.currency];
  const history = useQuery({queryKey: key, queryFn: ({signal}) => statementRequest(scope, "get", undefined, undefined, signal),
    enabled: opened, retry: false, gcTime: 0});
  const save = useMutation({
    mutationFn: ({revision, snapshot}: {revision: number; snapshot: WorkingCapitalSnapshot}) => statementRequest(scope, "save", revision, snapshot),
    onSuccess: response => {
      cache.setQueryData(key, response);
      if (response.snapshot && response.selectedRevision) onOpen({snapshot: response.snapshot, revision: response.selectedRevision});
    },
  });
  const read = useMutation({
    mutationFn: async (revision: number) => {
      const selected = await statementRequest(scope, "get", revision);
      // The list can be stale if a second actor saved since it was opened.
      const cached = history.data;
      const latest = revision === selected.currentRevision
        ? selected
        : cached?.currentRevision === selected.currentRevision
          ? cached
          : await statementRequest(scope, "get");
      return {selected, latest};
    },
    onSuccess: ({selected, latest}) => {
      if (latest.snapshot && latest.selectedRevision) {
        cache.setQueryData(key, latest);
      }
      if (!selected.snapshot || !selected.selectedRevision) return;
      const comparison = latest.snapshot && latest.selectedRevision && latest.selectedRevision > selected.selectedRevision
        ? {snapshot: latest.snapshot, revision: latest.selectedRevision}
        : undefined;
      onOpen({snapshot: selected.snapshot, revision: selected.selectedRevision}, comparison);
    },
  });
  const error = save.error ?? read.error ?? history.error;
  const state = history.data;
  const policyMessage = state?.reportingPolicy === "unavailable" ? labels.reportingUnavailable
    : state?.reportingPolicy === "not_configured" ? labels.reportingMissing
    : state?.reportingPolicy === "mismatch" ? labels.mismatch : labels.readOnly;
  const busy = save.isPending || read.isPending || history.isFetching;
  const reload = () => {
    save.reset();
    read.reset();
    void history.refetch();
  };

  return <details className="space-y-2 border-t border-slate-200 pt-2 dark:border-slate-700"
    onToggle={event => {
      setOpened(event.currentTarget.open);
      if (!event.currentTarget.open) cache.removeQueries({queryKey: key, exact: true});
    }}>
    <summary className="cursor-pointer rounded font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600">
      {labels.title}
    </summary>
    {opened && <div className="space-y-2">
      <p>{labels.nonConsolidated}</p>
      {history.isFetching && <p role="status">{labels.loading}</p>}
      {error && <P6CoverageNotice title={errorMessage(error, labels)} tone="warning">
        {error.message !== "42501" && <P6Button onClick={reload} disabled={busy}>{labels.reload}</P6Button>}
      </P6CoverageNotice>}
      {state && !history.isError && <>
        {state.canWrite ? candidate && <>
          <p>{labels.sending}</p>
          <P6Button variant="primary" loading={save.isPending} disabled={busy || !!save.error}
            onClick={() => save.mutate({revision: state.currentRevision, snapshot: candidate})}>{labels.action}</P6Button>
        </> : <p>{policyMessage}</p>}
        {save.isSuccess && <p role="status">{labels.saved}</p>}
        {state.history.length ? <ul className="divide-y divide-slate-200 dark:divide-slate-700">
          {state.history.map(item => <li key={item.revision} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
            <div className="min-w-0 break-words">
              {labels.revision} {item.revision} · {formatP6Date(item.recordedAt, {locale: language === "FR" ? "fr" : "en"})} · {item.recordedBySelf ? labels.self : labels.other} · {item.sourceDocument}
            </div>
            <P6Button loading={read.isPending && read.variables === item.revision} disabled={busy}
              aria-label={`${labels.open} · ${labels.revision} ${item.revision}`}
              onClick={() => {save.reset(); read.mutate(item.revision);}}>{labels.open}</P6Button>
          </li>)}
        </ul> : <p>{labels.empty}</p>}
      </>}
    </div>}
  </details>;
}
