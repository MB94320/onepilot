"use client";

import {useRef, useState, type ReactElement} from "react";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {P6MonthInput} from "@/components/p6/P6MonthInput";
import {P6Button, P6CoverageNotice} from "@/components/p6/P6Primitives";
import {P6ExportPolicyProvider, useP6ExportPolicy} from "@/components/p6/P6ExportPolicy";
import {useAuth} from "@/lib/AuthContext";
import {CLOSURE_JOURNAL_IMPORT_LIMIT, ClosureJournalImportError, importClosureJournal, readClosureJournalSnapshot} from "@/lib/finance/closureReconciliation";
import {authorizeP6Copy, authorizeP6Export, type P6ExportPolicy} from "@/lib/p6-ui/exportAuthorization";
import {createClient} from "@/lib/supabase/client";
import {FinanceClosureJournalActions} from "./FinanceClosureJournalActions";
import {FinancePurchaseCutOff} from "./FinancePurchaseCutOff";

const copy = {
  FR: {
    title: "Rapprochement des extournes N/N+1",
    source: "Collez un export JSON du journal d’ajustements. Le rapprochement se fait dans le navigateur et n’enregistre aucune écriture.",
    detail: "Ce contrôle porte sur l’organisation et le journal identifiés dans l’extrait. Il rapproche les écritures comptabilisées. Une couverture déclarée de N et N+1 est nécessaire pour conclure à une correspondance ou à une absence dans le fichier.",
    month: "Mois de clôture", template: "Format du fichier JSON", input: "Extrait du journal (JSON)",
    compare: "Rapprocher", clear: "Effacer", error: "Extrait du journal invalide",
    invalidScope: "L’extrait doit correspondre à l’organisation et au mois sélectionnés.",
    size: "Limite de 128 Kio et de 500 lignes.",
    complete: "Périodes N et N+1 couvertes selon le document fourni. Le journal source reste à vérifier.",
    partial: "Couverture déclarée incomplète. Les absences et correspondances restent à confirmer.",
    journal: "Journal interne", load: "Lire le journal interne", loading: "Lecture du journal interne…",
    unavailable: "Le journal interne est indisponible sur ce serveur.",
    denied: "L’accès au journal exige le droit Finance sur Valorisation et marges et une session AAL2.",
    failed: "La lecture du journal interne a échoué.",
    locked: "Mois verrouillé", unlocked: "Mois ouvert",
    tooMany: "Plus de 500 écritures sur les deux mois. Le rapprochement complet est indisponible.",
    journalEmpty: "Aucune écriture de régularisation dans le journal interne pour ce mois.",
    serverCoverage: "Couverture du journal interne sur N et N+1.",
    matchedJournal: "Extourne rapprochée", missingJournal: "Extourne non enregistrée",
    journalChanged: "Le journal a changé. Rechargez-le avant de copier ou d’exporter.",
    pcaAge:"Âge PCA · jours", serviceWait:"Prestation dans · jours", entry: "Écriture de clôture", reversal: "Extourne", kind: "Type", currency: "Devise", status: "Rapprochement",
    timing: "Date d’extourne", later: "Après ouverture de N+1",
    empty: "Aucune écriture de clôture dans l’extrait pour ce mois.",
    states: {matched: "Correspondance dans l’extrait", pending: "Absence à vérifier", missing: "Absente de l’extrait",
      incomplete: "Couverture insuffisante", duplicate: "Doublon", mismatch: "Données incompatibles"},
  },
  EN: {
    title: "Month-end reversal reconciliation",
    source: "Paste a JSON export of the adjustment journal. Reconciliation runs in the browser and does not record any journal entries.",
    detail: "This check covers the organisation and journal in the extract. It compares posted entries. Declared coverage of both months is needed to find a match or confirm that a reversal is absent from the file.",
    month: "Closing month", template: "JSON file format", input: "Journal extract (JSON)",
    compare: "Reconcile", clear: "Clear", error: "Invalid journal extract",
    invalidScope: "The extract must match the selected organisation and month.",
    size: "Limit of 128 KiB and 500 entries.",
    complete: "The supplied document declares coverage of both months. Verify this against the source journal.",
    partial: "The declared coverage is incomplete. Confirm any apparent matches or missing reversals.",
    journal: "Internal journal", load: "Read the internal journal", loading: "Loading the internal journal…",
    unavailable: "The internal journal is unavailable on this server.",
    denied: "The journal requires Finance access to Valuation and margins and an AAL2 session.",
    failed: "The internal journal could not be loaded.",
    locked: "Month locked", unlocked: "Month open",
    tooMany: "There are over 500 entries across both months. Full reconciliation is unavailable.",
    journalEmpty: "The internal journal contains no adjustment entries for this month.",
    serverCoverage: "The internal journal covers N and N+1.",
    matchedJournal: "Reversal matched", missingJournal: "Reversal not recorded",
    journalChanged: "The journal changed. Reload it before copying or exporting.",
    pcaAge:"PCA age · days", serviceWait:"Service in · days", entry: "Closing entry", reversal: "Reversal", kind: "Type", currency: "Currency", status: "Reconciliation",
    timing: "Reversal timing", later: "After the next month opened",
    empty: "The extract contains no closing entries for this month.",
    states: {matched: "Matched in extract", pending: "Check for missing reversal", missing: "Absent from extract",
      incomplete: "Insufficient coverage", duplicate: "Duplicate", mismatch: "Incompatible entries"},
  },
} as const;

function closureReconciliationTable(table: ReactElement, policy: P6ExportPolicy | null) {
  return policy ? <P6ExportPolicyProvider value={policy}>{table}</P6ExportPolicyProvider> : table;
}

async function requestJournal(organizationId: string, month: string, signal?: AbortSignal) {
  const request = createClient().rpc("p6one_finance_closure_journal" as never, {
    p_tenant: organizationId, p_month: month, p_action: "get", p_kind:"PCA",
  } as never);
  const {data, error} = await (signal ? request.abortSignal(signal) : request);
  if (error) throw new Error(error.code);
  return readClosureJournalSnapshot(data, {organizationId, month});
}

function journalError(reason: unknown, labels: typeof copy[keyof typeof copy]) {
  const code = reason instanceof Error ? reason.message : "";
  if (code === "42501" || code === "PGRST301") return labels.denied;
  if (code === "PGRST202" || code === "42883") return labels.unavailable;
  return labels.failed;
}

export function FinanceClosureReconciliation({language, organizationId, defaultMonth, canCopy, canExport}: {
  language: keyof typeof copy; organizationId: string; defaultMonth?: string; canCopy: boolean; canExport: boolean;
}) {
  const labels = copy[language];
  const {rawUser} = useAuth();
  const exportPolicy = useP6ExportPolicy();
  const actor = rawUser?.id;
  const [month, setMonth] = useState(defaultMonth?.slice(0, 7) ?? "");
  const [source, setSource] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [imported, setImported] = useState<ReturnType<typeof importClosureJournal> | null>(null);
  const [journal, setJournal] = useState<{
    actor: string; snapshot: ReturnType<typeof readClosureJournalSnapshot>;
  } | null>(null);
  const [journalErrorMessage, setJournalErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const pendingRequest = useRef<AbortController | null>(null);
  const snapshot = journal?.actor === actor && journal?.snapshot.month === month + "-01" ? journal.snapshot : null;
  const result = snapshot ?? imported;

  function resetJournal() {
    pendingRequest.current?.abort();
    pendingRequest.current = null;
    setJournal(null);
    setJournalErrorMessage(null);
    setLoading(false);
  }

  async function loadJournal() {
    if (!month || !actor || pendingRequest.current) return;
    const controller = new AbortController();
    pendingRequest.current = controller;
    setJournal(null);
    setJournalErrorMessage(null);
    setImported(null);
    setError(null);
    setLoading(true);
    try {
      const fresh = await requestJournal(organizationId, month + "-01", controller.signal);
      if (!controller.signal.aborted) setJournal({actor, snapshot: fresh});
    } catch (reason) {
      if (!controller.signal.aborted) setJournalErrorMessage(journalError(reason, labels));
    } finally {
      if (pendingRequest.current === controller) {
        pendingRequest.current = null;
        setLoading(false);
      }
    }
  }

  async function readBackJournal(minimumRevision: number, auditId: string) {
    if (!actor || !snapshot) return false;
    const fresh = await requestJournal(organizationId, snapshot.month);
    if (fresh.revision < minimumRevision || !fresh.history.some(event => event.id === auditId && event.bySelf)) return false;
    setJournal(current => current?.actor === actor && current.snapshot.month === fresh.month
      && current.snapshot.revision <= fresh.revision ? {actor, snapshot: fresh} : current);
    return true;
  }

  async function checkJournalForRestitution() {
    const fresh = await requestJournal(organizationId, month + "-01");
    if (!snapshot || fresh.limitExceeded || fresh.revision !== snapshot.revision ||
        JSON.stringify(fresh.rows) !== JSON.stringify(snapshot.rows)) {
      throw new Error(labels.journalChanged);
    }
  }

  const journalRestitutionPolicy = {
    allowed: canExport,
    authorize: async () => { await authorizeP6Export(exportPolicy); await checkJournalForRestitution(); },
    copy: {
      allowed: canCopy,
      authorize: async () => { await authorizeP6Copy(exportPolicy); await checkJournalForRestitution(); },
    },
  };

  function clear() {
    resetJournal();
    setSource("");
    setImported(null);
    setError(null);
  }

  return <details className="mt-3 border-t border-slate-200 pt-2 text-[13px] dark:border-slate-700"
    onToggle={event => { if (!event.currentTarget.open) clear(); }}>
    <summary className="cursor-pointer rounded font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600">
      {labels.title}
    </summary>
    <div className="mt-2 space-y-3">
      <p>{labels.source}</p>
      <p>{labels.detail} {labels.size}</p>
      <form className="space-y-2" onSubmit={event => {
        event.preventDefault();
        resetJournal();
        setError(null);
        setImported(null);
        try {
          setImported(importClosureJournal(source, {organizationId, month: month + "-01"}));
          setSource("");
        } catch (reason) {
          const field = reason instanceof ClosureJournalImportError ? reason.field : "document";
          setError(field === "organizationId" || field === "month" ? labels.invalidScope : field);
        }
      }}>
        <label className="grid w-fit gap-1">{labels.month}
          <P6MonthInput label={labels.month} value={month} min="1900-01-01" max="2199-12-31" required
            onValueChange={next => {if (next !== month) {setMonth(next); clear();}}} />
        </label>
        <details>
          <summary className="cursor-pointer font-medium">{labels.template}</summary>
          <pre className="mt-1 overflow-x-auto rounded bg-slate-100 p-2 text-xs dark:bg-slate-800">{JSON.stringify({
            version: 1, organizationId, journalId: "", sourceDocument: "", month: month ? month + "-01" : "YYYY-MM-01",
            coverage: {from: "YYYY-MM-DD", through: "YYYY-MM-DD"},
            entries: [{id: "", postedOn: "YYYY-MM-DD", kind: "PCA | FAE | FNP | CCA", currency: "",
              signedMinorUnits: 0, reconciliationKey: "", status: "posted", reversesEntryId: null}],
          }, null, 2)}</pre>
        </details>
        <label className="grid gap-1">{labels.input}
          <textarea value={source} maxLength={CLOSURE_JOURNAL_IMPORT_LIMIT} rows={4} spellCheck={false}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono dark:border-slate-600 dark:bg-slate-900"
            onChange={event => {setSource(event.currentTarget.value); setError(null); setImported(null);}} />
        </label>
        <div className="flex flex-wrap gap-2">
          <P6Button type="button" disabled={!month || !actor || loading} onClick={event => {if (event.currentTarget.form?.reportValidity()) void loadJournal();}}>{labels.load}</P6Button>
          <P6Button type="submit" disabled={!month || !source.trim()}>{labels.compare}</P6Button>
          {(source || result || loading || journalErrorMessage) && <P6Button type="button" onClick={clear}>{labels.clear}</P6Button>}
        </div>
      </form>
      {error && <P6CoverageNotice title={labels.error} tone="warning">{error}</P6CoverageNotice>}
      {loading && <p role="status">{labels.loading}</p>}
      {journalErrorMessage && <P6CoverageNotice title={labels.journal} tone="warning">{journalErrorMessage}</P6CoverageNotice>}
      {snapshot?.limitExceeded && <P6CoverageNotice title={labels.journal} tone="warning">{labels.tooMany}</P6CoverageNotice>}
      {actor&&/^\d{4}-\d{2}$/.test(month)&&!snapshot?.limitExceeded&&<FinancePurchaseCutOff
        key={actor+":"+organizationId+":"+month} actorId={actor} scope={{organizationId,month:month+"-01"}}
        revision={snapshot?.revision??0} locked={snapshot?.locked??false} canValidate={snapshot?.canValidate??false}
        language={language} onReadback={readBackJournal}/>}
      {result && !snapshot?.limitExceeded && <section className="space-y-2" aria-label={labels.title}>
        <p className="break-words font-medium">{snapshot ? labels.journal : result.sourceDocument + " · " + result.journalId} · {result.month}</p>
        {snapshot && <p>{snapshot.locked ? labels.locked : labels.unlocked}</p>}
        <p role="status">{snapshot ? labels.serverCoverage : result.coverageComplete ? labels.complete : labels.partial}</p>
        {snapshot && !snapshot.limitExceeded && (snapshot.canValidate || snapshot.canApprove || snapshot.history.length > 0) &&
          <FinanceClosureJournalActions key={actor + ":" + snapshot.month} language={language}
            scope={{organizationId, month: snapshot.month}} snapshot={snapshot} onReadback={readBackJournal} />}
        {result.rows.length ? closureReconciliationTable(<P6DataTable contextKey="finance-closure-reversals" label={labels.title}
          rows={result.rows.map((row, index) => ({...row, id: String(index)}))} initialDensity="compact"
          canCopy={canCopy} canExport={canExport} exportConfig={{fileName: "p6one-finance-closure-reversals", sheetName: labels.title}}
          columns={[
            {key: "entry", label: labels.entry, value: row => row.entryId},
            {key: "kind", label: labels.kind, value: row => row.kind ?? "—"},
            {key: "currency", label: labels.currency, value: row => row.currency ?? "—"},
            ...(result.rows.some(row=>row.pcaTiming)?[
              {key:"agePca",label:labels.pcaAge,value:(row:typeof result.rows[number])=>row.pcaTiming?.ageDays??null},
              {key:"untilService",label:labels.serviceWait,value:(row:typeof result.rows[number])=>row.pcaTiming?.daysUntilService??null},
            ]:[]),
            {key: "reversal", label: labels.reversal, value: row => row.reversalIds.join(" · ") || "—"},
            {key: "status", label: labels.status, value: row => snapshot && row.status === "matched" ? labels.matchedJournal : snapshot && row.status === "missing" ? labels.missingJournal : labels.states[row.status]},
            {key: "timing", label: labels.timing, value: row => row.postedAfterOpening ? labels.later : "—"},
          ]} />, snapshot ? journalRestitutionPolicy : null) : <p>{snapshot ? labels.journalEmpty : labels.empty}</p>}
      </section>}
    </div>
  </details>;
}
