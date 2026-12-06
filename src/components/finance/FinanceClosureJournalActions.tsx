"use client";

import {useState, type FormEvent} from "react";
import {P6Button, P6CoverageNotice} from "@/components/p6/P6Primitives";
import {createClient} from "@/lib/supabase/client";
import {formatBillingDraftCents} from "@/lib/finance/billingDraftPdf";
import {formatP6Date} from "@/lib/p6-ui/formatters";
import {
  closureAmountMinorUnits, closureJournalWriteArgs, closureSourceArgs, confirmClosureJournalWrite, readVerifiedClosureSource,
  type ClosureJournalAction, type JournalScope, type JournalWrite, type VerifiedClosureSource,
} from "@/lib/finance/closureJournalCommands";
import {readClosureJournalSnapshot} from "@/lib/finance/closureReconciliation";

const copy = {
  FR: {
    title: "Commandes de clôture", operation: "Opération", choose: "Choisir une opération",
    post: "Valider une régularisation", sourceKind:"Type de régularisation", fae:"Facture à établir (FAE)", pca:"Produit constaté d’avance (PCA)",
    invoice:"Facture émise", invoiceLine:"Numéro de ligne dans la facture", issued:"Facturée le", service:"Début de prestation",
    net:"Montant HT à différer", days:"jours", pcaReason:"Justification du produit facturé avant prestation", lock: "Verrouiller le mois", reopen: "Rouvrir le mois", reverse: "Extourner en N+1",
    lockHelp: "Le verrou bloque les modifications des périodes financières qui couvrent ce mois dans l’organisation.",
    reverseHelp: "Le journal enregistre le montant opposé le premier jour du mois suivant.",
    reopenHelp: "La réouverture permet de corriger les périodes. Les écritures et les preuves restent dans le journal.",
    reference: "Référence du BL accepté", line: "Numéro de ligne dans le BL", verify: "Vérifier la ligne et son justificatif",
    accepted: "Accepté le", amount: "Montant non facturé à la clôture", max: "Montant maximal de la ligne",
    justification: "Justification du montant non facturé", evidenceHelp: "Vérifiez la couverture des factures et avoirs avant d’attester ce montant.",
    reason: "Motif de réouverture", entry: "Écriture à extourner", saved: "Opération enregistrée et journal actualisé.",
    denied: "L’autorisation a changé ou la session AAL2 est requise.", invalid: "Vérifiez la période, le montant et les champs saisis.",
    conflict: "Le journal a changé. Rechargez-le avant de réessayer.", unavailable: "La commande est indisponible sur ce serveur.",
    sourceRejected: "Aucune preuve exploitable pour cette ligne, ce mois ou le périmètre autorisé.",
    uncertain: "Le reçu de l’opération reste à confirmer.", retry: "Revérifier la même opération",
    readback: "L’opération est enregistrée. Rechargez le journal pour vérifier son nouvel état.",
    history: "Dernières opérations auditées", self: "Vous", other: "Autre acteur",
  },
  EN: {
    title: "Closing commands", operation: "Action", choose: "Choose an action",
    post: "Validate an adjustment", sourceKind:"Adjustment type", fae:"Unbilled revenue (FAE)", pca:"Deferred revenue (PCA)",
    invoice:"Issued invoice", invoiceLine:"Invoice line number", issued:"Invoiced on", service:"Service starts",
    net:"Net amount to defer", days:"days", pcaReason:"Reason for invoicing before service", lock: "Lock the month", reopen: "Reopen the month", reverse: "Reverse next month",
    lockHelp: "The lock blocks changes to any financial period covering this month in the organisation.",
    reverseHelp: "The journal records the opposite amount on the first day of the next month.",
    reopenHelp: "Reopening allows corrections to financial periods. The journal keeps entries and evidence.",
    reference: "Accepted delivery note reference", line: "Delivery note line number", verify: "Check the line and supporting evidence",
    accepted: "Accepted on", amount: "Unbilled amount at close", max: "Maximum line amount",
    justification: "Reason for the unbilled amount", evidenceHelp: "Check invoice and credit note coverage before attesting this amount.",
    reason: "Reason for reopening", entry: "Entry to reverse", saved: "Action recorded and journal refreshed.",
    denied: "Authorisation changed or an AAL2 session is required.", invalid: "Check the month, amount and form fields.",
    conflict: "The journal changed. Reload it before retrying.", unavailable: "The action is unavailable on this server.",
    sourceRejected: "No usable evidence for this line, month or authorised scope.",
    uncertain: "The action receipt is still unconfirmed.", retry: "Verify the same action",
    readback: "The action was recorded. Reload the journal to check the new state.",
    history: "Recent audited actions", self: "You", other: "Another actor",
  },
} as const;

const fieldClass = "w-full rounded border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-600 dark:bg-slate-900";

type Snapshot = ReturnType<typeof readClosureJournalSnapshot>;
type Copy = (typeof copy)[keyof typeof copy];

class JournalRpcError extends Error {
  constructor(readonly code: string) { super(code); }
}

async function journalRpc(args: ReturnType<typeof closureJournalWriteArgs> | ReturnType<typeof closureSourceArgs>) {
  const {data, error} = await createClient().rpc("p6one_finance_closure_journal" as never, args as never);
  if (error) throw new JournalRpcError(error.code);
  return data;
}

function definitiveJournalError(reason: unknown, labels: Copy) {
  if (!(reason instanceof JournalRpcError)) return null;
  if (reason.code === "42501" || reason.code === "PGRST301") return labels.denied;
  if (reason.code === "PGRST202" || reason.code === "42883") return labels.unavailable;
  if (reason.code === "22023") return labels.invalid;
  if (["PT409", "PT404", "40001"].includes(reason.code)) return labels.conflict;
  return null;
}

function availableActions(snapshot: Snapshot) {
  const actions: ClosureJournalAction[] = [];
  if (snapshot.limitExceeded) return actions;
  if (snapshot.canValidate && !snapshot.locked) actions.push("post");
  if (snapshot.canApprove && !snapshot.locked) actions.push("lock");
  if (snapshot.canApprove && snapshot.locked) actions.push("reopen");
  if (snapshot.canValidate && snapshot.locked && snapshot.reversibleEntryIds.length) actions.push("reverse");
  return actions;
}

export function FinanceClosureJournalActions({scope, snapshot, language, onReadback}: {
  scope: JournalScope; snapshot: Snapshot; language: keyof typeof copy; onReadback: (minimumRevision: number, auditId: string) => Promise<boolean>;
}) {
  const labels = copy[language];
  const locale = language === "FR" ? "fr" : "en";
  const formatAuditDate = new Intl.DateTimeFormat(language === "FR" ? "fr-FR" : "en-GB", {dateStyle: "short", timeStyle: "short"});
  const actions = availableActions(snapshot);
  const [action, setAction] = useState<ClosureJournalAction | "">("");
  const [sourceKind,setSourceKind]=useState<"FAE"|"PCA">("FAE");
  const [reference, setReference] = useState("");
  const [lineNumber, setLineNumber] = useState("");
  const [source, setSource] = useState<VerifiedClosureSource | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [entryId, setEntryId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [awaitingReceipt, setAwaitingReceipt] = useState<JournalWrite | null>(null);
  const minorUnits = source?.kind==="PCA" ? source.maximumMinorUnits : closureAmountMinorUnits(amount);
  const selectedAction = action && actions.includes(action) ? action : "";
  const formReady = selectedAction === "lock" ||
    (selectedAction === "reopen" && reason.trim().length > 0) ||
    (selectedAction === "reverse" && snapshot.reversibleEntryIds.includes(entryId)) ||
    (selectedAction === "post" && !!source && minorUnits !== null && minorUnits <= source.maximumMinorUnits && reason.trim().length > 0);

  async function checkSource() {
    if (busy || awaitingReceipt || selectedAction !== "post") return;
    setError("");
    setMessage("");
    setSource(null);
    const selection = {...scope, reference: reference.trim(), lineNumber: Number(lineNumber),
      ...(sourceKind==="PCA" ? {kind:"PCA" as const} : {})};
    setBusy(true);
    try {
      const result = await journalRpc(closureSourceArgs(selection));
      setSource(readVerifiedClosureSource(result, selection));
    } catch (reason) {
      const errorMessage = definitiveJournalError(reason, labels);
      setError(errorMessage === labels.denied || errorMessage === labels.unavailable ? errorMessage : labels.sourceRejected);
    } finally {
      setBusy(false);
    }
  }

  async function sendCommand(command: JournalWrite) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const receipt = confirmClosureJournalWrite(await journalRpc(closureJournalWriteArgs(command)), command);
      setAwaitingReceipt(null);
      setAction("");
      setSource(null);
      setAmount("");
      setReason("");
      setEntryId("");
      const confirmed = await onReadback(receipt.revision, receipt.auditId).catch(() => false);
      setMessage(confirmed ? labels.saved : labels.readback);
    } catch (reason) {
      const rejection = definitiveJournalError(reason, labels);
      setAwaitingReceipt(rejection ? null : command);
      setError(rejection ?? labels.uncertain);
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || awaitingReceipt || !formReady) return;
    const base = {scope, commandId: crypto.randomUUID(), revision: snapshot.revision};
    if (selectedAction === "lock") void sendCommand({...base, action: selectedAction});
    if (selectedAction === "reopen") void sendCommand({...base, action: selectedAction, reason});
    if (selectedAction === "reverse") void sendCommand({...base, action: selectedAction, entryId});
    if (selectedAction === "post" && source && minorUnits !== null) {
      void sendCommand({...base, action: selectedAction, source, amount: minorUnits, justification: reason});
    }
  }

  return <section className="space-y-3 rounded border border-slate-200 p-3 dark:border-slate-700" aria-label={labels.title}>
    {actions.length > 0 && <form onSubmit={submit} className="space-y-3">
      <fieldset disabled={busy || Boolean(awaitingReceipt)} className="space-y-3">
        <label className="grid gap-1">{labels.operation}
          <select className={fieldClass} value={selectedAction} onChange={event => {
            const next = actions.find(item => item === event.target.value);
            setAction(next ?? "");
            setSource(null);
            setAmount("");
            setReason("");
            setEntryId("");
            setMessage("");
            setError("");
          }}>
            <option value="">{labels.choose}</option>
            {actions.map(item => <option key={item} value={item}>{labels[item]}</option>)}
          </select>
        </label>
        {selectedAction === "post" && <>
          {snapshot.pcaAvailable&&<label className="grid gap-1">{labels.sourceKind}
            <select className={fieldClass} value={sourceKind} onChange={event=>{
              setSourceKind(event.target.value==="PCA"?"PCA":"FAE");setReference("");setLineNumber("");
              setSource(null);setAmount("");setReason("");setError("");
            }}>
              <option value="FAE">{labels.fae}</option><option value="PCA">{labels.pca}</option>
            </select>
          </label>}
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1">{sourceKind==="PCA"?labels.invoice:labels.reference}
              <input className={fieldClass} value={reference} maxLength={145} onChange={event => {
                setReference(event.target.value); setSource(null); setAmount("");
              }} />
            </label>
            <label className="grid gap-1">{sourceKind==="PCA"?labels.invoiceLine:labels.line}
              <input className={fieldClass} type="number" min={1} max={200} value={lineNumber} onChange={event => {
                setLineNumber(event.target.value); setSource(null); setAmount("");
              }} />
            </label>
          </div>
          <P6Button type="button" onClick={() => void checkSource()} disabled={!reference.trim() || !lineNumber}>{labels.verify}</P6Button>
          {source?.kind==="PCA" ? <div role="status">
            <p>{labels.issued} {formatP6Date(source.issuedOn,{locale})} · {source.ageDays} {labels.days}</p>
            <p>{labels.service} {formatP6Date(source.periodStart,{locale})} · {source.daysUntilService} {labels.days}</p>
            <p>{labels.net} · {formatBillingDraftCents(source.maximumMinorUnits,source.currency,language)}</p>
          </div> : source && <>
            <p role="status">{labels.accepted} {formatP6Date(source.acceptedOn, {locale})} · {labels.max} {
              formatBillingDraftCents(source.maximumMinorUnits, source.currency, language)
            }</p>
            <label className="grid gap-1">{labels.amount} ({source.currency})
              <input className={fieldClass} inputMode="decimal" value={amount} maxLength={17}
                onChange={event => setAmount(event.target.value)} />
            </label>
            <p>{labels.evidenceHelp}</p>
        </>}
        </>}
        {selectedAction === "lock" && <p>{labels.lockHelp}</p>}
        {selectedAction === "reopen" && <p>{labels.reopenHelp}</p>}
        {selectedAction === "reverse" && <>
          <p>{labels.reverseHelp}</p>
          <label className="grid gap-1">{labels.entry}
            <select className={fieldClass} value={entryId} onChange={event => setEntryId(event.target.value)}>
              <option value="">{labels.choose}</option>
              {snapshot.rows.filter(row => snapshot.reversibleEntryIds.includes(row.entryId)).map(row =>
                <option key={row.entryId} value={row.entryId}>{row.entryId} · {row.kind} · {row.currency}</option>)}
            </select>
          </label>
        </>}
        {(selectedAction === "reopen" || (selectedAction === "post" && source)) && <label className="grid gap-1">
          {selectedAction === "reopen" ? labels.reason : source?.kind==="PCA" ? labels.pcaReason : labels.justification}
          <textarea className={fieldClass} rows={3} maxLength={selectedAction === "reopen" ? 500 : 1000}
            value={reason} onChange={event => setReason(event.target.value)} />
        </label>}
        {selectedAction && <P6Button type="submit" variant={selectedAction === "lock" ? "warning" : "primary"}
          loading={busy} disabled={!formReady || Boolean(awaitingReceipt)}>{labels[selectedAction]}</P6Button>}
      </fieldset>
    </form>}
    {error && <P6CoverageNotice title={labels.title} tone="warning">{error}</P6CoverageNotice>}
    {awaitingReceipt && <P6Button type="button" loading={busy} onClick={() => void sendCommand(awaitingReceipt)}>{labels.retry}</P6Button>}
    {message && <p role="status">{message}</p>}
    {snapshot.history.length > 0 && <details>
      <summary className="cursor-pointer rounded font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600">{labels.history}</summary>
      <ol className="mt-2 space-y-1">
        {snapshot.history.map(event => <li key={event.id}>
          <time dateTime={event.at}>{formatAuditDate.format(new Date(event.at))}</time>
          {" · "}{labels[event.action]}{" · "}{event.bySelf ? labels.self : labels.other}
          {event.reason && <span className="block break-words">{event.reason}</span>}
        </li>)}
      </ol>
    </details>}
  </section>;
}
