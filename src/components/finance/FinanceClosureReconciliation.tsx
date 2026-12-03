"use client";

import {useState} from "react";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {P6Button, P6CoverageNotice} from "@/components/p6/P6Primitives";
import {CLOSURE_JOURNAL_IMPORT_LIMIT, ClosureJournalImportError, importClosureJournal} from "@/lib/finance/closureReconciliation";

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
    entry: "Écriture de clôture", reversal: "Extourne", kind: "Type", currency: "Devise", status: "Rapprochement",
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
    entry: "Closing entry", reversal: "Reversal", kind: "Type", currency: "Currency", status: "Reconciliation",
    timing: "Reversal timing", later: "After the next month opened",
    empty: "The extract contains no closing entries for this month.",
    states: {matched: "Matched in extract", pending: "Check for missing reversal", missing: "Absent from extract",
      incomplete: "Insufficient coverage", duplicate: "Duplicate", mismatch: "Incompatible entries"},
  },
} as const;

export function FinanceClosureReconciliation({language, organizationId, defaultMonth, canCopy, canExport}: {
  language: keyof typeof copy; organizationId: string; defaultMonth?: string; canCopy: boolean; canExport: boolean;
}) {
  const labels = copy[language];
  const [month, setMonth] = useState(defaultMonth?.slice(0, 7) ?? "");
  const [source, setSource] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReturnType<typeof importClosureJournal> | null>(null);

  function clear() {
    setSource("");
    setResult(null);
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
        setError(null);
        setResult(null);
        try {
          setResult(importClosureJournal(source, {organizationId, month: month + "-01"}));
          setSource("");
        } catch (reason) {
          const field = reason instanceof ClosureJournalImportError ? reason.field : "document";
          setError(field === "organizationId" || field === "month" ? labels.invalidScope : field);
        }
      }}>
        <label className="grid w-fit gap-1">{labels.month}
          <input type="month" value={month} min="1900-01" max="2199-12" required
            className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-600 dark:bg-slate-900"
            onChange={event => {setMonth(event.currentTarget.value); clear();}} />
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
            onChange={event => {setSource(event.currentTarget.value); setError(null); setResult(null);}} />
        </label>
        <div className="flex flex-wrap gap-2">
          <P6Button type="submit" disabled={!month || !source.trim()}>{labels.compare}</P6Button>
          {(source || result) && <P6Button type="button" onClick={clear}>{labels.clear}</P6Button>}
        </div>
      </form>
      {error && <P6CoverageNotice title={labels.error} tone="warning">{error}</P6CoverageNotice>}
      {result && <section className="space-y-2" aria-label={labels.title}>
        <p className="break-words font-medium">{result.sourceDocument} · {result.journalId} · {result.month}</p>
        <p role="status">{result.coverageComplete ? labels.complete : labels.partial}</p>
        {result.rows.length ? <P6DataTable contextKey="finance-closure-reversals" label={labels.title}
          rows={result.rows.map((row, index) => ({...row, id: String(index)}))} initialDensity="compact"
          canCopy={canCopy} canExport={canExport} exportConfig={{fileName: "p6one-finance-closure-reversals", sheetName: labels.title}}
          columns={[
            {key: "entry", label: labels.entry, value: row => row.entryId},
            {key: "kind", label: labels.kind, value: row => row.kind ?? "—"},
            {key: "currency", label: labels.currency, value: row => row.currency ?? "—"},
            {key: "reversal", label: labels.reversal, value: row => row.reversalIds.join(" · ") || "—"},
            {key: "status", label: labels.status, value: row => labels.states[row.status]},
            {key: "timing", label: labels.timing, value: row => row.postedAfterOpening ? labels.later : "—"},
          ]} /> : <p>{labels.empty}</p>}
      </section>}
    </div>
  </details>;
}
